import hashlib
import json
import os
import re
import time
import unicodedata
from collections import Counter
from datetime import datetime
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "data" / "raw" / "backtests"
OUTPUT = ROOT / "data" / "processed"

# Small, fixed samples for an initial test.
# These are not complete career histories.
TESTS = [
    {
        "name": "Rihanna 2023",
        "cutoff": "2023-02-12",
        "actual_setlist_id": "33bd50d1",
        "artists": [
            {"name": "Rihanna", "years": [2016, 2015]},
        ],
        "picks_per_artist": 10,
    },
    {
        "name": "Multi-headliner show 2022",
        "cutoff": "2022-02-13",
        "actual_setlist_id": "4b880fb2",
        "artists": [
            {"name": "Dr. Dre", "years": [2021, 2015]},
            {"name": "Snoop Dogg", "years": [2021, 2019]},
            {"name": "Eminem", "years": [2021, 2019]},
            {"name": "Mary J. Blige", "years": [2021, 2019]},
            {"name": "Kendrick Lamar", "years": [2021, 2019]},
        ],
        "picks_per_artist": 2,
    },
]

PAGES_PER_YEAR = 2
MIN_SONGS_PER_SHOW = 5

load_dotenv(ROOT / ".env")
key = os.getenv("SETLIST_FM_API_KEY")

if not key:
    raise SystemExit("Missing SETLIST_FM_API_KEY in .env")

session = requests.Session()
session.headers.update({
    "x-api-key": key,
    "Accept": "application/json",
})


def normalize(text):
    text = unicodedata.normalize("NFKC", str(text))
    text = text.replace("’", "'").replace("‘", "'")
    return " ".join(text.split()).casefold()


def get_data(endpoint, params=None):
    params = params or {}
    signature = json.dumps(
        [endpoint, params], sort_keys=True
    ).encode("utf-8")
    filename = hashlib.sha256(signature).hexdigest() + ".json"
    path = CACHE / filename

    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))

    time.sleep(2)
    response = session.get(
        f"https://api.setlist.fm/rest/1.0/{endpoint}",
        params=params,
        timeout=30,
    )

    if response.status_code == 429:
        raise SystemExit(
            "Rate limit reached. Progress is cached.\n"
            "Wait before rerunning this script."
        )

    if response.status_code == 404:
        data = {"total": 0, "setlist": []}
    else:
        response.raise_for_status()
        data = response.json()

    path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    return data


def find_artist(name):
    data = get_data(
        "search/artists",
        {"artistName": name, "sort": "relevance", "p": 1},
    )
    matches = [
        artist
        for artist in data.get("artist", [])
        if normalize(artist["name"]) == normalize(name)
    ]

    if len(matches) != 1:
        raise SystemExit(
            f"Could not uniquely identify {name}. "
            "Stop here and send me this message."
        )

    return matches[0]["mbid"]


def extract_songs(show):
    songs = {}

    for section in show.get("sets", {}).get("set", []):
        for entry in section.get("song", []):
            if entry.get("tape"):
                continue

            title = (entry.get("name") or "").strip()

            if not title:
                continue

            for part in re.split(r"\s+/\s+", title):
                if part.strip():
                    songs[normalize(part)] = part.strip()

    return songs


def collect_sample(artist, cutoff):
    artist_id = find_artist(artist["name"])
    shows = {}

    for year in artist["years"]:
        for page in range(1, PAGES_PER_YEAR + 1):
            print(
                f"  {artist['name']}: year {year}, page {page}",
                flush=True,
            )

            data = get_data(
                "search/setlists",
                {
                    "artistMbid": artist_id,
                    "year": year,
                    "p": page,
                },
            )

            for show in data.get("setlist", []):
                date = datetime.strptime(
                    show["eventDate"], "%d-%m-%Y"
                )

                if date >= cutoff:
                    continue

                songs = extract_songs(show)

                if len(songs) >= MIN_SONGS_PER_SHOW:
                    shows[show["id"]] = {
                        "date": show["eventDate"],
                        "songs": songs,
                        "source_url": show.get("url", ""),
                    }

            total = int(data.get("total", 0))
            size = int(data.get("itemsPerPage", 20))

            if page * size >= total:
                break

    return shows


