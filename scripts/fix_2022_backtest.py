import json

import requests

from backtest_halftime import (
    CACHE,
    OUTPUT,
    extract_songs,
    get_data,
    normalize,
    session,
)

PERFORMERS = [
    "Dr. Dre & Snoop Dogg",
    "Eminem",
    "Mary J. Blige",
    "Kendrick Lamar",
    "50 Cent",
]


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)

    prediction_file = OUTPUT / "backtest_predictions_4b880fb2.json"

    if not prediction_file.exists():
        raise SystemExit("Run backtest_halftime.py first.")

    saved_predictions = json.loads(
        prediction_file.read_text(encoding="utf-8")
    )

    predicted = {
        normalize(pick["song"]): pick["song"]
        for artist in saved_predictions
        for pick in artist["picks"]
    }

    actual = {}
    sources = []
    missing = []

    # The original record contains Dre and Snoop's portion.
    original = get_data("setlist/4b880fb2")
    actual.update(extract_songs(original))
    sources.append({
        "artist": "Dr. Dre & Snoop Dogg",
        "url": original.get("url", ""),
        "songs": list(extract_songs(original).values()),
    })

    for performer in PERFORMERS[1:]:
        print(f"Checking halftime record: {performer}", flush=True)

        data = get_data(
            "search/setlists",
            {
                "artistName": performer,
                "date": "13-02-2022",
                "p": 1,
            },
        )

        matches = [
            show
            for show in data.get("setlist", [])
            if (
                normalize(show.get("artist", {}).get("name", ""))
                == normalize(performer)
                and show.get("eventDate") == "13-02-2022"
                and "sofi" in normalize(
                    show.get("venue", {}).get("name", "")
                )
            )
        ]

        performer_songs = {}

        for show in matches:
            songs = extract_songs(show)
            performer_songs.update(songs)
            sources.append({
                "artist": performer,
                "url": show.get("url", ""),
                "songs": list(songs.values()),
            })

        if not performer_songs:
            missing.append(performer)
            print("  No usable matching record found.")
        else:
            actual.update(performer_songs)
            for song in performer_songs.values():
                print(f"  {song}")

    evidence = {
        "sources": sources,
        "missing_performer_records": missing,
        "actual_song_components": sorted(actual.values()),
    }

    (OUTPUT / "halftime_2022_actual_evidence.json").write_text(
        json.dumps(evidence, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    if missing:
        raise SystemExit(
            "\nSaved the records found, but the target is incomplete.\n"
            "Missing: " + ", ".join(missing)
            + "\nSend me this output before we calculate a score."
        )

    hits = sorted(set(predicted) & set(actual))
    misses = sorted(set(actual) - set(predicted))
    extras = sorted(set(predicted) - set(actual))

    print("\nCORRECT PICKS")
    for song in hits:
        print(f"  {actual[song]}")

    print("\nACTUAL SONG COMPONENTS WE MISSED")
    for song in misses:
        print(f"  {actual[song]}")

    print("\nPICKS NOT IN THE ACTUAL SET")
    for song in extras:
        print(f"  {predicted[song]}")

    print(f"\nCorrect picks: {len(hits)}/{len(predicted)}")
    print(f"Actual components covered: {len(hits)}/{len(actual)}")

    result = {
        "status": "provisional_pending_target_review",
        "hits": [actual[song] for song in hits],
        "misses": [actual[song] for song in misses],
        "extra_picks": [predicted[song] for song in extras],
        "correct_picks": len(hits),
        "predicted_count": len(predicted),
        "actual_component_count": len(actual),
        "limitations": [
            "Dr. Dre had no usable training shows in our sample.",
            "Two picks per headliner was an arbitrary allocation.",
            "Song labels and instrumental snippets need review.",
            "50 Cent's songs count toward coverage, but he was "
            "not included in the prediction inputs.",
        ],
    }

    (OUTPUT / "halftime_2022_corrected_result.json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    print("\nSaved corrected result and source evidence.")
    print("This remains a limited baseline, not a validated model.")


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException as error:
        raise SystemExit(
            f"Request failed: {error}\nCompleted requests are cached."
        ) from None
    finally:
        session.close()