import json
import unicodedata
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"

GUESTS = {
    "Jay-Z & Beyonce": {
        "guest": "Beyonce",
        "songs_to_review": [
            "'03 Bonnie & Clyde",
            "Crazy in Love",
            "Drunk in Love",
            "Part II (On the Run)",
        ],
    },
    "Jay-Z & Kanye West": {
        "guest": "Kanye West",
        "songs_to_review": [
            "Niggas in Paris",
            "Otis",
            "Gotta Have It",
            "No Church in the Wild",
            "Run This Town",
        ],
    },
    "Jay-Z & Justin Timberlake": {
        "guest": "Justin Timberlake",
        "songs_to_review": [
            "Holy Grail",
            "Suit & Tie",
        ],
    },
    "Jay-Z & Linkin Park": {
        "guest": "Linkin Park",
        "songs_to_review": [
            "Numb / Encore",
            "Big Pimpin' / Papercut",
            "Dirt Off Your Shoulder / Lying From You",
            "Jigga What / Faint",
        ],
    },
}


def normalize(text):
    text = unicodedata.normalize("NFKC", str(text))
    text = text.replace("’", "'").replace("‘", "'")
    return " ".join(text.split()).casefold()


def main():
    joint = pd.read_csv(
        DATA / "collaboration_song_performances.csv"
    )
    solo = pd.read_csv(
        DATA / "songs_with_segment_evidence.csv"
    )
    totals = pd.read_csv(
        DATA / "collaboration_collection_totals.csv"
    )

    joint["date"] = pd.to_datetime(joint["date"], errors="coerce")
    solo["date"] = pd.to_datetime(solo["date"], errors="coerce")

    joint["title_key"] = joint["song"].map(normalize)
    solo["title_key"] = solo["song"].map(normalize)

    output = []

    for act, details in GUESTS.items():
        act_rows = joint.loc[joint["act"] == act]
        total_row = totals.loc[totals["act"] == act]

        if total_row.empty:
            raise SystemExit(f"Missing collection totals for {act}")

        usable_shows = int(
            total_row.iloc[0]["shows_with_songs"]
        )

        for title in details["songs_to_review"]:
            key = normalize(title)

            # Match a full song label or a component of a recorded medley.
            def includes_title(label):
                if normalize(label) == key:
                    return True

                return key in [
                    normalize(part)
                    for part in str(label).split(" / ")
                ]

            joint_matches = act_rows.loc[
                act_rows["song"].map(includes_title)
            ]

            # Solo evidence already includes individual medley components.
            solo_matches = solo.loc[
                solo["title_key"] == key
            ]

            # Also check original labels for established mashups.
            original_matches = solo.loc[
                solo["original_segment"].map(normalize) == key
            ]

            solo_matches = pd.concat(
                [solo_matches, original_matches]
            ).drop_duplicates("show_id")

            recent_solo = solo_matches.loc[
                solo_matches["date"].dt.year == 2026
            ]

            dates = pd.concat([
                joint_matches["date"],
                solo_matches["date"],
            ]).dropna()

            sources = pd.concat([
                joint_matches["source_url"],
                solo_matches["source_url"],
            ]).dropna().unique().tolist()

            output.append({
                "guest_candidate": details["guest"],
                "song_or_mashup": title,
                "joint_shows_with_song": int(
                    joint_matches["show_id"].nunique()
                ),
                "joint_shows_with_song_data": usable_shows,
                "solo_shows_2026_with_song": int(
                    recent_solo["show_id"].nunique()
                ),
                "latest_song_record_in_collected_data": (
                    dates.max().strftime("%Y-%m-%d")
                    if not dates.empty else None
                ),
                "source_urls": sources,
            })

    output_path = DATA / "guest_song_evidence.json"
    output_path.write_text(
        json.dumps(
            {
                "status": "historical_evidence_not_guest_probabilities",
                "coverage": (
                    "Four downloaded joint artist collections only. "
                    "Song appearances in solo shows do not prove "
                    "the collaborator attended."
                ),
                "candidates": output,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    table = pd.DataFrame(output)

    for guest in table["guest_candidate"].unique():
        print(f"\n{guest.upper()}\n")
        print(
            table.loc[
                table["guest_candidate"] == guest,
                [
                    "song_or_mashup",
                    "joint_shows_with_song",
                    "solo_shows_2026_with_song",
                ],
            ].to_string(index=False)
        )

    print(f"\nSaved: {output_path}")
    print(
        "\nJoint-show counts describe historical song appearances, "
        "not confirmed guests or halftime probabilities."
    )
    print(
        "Zero means no matching entry in these collected records, "
        "not that a collaboration never happened."
    )


if __name__ == "__main__":
    main()