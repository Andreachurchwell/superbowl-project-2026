import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"

# Editorial arrangement supported by the collected data.
# The ranking model does not predict order or duration.
DRAFT = [
    {
        "position": 1,
        "segment": "Public Service Announcement",
        "role": "Opening",
        "reason": "Ranks first under all three weighting choices.",
    },
    {
        "position": 2,
        "segment": "Niggas in Paris / Big Pimpin'",
        "role": "Recorded medley",
        "reason": (
            "Recorded together in seven 2026 shows. "
            "Both songs stay in the top 15 across weight choices."
        ),
    },
    {
        "position": 3,
        "segment": "Dirt Off Your Shoulder",
        "role": "Hit segment",
        "reason": "Stays in the top 15 across weight choices.",
    },
    {
        "position": 4,
        "segment": "I Just Wanna Love U (Give It 2 Me)",
        "role": "Hit segment",
        "reason": "Ranks fourth or fifth across weight choices.",
    },
    {
        "position": 5,
        "segment": "Run This Town",
        "role": "Potential guest segment",
        "reason": (
            "Stays in the top 15 across weight choices. "
            "Song selection does not establish guest attendance."
        ),
    },
    {
        "position": 6,
        "segment": "Empire State of Mind",
        "role": "Closing",
        "reason": (
            "Ranks third across weight choices. "
            "Closing placement is an editorial choice."
        ),
    },
]

ALTERNATES = [
    {
        "segment": "U Don't Know",
        "type": "High-ranking alternate",
        "reason": "Ranks fifth or sixth across weight choices.",
    },
    {
        "segment": (
            "Excuse Me Miss / La-La-La (Excuse Me Miss Again) / "
            "I Just Wanna Love U (Give It 2 Me)"
        ),
        "type": "Recorded medley alternate",
        "reason": (
            "Could replace the standalone I Just Wanna Love U segment. "
            "Check its count in the medley evidence table."
        ),
    },
    {
        "segment": "Brooklyn’s Finest",
        "type": "Biggie tribute option",
        "reason": (
            "Appears in two documented 2026 shows. "
            "Tribute inclusion is a scenario, not a model prediction."
        ),
    },
    {
        "segment": "I Love the Dough",
        "type": "Biggie tribute option",
        "reason": (
            "Appears in one documented 2026 show. "
            "No tribute sequence is established by this draft."
        ),
    },
    {
        "segment": "Numb / Encore",
        "type": "Recorded mashup alternate",
        "reason": (
            "Appears in the solo medley table. "
            "Does not establish a Linkin Park guest appearance."
        ),
    },
]

DISCLAIMER = (
    "Exploratory draft, not a confirmed setlist. "
    "Order and segment selection are editorial choices informed by "
    "frequency rankings. Duration, transitions between separate "
    "segments, guest attendance, and halftime accuracy are unverified."
)


def main():
    rankings = pd.read_csv(DATA / "ranking_weight_comparison.csv")
    medleys = pd.read_csv(DATA / "medley_candidates.csv")

    stable_songs = rankings.loc[
        rankings[
            [
                "historical_focus_rank",
                "balanced_rank",
                "recent_focus_rank",
            ]
        ].max(axis=1) <= 15,
        "song",
    ].tolist()

    medley_evidence = medleys[
        ["segment", "shows_2026", "total_shows"]
    ].to_dict("records")

    output = {
        "status": "editorial_draft_v1",
        "disclaimer": DISCLAIMER,
        "main_show": DRAFT,
        "alternates": ALTERNATES,
        "stable_top_15_songs": stable_songs,
        "recorded_medley_evidence": medley_evidence,
    }

    output_path = DATA / "halftime_draft_v1.json"
    output_path.write_text(
        json.dumps(output, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    print("\nHALFTIME SHOW — DRAFT 1\n")

    for segment in DRAFT:
        print(
            f"{segment['position']}. {segment['segment']} "
            f"({segment['role']})"
        )

    print("\nALTERNATES\n")

    for alternate in ALTERNATES:
        print(f"- {alternate['segment']} ({alternate['type']})")

    print(f"\n{DISCLAIMER}")
    print(f"\nSaved: {output_path}")


if __name__ == "__main__":
    main()