def run_test(test):
    print(f"\nTEST: {test['name']}", flush=True)
    cutoff = datetime.strptime(test["cutoff"], "%Y-%m-%d")

    predicted = {}
    artist_results = []

    # Generate predictions before reading the target setlist.
    for artist in test["artists"]:
        shows = collect_sample(artist, cutoff)
        counts = Counter()
        labels = {}

        for show in shows.values():
            counts.update(show["songs"].keys())
            labels.update(show["songs"])

        ranked = sorted(
            counts,
            key=lambda song: (-counts[song], song),
        )
        picks = ranked[:test["picks_per_artist"]]

        for song in picks:
            predicted[song] = labels[song]

        artist_results.append({
            "artist": artist["name"],
            "sample_years": artist["years"],
            "usable_shows": len(shows),
            "picks": [
                {
                    "song": labels[song],
                    "show_count": counts[song],
                }
                for song in picks
            ],
            "sample": list(shows.values()),
        })

    prediction_file = OUTPUT / (
        "backtest_predictions_"
        + test["actual_setlist_id"]
        + ".json"
    )
    prediction_file.write_text(
        json.dumps(artist_results, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    actual_show = get_data(
        f"setlist/{test['actual_setlist_id']}"
    )

    if actual_show.get("eventDate") != cutoff.strftime("%d-%m-%Y"):
        raise SystemExit("Unexpected target setlist date.")

    actual = extract_songs(actual_show)

    if not actual:
        raise SystemExit("No usable songs in the target setlist.")

    hits = sorted(set(predicted) & set(actual))
    misses = sorted(set(actual) - set(predicted))
    extra = sorted(set(predicted) - set(actual))

    for artist in artist_results:
        print(
            f"\n{artist['artist']}: "
            f"{artist['usable_shows']} usable sampled shows"
        )
        for pick in artist["picks"]:
            print(f"  Pick: {pick['song']}")

        if artist["usable_shows"] < 5:
            print("  LIMITED DATA: fewer than five usable shows.")

    print("\nCORRECT PICKS")
    for song in hits:
        print(f"  {actual[song]}")

    print("\nACTUAL SONGS WE MISSED")
    for song in misses:
        print(f"  {actual[song]}")

    print("\nPICKS THAT WERE NOT PERFORMED")
    for song in extra:
        print(f"  {predicted[song]}")

    precision = len(hits) / len(predicted) if predicted else 0
    recall = len(hits) / len(actual)

    print(f"\nCorrect picks: {len(hits)}/{len(predicted)}")
    print(f"Actual songs covered: {len(hits)}/{len(actual)}")

    return {
        "test": test["name"],
        "correct_picks": len(hits),
        "predicted_song_count": len(predicted),
        "actual_song_count": len(actual),
        "precision": precision,
        "recall": recall,
        "hits": [actual[song] for song in hits],
        "misses": [actual[song] for song in misses],
        "extra_picks": [predicted[song] for song in extra],
        "actual_source": actual_show.get("url", ""),
        "artist_sample_sizes": {
            item["artist"]: item["usable_shows"]
            for item in artist_results
        },
    }


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    results = []

    for test in TESTS:
        results.append(run_test(test))
        (OUTPUT / "halftime_backtest_results.json").write_text(
            json.dumps(results, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

    print("\nBOTH TESTS COMPLETE")
    print(
        "This tests a simple frequency baseline using limited samples, "
        "not the previous 60/40 model."
    )
    print(
        "Song-name differences and snippets require review. "
        "Instrumental entries are included unless marked as tape."
    )
    print(
        "The 2022 test covers the whole show, so surprise-performer "
        "songs can appear among the misses."
    )
    print(
        "Historical records may have been edited after the events; "
        "this is a retrospective test, not a time-stamped forecast."
    )


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException as error:
        raise SystemExit(
            f"Request failed: {error}\n"
            "Completed requests are cached."
        ) from None
    except KeyboardInterrupt:
        print("\nStopped. Completed requests are cached.")
    finally:
        session.close()