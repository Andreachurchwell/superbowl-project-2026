from pathlib import Path
import unicodedata

import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"

URL = (
    "https://raw.githubusercontent.com/utdata/"
    "rwd-billboard-data/main/data-out/hot-100-current.csv"
)


def normalize_artist(value):
    text = unicodedata.normalize("NFKD", str(value)).casefold()
    return "".join(character for character in text if character.isalnum())


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    PROCESSED.mkdir(parents=True, exist_ok=True)
    path = RAW / "billboard_hot_100.csv"

    if path.exists():
        print("Using saved chart archive.")
    else:
        print("Downloading one chart archive...", flush=True)

        # Stream to a temporary file so an interrupted download
        # is not mistaken for a complete archive.
        temporary = path.with_suffix(".download")

        with requests.get(URL, stream=True, timeout=90) as response:
            response.raise_for_status()

            with temporary.open("wb") as file:
                for chunk in response.iter_content(chunk_size=1024 * 1024):
                    if chunk:
                        file.write(chunk)

        temporary.replace(path)

    charts = pd.read_csv(path, low_memory=False)

    required = {"title", "performer", "chart_week", "current_week"}

    if not required.issubset(charts.columns):
        raise SystemExit(
            f"Unexpected columns: {list(charts.columns)}\n"
            "Send me this output before continuing."
        )

    charts["chart_week"] = pd.to_datetime(
        charts["chart_week"], errors="coerce"
    )
    charts["current_week"] = pd.to_numeric(
        charts["current_week"], errors="coerce"
    )

    # Keep only charts available by our project date.
    charts = charts.loc[
        charts["chart_week"] <= pd.Timestamp("2026-11-29")
    ]

    # Includes chart credits where Jay-Z is a featured artist.
    matching = charts.loc[
        charts["performer"]
        .map(normalize_artist)
        .str.contains("jayz", regex=False)
    ].copy()

    matching.to_csv(
        PROCESSED / "jay_z_chart_entries.csv", index=False
    )

    summary = (
        matching.groupby(["title", "performer"], as_index=False)
        .agg(
            peak_position=("current_week", "min"),
            chart_weeks=("chart_week", "nunique"),
            first_chart_date=("chart_week", "min"),
            last_chart_date=("chart_week", "max"),
        )
        .sort_values(
            ["peak_position", "chart_weeks"],
            ascending=[True, False],
        )
    )

    summary.to_csv(
        PROCESSED / "jay_z_chart_history.csv", index=False
    )

    print("\nTOP CHART RECORDS CREDITING JAY-Z\n")
    print(
        summary[["title", "performer", "peak_position", "chart_weeks"]]
        .head(25)
        .to_string(index=False)
    )

    print("\nSaved: data/processed/jay_z_chart_history.csv")
    print(
        "Credits and title variations still need matching. "
        "No matching chart record does not mean a song is unimportant."
    )


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException as error:
        raise SystemExit(f"Download failed: {error}") from None