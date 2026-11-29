from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data" / "processed"


def main():
    songs = pd.read_csv(DATA_DIR / "song_performances.csv")
    shows = pd.read_csv(DATA_DIR / "performances.csv")

    songs["date"] = pd.to_datetime(songs["date"], errors="coerce")
    shows["date"] = pd.to_datetime(shows["date"], errors="coerce")

    # Exclude empty shows from the denominators.
    usable = shows.loc[shows["unique_songs"] > 0].copy()
    recent_shows = usable.loc[usable["date"].dt.year == 2026]
    older_shows = usable.loc[usable["date"].dt.year < 2026]

    # One appearance per song per show.
    songs = songs.drop_duplicates(["show_id", "song_key"])

    recent = songs.loc[songs["date"].dt.year == 2026]
    older = songs.loc[songs["date"].dt.year < 2026]

    comparison = (
        songs.groupby("song_key")
        .agg(
            song=("song", "first"),
            last_performed=("date", "max"),
        )
    )

    comparison["shows_2026"] = (
        recent.groupby("song_key")["show_id"].nunique()
    )
    comparison["shows_before_2026"] = (
        older.groupby("song_key")["show_id"].nunique()
    )

    count_columns = ["shows_2026", "shows_before_2026"]
    comparison[count_columns] = (
        comparison[count_columns].fillna(0).astype(int)
    )

    recent_total = recent_shows["show_id"].nunique()
    older_total = older_shows["show_id"].nunique()

    comparison["percent_2026"] = (
        (comparison["shows_2026"] / recent_total * 100).round(1)
        if recent_total else float("nan")
    )
    comparison["percent_before_2026"] = (
        (
            comparison["shows_before_2026"]
            / older_total
            * 100
        ).round(1)
        if older_total else float("nan")
    )

    comparison = comparison.sort_values(
        ["shows_2026", "shows_before_2026"],
        ascending=False,
    ).reset_index()

    output = DATA_DIR / "solo_song_comparison.csv"
    comparison.to_csv(output, index=False)

    print(f"2026 shows with song data: {recent_total}")
    print(f"Earlier shows with song data: {older_total}")

    columns = [
        "song",
        "shows_2026",
        "shows_before_2026",
        "last_performed",
    ]

    print("\nTOP 25 BY 2026 SHOW APPEARANCES\n")
    print(comparison[columns].head(25).to_string(index=False))

    # Search title variations, including medley labels.
    biggie_matches = comparison[
        comparison["song"].str.contains(
            r"brooklyn.*finest|love.*dough|young g",
            case=False,
            regex=True,
            na=False,
        )
    ]

    print("\nBIGGIE COLLABORATION TITLE CHECK\n")

    if biggie_matches.empty:
        print("No matching titles found. We need to inspect further.")
    else:
        print(biggie_matches[columns].to_string(index=False))

    print(f"\nSaved: {output}")
    print("\nThese are show counts, not halftime probabilities.")


if __name__ == "__main__":
    main()