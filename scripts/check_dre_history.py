import json
from datetime import datetime

import requests

from backtest_halftime import (
    CACHE,
    OUTPUT,
    extract_songs,
    find_artist,
    get_data,
    session,
)

# A bounded search, not a complete career download.
YEARS = [2016, 2015, 2014, 2012, 2011, 2001, 2000]
CUTOFF = datetime(2022, 2, 13)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)

    artist_id = find_artist("Dr. Dre")
    records = {}

    for year in YEARS:
        print(f"\nChecking Dr. Dre: {year}", flush=True)

        # One page per year for this coverage check.
        data = get_data(
            "search/setlists",
            {
                "artistMbid": artist_id,
                "year": year,
                "p": 1,
            },
        )

        print(
            f"  Listed records: {data.get('total', 0)}; "
            "inspecting the first page"
        )

        for show in data.get("setlist", []):
            date = datetime.strptime(
                show["eventDate"], "%d-%m-%Y"
            )

            if date >= CUTOFF:
                continue

            songs = extract_songs(show)

            if not songs:
                continue

            records[show["id"]] = {
                "show_id": show["id"],
                "date": show["eventDate"],
                "venue": show.get("venue", {}).get("name", ""),
                "songs": songs,
                "source_url": show.get("url", ""),
            }

            print(
                f"  {show['eventDate']} | "
                f"{show.get('venue', {}).get('name', '')} | "
                f"{len(songs)} songs"
            )

    output = OUTPUT / "dre_historical_coverage.json"
    output.write_text(
        json.dumps(
            {
                "years_checked": YEARS,
                "pages_per_year": 1,
                "performances": list(records.values()),
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    print(f"\nFound {len(records)} performances with song data.")
    print(f"Saved: {output}")
    print(
        "Includes short appearances for inspection. "
        "Older performances are historical context, not recent evidence."
    )


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException as error:
        raise SystemExit(
            f"Request failed: {error}\n"
            "Completed requests are cached."
        ) from None
    finally:
        session.close()