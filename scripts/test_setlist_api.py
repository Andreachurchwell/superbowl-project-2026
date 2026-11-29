import os
from pathlib import Path

import requests
from dotenv import load_dotenv

project_root = Path(__file__).resolve().parent.parent
load_dotenv(project_root / ".env")

api_key = os.getenv("SETLIST_FM_API_KEY")

if not api_key:
    raise SystemExit("Missing SETLIST_FM_API_KEY in your .env file.")

try:
    response = requests.get(
        "https://api.setlist.fm/rest/1.0/search/artists",
        headers={
            "x-api-key": api_key,
            "Accept": "application/json",
        },
        params={
            "artistName": "Jay-Z",
            "sort": "relevance",
            "p": 1,
        },
        timeout=30,
    )

    if response.status_code != 200:
        raise SystemExit(
            f"Request failed: HTTP {response.status_code}. "
            "Check your key and API access."
        )

    artists = response.json().get("artist", [])

    if not artists:
        print("Connected, but no artists were found.")
    else:
        print("Connected! Artist matches sorted by relevance:\n")

        for artist in artists:
            print(f"Name: {artist['name']}")
            print(f"Artist ID: {artist['mbid']}")

            if artist.get("disambiguation"):
                print(f"Details: {artist['disambiguation']}")

            print(f"URL: {artist.get('url', 'Not available')}")
            print()

except requests.RequestException as error:
    raise SystemExit(f"Connection problem: {error}") from None