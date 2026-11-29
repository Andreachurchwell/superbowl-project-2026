import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"
INPUT = DATA / "backtest_predictions_4b880fb2.json"
OUTPUT = DATA / "backtest_tie_aware_candidates.json"

PICKS_PER_ARTIST = 2


def main():
    artists = json.loads(INPUT.read_text(encoding="utf-8"))
    results = []

    for artist in artists:
        counts = Counter()
        labels = {}

        for show in artist["sample"]:
            counts.update(show["songs"].keys())
            labels.update(show["songs"])

        print(f"\n{artist['artist']}")

        if not counts:
            print("  INSUFFICIENT DATA — no prediction.")
            results.append({
                "artist": artist["artist"],
                "status": "insufficient_data",
                "usable_shows": 0,
            })
            continue

        ordered_counts = sorted(counts.values(), reverse=True)
        slots = min(PICKS_PER_ARTIST, len(ordered_counts))
        cutoff = ordered_counts[slots - 1]

        selected = [
            key for key, count in counts.items()
            if count > cutoff
        ]
        boundary = [
            key for key, count in counts.items()
            if count == cutoff
        ]

        remaining_slots = slots - len(selected)
        unresolved = len(boundary) > remaining_slots

        if not unresolved:
            selected.extend(boundary)
            boundary = []
            remaining_slots = 0

        def evidence(keys):
            return [
                {
                    "song": labels[key],
                    "shows_played": counts[key],
                    "sampled_shows": len(artist["sample"]),
                }
                for key in sorted(keys)
            ]

        result = {
            "artist": artist["artist"],
            "status": (
                "unresolved_tie" if unresolved
                else "frequency_selection"
            ),
            "usable_shows": len(artist["sample"]),
            "selected": evidence(selected),
            "unresolved_slots": remaining_slots,
            "tied_candidates": evidence(boundary),
        }
        results.append(result)

        for song in result["selected"]:
            print(
                f"  Selected: {song['song']} "
                f"({song['shows_played']}/{song['sampled_shows']} shows)"
            )

        if unresolved:
            print(
                f"  Cannot choose {remaining_slots} song(s) "
                f"from {len(boundary)} tied candidates:"
            )
            for song in result["tied_candidates"]:
                print(f"    {song['song']}")
        else:
            print("  No unresolved selection tie.")

    OUTPUT.write_text(
        json.dumps(results, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    print(f"\nSaved: {OUTPUT}")
    print(
        "Tied candidates are alternatives, not extra predictions. "
        "Actual halftime results were not used to select them."
    )


if __name__ == "__main__":
    main()