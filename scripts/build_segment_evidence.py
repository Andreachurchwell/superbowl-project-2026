import json
import unicodedata
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
OUTPUT = ROOT / "data" / "processed"


def normalize(value):
    text = unicodedata.normalize("NFKC", str(value))
    text = text.replace("’", "'").replace("‘", "'")
    return " ".join(text.split()).casefold()


def main():
    shows = json.loads(
        (RAW / "jay_z_setlists_all.json").read_text(encoding="utf-8")
    )

    rows = []

    for show in shows:
        date = pd.to_datetime(
            show.get("eventDate"),
            format="%d-%m-%Y",
            errors="coerce",
        )

        if pd.isna(date) or date.year != 2026:
            continue

        show_note = show.get("info", "")
        position = 0

        for section in show.get("sets", {}).get("set", []):
            for song in section.get("song", []):
                title = (song.get("name") or "").strip()

                if not title:
                    continue

                position += 1

                rows.append({
                    "show_id": show["id"],
                    "date": date.strftime("%Y-%m-%d"),
                    "venue": show.get("venue", {}).get("name", ""),
                    "position": position,
                    "segment": title,
                    "segment_key": normalize(title),
                    "tape_playback": bool(song.get("tape")),
                    "documented_guest": song.get("with", {}).get("name", ""),
                    "credited_artist": song.get("cover", {}).get("name", ""),
                    "performance_note": song.get("info", ""),
                    "show_note": show_note,
                    "source_url": show.get("url", ""),
                    # Fill these only after reviewing the notes.
                    "reviewed_vocals": "",
                    "reviewed_instrumentals": "",
                    "review_status": "not_reviewed",
                })

    if not rows:
        raise SystemExit("No 2026 song entries found.")

    OUTPUT.mkdir(parents=True, exist_ok=True)
    evidence = pd.DataFrame(rows)

    # Avoid overwriting any manual review work on a later run.
    evidence_path = OUTPUT / "recent_segment_review.csv"

    if evidence_path.exists():
        raise SystemExit(
            "recent_segment_review.csv already exists.\n"
            "Leaving it untouched to preserve any review edits."
        )

    evidence.to_csv(evidence_path, index=False)

    live = evidence.loc[~evidence["tape_playback"]].copy()

    summary = (
        live.groupby("segment_key", as_index=False)
        .agg(
            segment=("segment", "first"),
            shows_played=("show_id", "nunique"),
            last_performed=("date", "max"),
        )
        .sort_values(
            ["shows_played", "last_performed", "segment"],
            ascending=[False, False, True],
        )
    )

    summary.to_csv(
        OUTPUT / "recent_segment_counts.csv", index=False
    )

    guests = live.loc[
        live["documented_guest"].str.strip().ne("")
    ]

    guests.to_csv(
        OUTPUT / "recent_documented_guests.csv", index=False
    )

    print("\nMOST REPEATED ORIGINAL SEGMENT LABELS\n")
    print(
        summary[["segment", "shows_played"]]
        .head(20)
        .to_string(index=False)
    )

    print("\nDOCUMENTED GUEST APPEARANCES\n")
    print(
        guests[["date", "documented_guest", "segment"]]
        .to_string(index=False)
    )

    print("\nSaved:")
    print("- recent_segment_review.csv")
    print("- recent_segment_counts.csv")
    print("- recent_documented_guests.csv")
    print(
        "\nMixes remain intact. Similar labels are not automatically "
        "merged, and vocal/instrumental roles are not guessed."
    )


if __name__ == "__main__":
    main()