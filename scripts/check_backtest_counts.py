import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"
INPUT = DATA / "backtest_predictions_4b880fb2.json"


def main():
    artists = json.loads(INPUT.read_text(encoding="utf-8"))

    for artist in artists:
        name = artist["artist"]
        sample = artist["sample"]
        counts = Counter()
        labels = {}
        setlist_patterns = Counter()

        for show in sample:
            songs = show["songs"]

            # Each song counts once per show.
            counts.update(songs.keys())
            labels.update(songs)

            # Same song selection, regardless of running order.
            setlist_patterns[tuple(sorted(songs))] += 1

        print(f"\n{'=' * 55}")
        print(name)
        print(f"Usable shows: {len(sample)}")
        print(f"Different song-selection patterns: {len(setlist_patterns)}")

        if not counts:
            print("NO SONG DATA: this artist could not receive any picks.")
            continue

        print(
            "Most repeated song-selection pattern: "
            f"{max(setlist_patterns.values())} shows"
        )

        ranked = sorted(
            counts,
            key=lambda key: (-counts[key], key),
        )

        selected = {
            # The saved sample uses these exact labels.
            pick["song"]
            for pick in artist["picks"]
        }

        print("\nTOP 20 BY SHOW COUNT")
        for key in ranked[:20]:
            marker = " [PICKED]" if labels[key] in selected else ""
            print(
                f"  {counts[key]:>3}/{len(sample)} shows | "
                f"{labels[key]}{marker}"
            )

        number_of_picks = len(artist["picks"])

        if number_of_picks:
            cutoff = counts[ranked[number_of_picks - 1]]
            tied = [
                key for key in ranked
                if counts[key] == cutoff
            ]
            higher_count = sum(
                count > cutoff for count in counts.values()
            )
            available_slots = number_of_picks - higher_count

            print(f"\nSELECTION CUTOFF: {cutoff} show appearances")
            print(
                f"{len(tied)} songs tied for "
                f"{available_slots} remaining slot(s)."
            )

            if len(tied) > available_slots:
                print("Alphabetical ordering decided among these songs:")

                for key in tied:
                    marker = (
                        " [PICKED]" if labels[key] in selected else ""
                    )
                    print(f"  {labels[key]}{marker}")
            else:
                print("No unresolved tie at the cutoff.")

    print("\nThis checks the existing baseline without changing its picks.")


if __name__ == "__main__":
    main()