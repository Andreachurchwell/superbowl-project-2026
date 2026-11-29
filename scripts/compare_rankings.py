from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"


def main():
    rankings = pd.read_csv(DATA / "song_rankings_v1.csv")

    # Recalculate frequencies directly from the saved show counts.
    shows = pd.read_csv(DATA / "performances.csv")
    shows["date"] = pd.to_datetime(shows["date"], errors="coerce")

    usable = shows.loc[
        (shows["unique_songs"] > 0)
        & shows["date"].notna()
        & (shows["date"].dt.year <= 2026)
    ].drop_duplicates("show_id")

    recent_total = usable.loc[
        usable["date"].dt.year == 2026, "show_id"
    ].nunique()

    historical_total = usable.loc[
        usable["date"].dt.year < 2026, "show_id"
    ].nunique()

    if not recent_total or not historical_total:
        raise SystemExit("Need recent and historical show data.")

    recent_frequency = rankings["recent_shows"] / recent_total
    historical_frequency = (
        rankings["historical_shows"] / historical_total
    )

    scenarios = {
        "historical_focus": 0.40,
        "balanced": 0.60,
        "recent_focus": 0.80,
    }

    rank_columns = []

    for name, recent_weight in scenarios.items():
        score_column = f"{name}_score"
        rank_column = f"{name}_rank"

        rankings[score_column] = 100 * (
            recent_weight * recent_frequency
            + (1 - recent_weight) * historical_frequency
        )

        # Equal scores receive equal ranks.
        rankings[rank_column] = (
            rankings[score_column]
            .rank(method="min", ascending=False)
            .astype(int)
        )

        rank_columns.append(rank_column)

    rankings["best_rank"] = rankings[rank_columns].min(axis=1)
    rankings["worst_rank"] = rankings[rank_columns].max(axis=1)
    rankings["rank_spread"] = (
        rankings["worst_rank"] - rankings["best_rank"]
    )

    rankings["top_15_in_all_scenarios"] = (
        rankings["worst_rank"] <= 15
    )

    rankings = rankings.sort_values(
        ["balanced_rank", "song"]
    )

    output = DATA / "ranking_weight_comparison.csv"
    rankings.to_csv(output, index=False)

    columns = [
        "song",
        "historical_focus_rank",
        "balanced_rank",
        "recent_focus_rank",
        "rank_spread",
    ]

    print("\nTOP 25 UNDER THE CURRENT WEIGHTS\n")
    print(rankings[columns].head(25).to_string(index=False))

    stable = rankings.loc[
        rankings["top_15_in_all_scenarios"]
    ]

    print("\nTOP 15 UNDER ALL THREE WEIGHT CHOICES\n")
    print(stable[columns].to_string(index=False))

    print(f"\nSaved: {output}")
    print(
        "\nThis checks sensitivity to weights, "
        "not predictive accuracy."
    )


if __name__ == "__main__":
    main()