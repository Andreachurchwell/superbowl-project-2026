import json
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
INPUT_FILE = PROJECT_ROOT / "data" / "raw" / "jay_z_setlists_all.json"
OUTPUT_DIR = PROJECT_ROOT / "data" / "processed"


def main():
    if not INPUT_FILE.exists():
        raise SystemExit("Run scripts/fetch_setlists.py first.")

    setlists = json.loads(INPUT_FILE.read_text(encoding="utf-8"))
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    performances = []
    song_rows = []

    for show in setlists:
        show_id = show["id"]
        event_date = pd.to_datetime(
            show.get("eventDate"),
            format="%d-%m-%Y",
            errors="coerce",
        )

        venue = show.get("venue", {})
        city = venue.get("city", {})

        # Count a song only once per show.
        # Exclude entries explicitly marked as tape playback.
        songs_in_show = {}

        for section in show.get("sets", {}).get("set", []):
            for song in section.get("song", []):
                name = (song.get("name") or "").strip()

                if not name or song.get("tape"):
                    continue

                # Normalize spacing and capitalization for matching.
                song_key = " ".join(name.split()).casefold()
                songs_in_show.setdefault(song_key, name)

        performances.append({
            "show_id": show_id,
            "date": event_date,
            "venue": venue.get("name", ""),
            "city": city.get("name", ""),
            "unique_songs": len(songs_in_show),
            "source_url": show.get("url", ""),
        })

        for song_key, song_name in songs_in_show.items():
            song_rows.append({
                "show_id": show_id,
                "date": event_date,
                "song_key": song_key,
                "song": song_name,
                "source_url": show.get("url", ""),
            })

    shows_df = pd.DataFrame(performances)
    songs_df = pd.DataFrame(song_rows)

    shows_df.to_csv(OUTPUT_DIR / "performances.csv", index=False)

    if songs_df.empty:
        raise SystemExit("No song entries found. Saved performances.csv.")

    songs_df.to_csv(OUTPUT_DIR / "song_performances.csv", index=False)

    shows_with_songs = int((shows_df["unique_songs"] > 0).sum())

    summary = (
        songs_df.groupby("song_key", as_index=False)
        .agg(
            song=("song", "first"),
            shows_played=("show_id", "nunique"),
            first_performed=("date", "min"),
            last_performed=("date", "max"),
        )
    )

    summary["percent_of_documented_shows"] = (
        summary["shows_played"] / shows_with_songs * 100
    ).round(1)

    summary = summary.sort_values(
        ["shows_played", "last_performed"],
        ascending=[False, False],
    ).drop(columns="song_key")

    summary.to_csv(OUTPUT_DIR / "song_summary.csv", index=False)

    print(f"Total performances: {len(shows_df)}")
    print(f"Performances with song data: {shows_with_songs}")
    print(
        "Performances without usable songs: "
        f"{len(shows_df) - shows_with_songs}"
    )
    print(f"Distinct song labels: {len(summary)}")

    print("\nTop 20 songs by documented show appearances:\n")
    print(
        summary[["song", "shows_played", "last_performed"]]
        .head(20)
        .to_string(index=False)
    )

    print(f"\nSaved CSV files in: {OUTPUT_DIR}")
    print(
        "\nThese are historical counts, "
        "not halftime prediction probabilities."
    )


if __name__ == "__main__":
    main()