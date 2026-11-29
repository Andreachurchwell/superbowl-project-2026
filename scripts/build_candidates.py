import re
import unicodedata
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"


def normalize(text):
    text = unicodedata.normalize("NFKC", text)
    text = text.replace("’", "'").replace("‘", "'")
    return " ".join(text.split()).casefold()


def main():
    performances = pd.read_csv(DATA / "song_performances.csv")
    performances["date"] = pd.to_datetime(
        performances["date"], errors="coerce"
    )

    song_rows = []
    segment_rows = []

    for row in performances.to_dict("records"):
        original = row["song"]

        # Split only spaced slashes. Preserve the original label.
        parts = [
            part.strip()
            for part in re.split(r"\s+/\s+", original)
            if part.strip()
        ]

        segment_rows.append({
            "show_id": row["show_id"],
            "date": row["date"],
            "segment": original,
            "segment_key": normalize(original),
            "is_medley": len(parts) > 1,
            "source_url": row["source_url"],
        })

        for position, song in enumerate(parts, start=1):
            song_rows.append({
                "show_id": row["show_id"],
                "date": row["date"],
                "song": song,
                "song_key": normalize(song),
                "original_segment": original,
                "position_in_segment": position,
                "source_url": row["source_url"],
            })

    expanded = pd.DataFrame(song_rows)
    expanded.to_csv(
        DATA / "songs_with_segment_evidence.csv", index=False
    )

    # A song counts once per show, even if it appears twice.
    unique_songs = expanded.drop_duplicates(["show_id", "song_key"])

    song_summary = (
        unique_songs.groupby("song_key", as_index=False)
        .agg(
            song=("song", "first"),
            total_shows=("show_id", "nunique"),
            last_performed=("date", "max"),
        )
    )

    recent_counts = (
        unique_songs.loc[unique_songs["date"].dt.year == 2026]
        .groupby("song_key")["show_id"]
        .nunique()
    )

    song_summary["shows_2026"] = (
        song_summary["song_key"]
        .map(recent_counts)
        .fillna(0)
        .astype(int)
    )

    song_summary = song_summary.sort_values(
        ["shows_2026", "total_shows"], ascending=False
    )
    song_summary.to_csv(DATA / "song_candidates.csv", index=False)

    segments = pd.DataFrame(segment_rows).drop_duplicates(
        ["show_id", "segment_key"]
    )

    medleys = segments.loc[segments["is_medley"]].copy()

    medley_summary = (
        medleys.groupby("segment_key", as_index=False)
        .agg(
            segment=("segment", "first"),
            total_shows=("show_id", "nunique"),
            last_performed=("date", "max"),
        )
    )

    recent_medleys = (
        medleys.loc[medleys["date"].dt.year == 2026]
        .groupby("segment_key")["show_id"]
        .nunique()
    )

    medley_summary["shows_2026"] = (
        medley_summary["segment_key"]
        .map(recent_medleys)
        .fillna(0)
        .astype(int)
    )

    medley_summary = medley_summary.sort_values(
        ["shows_2026", "total_shows"], ascending=False
    )
    medley_summary.to_csv(DATA / "medley_candidates.csv", index=False)

    print("\nTOP SONGS — INCLUDING MEDLEY APPEARANCES\n")
    print(
        song_summary[["song", "shows_2026", "total_shows"]]
        .head(20)
        .to_string(index=False)
    )

    print("\nRECORDED MEDLEY COMBINATIONS\n")
    print(
        medley_summary[["segment", "shows_2026", "total_shows"]]
        .head(15)
        .to_string(index=False)
    )

    print("\nSaved candidate tables and original segment evidence.")
    print(
        "Slash-separated labels are treated as candidate medleys; "
        "they still need review. No audio or timing is inferred."
    )


if __name__ == "__main__":
    main()