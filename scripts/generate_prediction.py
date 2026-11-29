import json
import unicodedata
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"

SONG_LIMIT = 10

ALIASES = {
    "la-la-la": "la-la-la (excuse me miss again)",
}


def normalize(text):
    text = unicodedata.normalize("NFKC", str(text))
    text = text.replace("’", "'").replace("‘", "'")
    key = " ".join(text.split()).casefold()
    return ALIASES.get(key, key)


def main():
    rankings = pd.read_csv(DATA / "song_rankings_v1.csv")
    medleys = pd.read_csv(DATA / "medley_candidates.csv")

    # Scores choose the songs. Alphabetical order breaks exact ties.
    selected = rankings.sort_values(
        ["ranking_score", "song"],
        ascending=[False, True],
    ).head(SONG_LIMIT).copy()

    selected["key"] = selected["song"].map(normalize)

    song_lookup = {
        row["key"]: row
        for row in selected.to_dict("records")
    }
    selected_keys = set(song_lookup)

    compatible_medleys = []

    for row in medleys.to_dict("records"):
        parts = [
            normalize(part)
            for part in row["segment"].split(" / ")
        ]

        # Only group songs already selected by the ranking.
        if (
            len(parts) > 1
            and len(set(parts)) == len(parts)
            and set(parts).issubset(selected_keys)
        ):
            compatible_medleys.append({
                "label": row["segment"],
                "keys": parts,
                "recorded_2026_shows": int(row["shows_2026"]),
                "recorded_total_shows": int(row["total_shows"]),
            })

    # Prefer combinations used in more recent shows,
    # then more shows overall. Do not reuse a song.
    compatible_medleys.sort(
        key=lambda item: (
            -item["recorded_2026_shows"],
            -item["recorded_total_shows"],
            item["label"],
        )
    )

    used = set()
    segments = []

    for medley in compatible_medleys:
        if used.intersection(medley["keys"]):
            continue

        segments.append({
            "segment": medley["label"],
            "type": "recorded_medley",
            "songs": [
                song_lookup[key]["song"]
                for key in medley["keys"]
            ],
            "mean_song_score": round(
                sum(
                    float(song_lookup[key]["ranking_score"])
                    for key in medley["keys"]
                ) / len(medley["keys"]),
                2,
            ),
            "recorded_2026_shows": medley["recorded_2026_shows"],
            "recorded_total_shows": medley["recorded_total_shows"],
        })
        used.update(medley["keys"])

    for row in selected.to_dict("records"):
        if row["key"] not in used:
            segments.append({
                "segment": row["song"],
                "type": "individual_song",
                "songs": [row["song"]],
                "mean_song_score": float(row["ranking_score"]),
            })

    # Display by evidence score, not predicted performance order.
    segments.sort(
        key=lambda item: (
            -item["mean_song_score"],
            item["segment"],
        )
    )

    predicted_songs = [
        {
            "song": row["song"],
            "ranking_score": float(row["ranking_score"]),
            "recent_shows": int(row["recent_shows"]),
            "historical_shows": int(row["historical_shows"]),
        }
        for row in selected.to_dict("records")
    ]

    prediction = {
        "version": "song_prediction_v1",
        "method": {
            "selection": f"Top {SONG_LIMIT} ranked songs",
            "recent_weight": 0.60,
            "historical_weight": 0.40,
            "medleys": (
                "Group selected songs using recorded combinations; "
                "prefer higher recent show counts, then total counts."
            ),
        },
        "limitations": [
            "Ten songs is a chosen prediction size, not a learned duration.",
            "Ranking scores are not probabilities.",
            "Segments are displayed by score, not performance order.",
            "Guest predictions have not been generated.",
            "Slash-separated medley labels still require review.",
        ],
        "predicted_songs": predicted_songs,
        "suggested_segments": segments,
    }

    output = DATA / "halftime_prediction_v1.json"
    output.write_text(
        json.dumps(prediction, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    print("\nMODEL-SELECTED SONGS\n")

    for number, song in enumerate(predicted_songs, start=1):
        print(
            f"{number}. {song['song']} "
            f"— score {song['ranking_score']:.2f}"
        )

    print("\nSUGGESTED SEGMENTS — NOT RUNNING ORDER\n")

    for segment in segments:
        print(f"- {segment['segment']} ({segment['type']})")

    print(f"\nSaved: {output}")
    print("\nGuest predictions are the next separate step.")


if __name__ == "__main__":
    main()