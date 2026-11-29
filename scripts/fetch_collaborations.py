import json
import math
import os
import time
import unicodedata
from pathlib import Path

import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "collaborations"
SEARCH_DIR = RAW / "artist_search"
SOLO_ID = "f82bcf78-5b69-4622-a5ef-73800768d9ac"

SEARCH_NAMES = ["Jay-Z", "Jay Z", "JAY‐Z", "JAŸ-Z"]

# Reuse folders created by the previous script.
EXISTING_FOLDERS = {
    "6a8cb21e-37ad-4942-9f93-ca195cd0b262": "jay_z_beyonce",
    "36aa9cde-8602-474f-8b42-35c063a813f7": "jay_z_kanye",
    "a883638a-71d7-459f-b0e6-be04773ca146": "jay_z_timberlake",
    "ae681605-2801-4120-9a48-e18752042306": "jay_z_linkin_park",
}

load_dotenv(ROOT / ".env")
key = os.getenv("SETLIST_FM_API_KEY")

if not key:
    raise SystemExit("Missing SETLIST_FM_API_KEY in .env")

session = requests.Session()
session.headers.update({
    "x-api-key": key,
    "Accept": "application/json",
})


def save_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def get_data(endpoint, params, cache_path):
    if cache_path.exists():
        return json.loads(cache_path.read_text(encoding="utf-8"))

    time.sleep(2)

    response = session.get(
        f"https://api.setlist.fm/rest/1.0/{endpoint}",
        params=params,
        timeout=30,
    )

    if response.status_code == 429:
        raise SystemExit(
            "Rate limit reached. Your progress is saved.\n"
            f"Retry-After: {response.headers.get('Retry-After', 'not provided')}\n"
            "Wait before running the script again."
        )

    if response.status_code == 404:
        # Preserve the fact that this query returned no results.
        data = {"total": 0, "itemsPerPage": 1}
    elif response.status_code != 200:
        raise SystemExit(
            f"HTTP {response.status_code} for {endpoint}.\n"
            "Your progress is saved."
        )
    else:
        data = response.json()

    save_json(cache_path, data)
    return data


def page_count(data):
    total = int(data.get("total", 0))
    size = int(data.get("itemsPerPage", 1))

    if size <= 0:
        raise SystemExit("Unexpected API page size.")

    return math.ceil(total / size)


def mentions_jay_z(name):
    normalized = unicodedata.normalize("NFKD", name.casefold())
    letters_only = "".join(
        character for character in normalized
        if character.isalnum()
    )
    return "jayz" in letters_only


def discover_artists():
    artists = {}

    for search_index, name in enumerate(SEARCH_NAMES, start=1):
        print(f"\nSearching artist records: {name}")

        def search_page(page):
            return get_data(
                "search/artists",
                {
                    "artistName": name,
                    "sort": "relevance",
                    "p": page,
                },
                SEARCH_DIR / f"query_{search_index}_page_{page}.json",
            )

        first = search_page(1)
        pages = page_count(first)

        for page in range(1, pages + 1):
            data = first if page == 1 else search_page(page)
            print(f"  Search page {page}/{pages}")

            for artist in data.get("artist", []):
                if (
                    artist["mbid"] != SOLO_ID
                    and mentions_jay_z(artist["name"])
                ):
                    artists[artist["mbid"]] = artist

    records = sorted(artists.values(), key=lambda item: item["name"])
    save_json(RAW / "discovered_artists.json", records)
    print(f"\nFound {len(records)} related artist records.")
    return records


def collect_artist(artist):
    artist_id = artist["mbid"]
    folder_name = EXISTING_FOLDERS.get(artist_id, artist_id)
    folder = RAW / folder_name

    print(f"\nCollecting: {artist['name']}")

    def fetch_page(page):
        return get_data(
            f"artist/{artist_id}/setlists",
            {"p": page},
            folder / f"page_{page}.json",
        )

    first = fetch_page(1)
    pages = page_count(first)
    shows = {}

    for page in range(1, pages + 1):
        data = first if page == 1 else fetch_page(page)

        # An unexpected missing page should not silently truncate a collection.
        if not data.get("setlist") and int(first.get("total", 0)) > 0:
            raise SystemExit(
                f"Missing setlists on page {page} for {artist['name']}.\n"
                "Stopping for inspection. Progress is saved."
            )

        for show in data.get("setlist", []):
            shows[show["id"]] = show

        print(f"  Page {page}/{pages}")

    records = list(shows.values())
    save_json(folder / "all_setlists.json", records)

    with_songs = sum(
        any(
            (song.get("name") or "").strip()
            and not song.get("tape")
            for section in show.get("sets", {}).get("set", [])
            for song in section.get("song", [])
        )
        for show in records
    )

    print(f"  {len(records)} performances; {with_songs} with songs")

    return {
        "artist": artist["name"],
        "artist_mbid": artist_id,
        "details": artist.get("disambiguation", ""),
        "source_url": artist.get("url", ""),
        "performances": len(records),
        "performances_with_songs": with_songs,
        "data_file": str(
            (folder / "all_setlists.json").relative_to(ROOT)
        ),
    }


def main():
    artists = discover_artists()
    summaries = []

    for artist in artists:
        summaries.append(collect_artist(artist))

        # Save the summary after every completed artist.
        save_json(RAW / "collection_summary_all.json", summaries)

    useful = [
        item for item in summaries
        if item["performances_with_songs"] > 0
    ]

    print("\nCOLLECTION COMPLETE")
    print(f"Related artist records checked: {len(summaries)}")
    print(f"Records with usable song data: {len(useful)}")

    for item in useful:
        print(
            f"{item['artist']}: "
            f"{item['performances']} performances, "
            f"{item['performances_with_songs']} with songs"
        )

    print(
        "\nThese are candidate collaboration records, "
        "not confirmed halftime guests."
    )


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException as error:
        raise SystemExit(
            f"Connection problem: {error}\n"
            "Progress is saved. You can rerun the script."
        ) from None
    except KeyboardInterrupt:
        print("\nStopped. Progress is saved.")
    finally:
        session.close()