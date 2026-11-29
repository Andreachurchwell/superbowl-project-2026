import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
INPUT_DIR = ROOT / "data" / "raw" / "collaborations"
OUTPUT_DIR = ROOT / "data" / "processed"

COLLECTIONS = {
    "jay_z_beyonce": "Jay-Z & Beyonce",
    "jay_z_kanye": "Jay-Z & Kanye West",
    "jay_z_timberlake": "Jay-Z & Justin Timberlake",
    "jay_z_linkin_park": "Jay-Z & Linkin Park",
}


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    rows = []
    totals = []

    for folder, act in COLLECTIONS.items():
        path = INPUT_DIR / folder / "all_setlists.json"

        if not path.exists():
            raise SystemExit(f"Missing collection: {path}")

        shows = json.loads(path.read_text(encoding="utf-8"))
        seen_shows = set()
        usable_shows = 0

        for show in shows:
            show_id = show["id"]

            if show_id in seen_shows:
                continue

            seen_shows.add(show_id)
            date = pd.to_datetime(
                show.get("eventDate"),
                format="%d-%m-%Y",
                errors="coerce",
            )

            songs = {}

            for section in show.get("sets", {}).get("set", []):
                for song in section.get("song", []):
                    name = (song.get("name") or "").strip()

                    if not name or song.get("tape"):
                        continue

                    key = " ".join(name.split()).casefold()
                    songs.setdefault(key, name)

            if songs:
                usable_shows += 1

            for key, name in songs.items():
                rows.append({
                    "act": act,
                    "show_id": show_id,
                    "date": date,
                    "song_key": key,
                    "song": name,
                    "source_url": show.get("url", ""),
                })

        totals.append({
            "act": act,
            "total_shows": len(seen_shows),
            "shows_with_songs": usable_shows,
        })

    totals_df = pd.DataFrame(totals)
    totals_df.to_csv(
        OUTPUT_DIR / "collaboration_collection_totals.csv",
        index=False,
    )

    if not rows:
        raise SystemExit("No usable songs found.")

    songs_df = pd.DataFrame(rows)
    songs_df.to_csv(
        OUTPUT_DIR / "collaboration_song_performances.csv",
        index=False,
    )

    summary = (
        songs_df.groupby(["act", "song_key"], as_index=False)
        .agg(
            song=("song", "first"),
            shows_played=("show_id", "nunique"),
            last_performed=("date", "max"),
        )
        .merge(
            totals_df[["act", "shows_with_songs"]],
            on="act",
            validate="many_to_one",
        )
    )

    summary["percent_of_documented_shows"] = (
        summary["shows_played"]
        / summary["shows_with_songs"]
        * 100
    ).round(1)

    summary = summary.sort_values(
        ["act", "shows_played", "last_performed"],
        ascending=[True, False, False],
    ).drop(columns="song_key")

    summary.to_csv(
        OUTPUT_DIR / "collaboration_song_summary.csv",
        index=False,
    )

    for act in COLLECTIONS.values():
        total = totals_df.loc[totals_df["act"] == act].iloc[0]

        print(f"\n{act}")
        print(
            f"{total['total_shows']} shows; "
            f"{total['shows_with_songs']} with song data\n"
        )

        print(
            summary.loc[
                summary["act"] == act,
                ["song", "shows_played", "last_performed"],
            ]
            .head(10)
            .to_string(index=False)
        )

    print(f"\nSaved CSV files in: {OUTPUT_DIR}")
    print(
        "\nThese counts include either artist's songs. "
        "They are not yet added to Jay-Z's solo rankings."
    )


if __name__ == "__main__":
    main()