from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"

RECENT_WEIGHT = 0.60
HISTORICAL_WEIGHT = 0.40

# Merge a confirmed title variation.
ALIASES = {
    "la-la-la": "la-la-la (excuse me miss again)",
}


def main():
    songs = pd.read_csv(DATA / "songs_with_segment_evidence.csv")
    shows = pd.read_csv(DATA / "performances.csv")

    songs["date"] = pd.to_datetime(songs["date"], errors="coerce")
    shows["date"] = pd.to_datetime(shows["date"], errors="coerce")

    songs["song_key"] = songs["song_key"].replace(ALIASES)

    songs.loc[
        songs["song_key"] == "la-la-la (excuse me miss again)",
        "song",
    ] = "La-La-La (Excuse Me Miss Again)"

    # Only count dated shows with usable songs.
    usable = shows.loc[
        (shows["unique_songs"] > 0)
        & shows["date"].notna()
        & (shows["date"].dt.year <= 2026)
    ].drop_duplicates("show_id")

    songs = songs.loc[
        songs["show_id"].isin(usable["show_id"])
    ].drop_duplicates(["show_id", "song_key"])

    recent = songs.loc[songs["date"].dt.year == 2026]
    historical = songs.loc[songs["date"].dt.year < 2026]

    recent_total = usable.loc[
        usable["date"].dt.year == 2026, "show_id"
    ].nunique()

    historical_total = usable.loc[
        usable["date"].dt.year < 2026, "show_id"
    ].nunique()

    if not recent_total or not historical_total:
        raise SystemExit("Need both recent and historical show data.")

    rankings = songs.groupby("song_key").agg(
        song=("song", "first"),
        last_performed=("date", "max"),
    )

    rankings["recent_shows"] = (
        recent.groupby("song_key")["show_id"].nunique()
    )
    rankings["historical_shows"] = (
        historical.groupby("song_key")["show_id"].nunique()
    )

    counts = ["recent_shows", "historical_shows"]
    rankings[counts] = rankings[counts].fillna(0).astype(int)

    rankings["recent_frequency_pct"] = (
        rankings["recent_shows"] / recent_total * 100
    )
    rankings["historical_frequency_pct"] = (
        rankings["historical_shows"] / historical_total * 100
    )

    rankings["ranking_score"] = (
        RECENT_WEIGHT * rankings["recent_frequency_pct"]
        + HISTORICAL_WEIGHT * rankings["historical_frequency_pct"]
    )

    rankings = rankings.sort_values(
        ["ranking_score", "last_performed"],
        ascending=False,
    ).reset_index()

    rankings.insert(0, "rank", range(1, len(rankings) + 1))

    numeric = [
        "recent_frequency_pct",
        "historical_frequency_pct",
        "ranking_score",
    ]
    rankings[numeric] = rankings[numeric].round(2)

    rankings.to_csv(DATA / "song_rankings_v1.csv", index=False)

    columns = [
        "rank",
        "song",
        "recent_shows",
        "historical_shows",
        "ranking_score",
    ]

    print(
        f"\nBased on {recent_total} shows from 2026 "
        f"and {historical_total} earlier shows."
    )
    print("\nFIRST SONG RANKING\n")
    print(rankings[columns].head(25).to_string(index=False))

    biggie = rankings[
        rankings["song"].str.contains(
            r"brooklyn.*finest|love.*dough|young g",
            case=False,
            regex=True,
            na=False,
        )
    ]

    print("\nBIGGIE COLLABORATIONS\n")
    print(biggie[columns].to_string(index=False))

    print("\nSaved: data/processed/song_rankings_v1.csv")
    print("Scores are ranking points, NOT halftime probabilities.")
    print("Recorded medley combinations remain in medley_candidates.csv.")


if __name__ == "__main__":
    main()