import json
import math
import os
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = PROJECT_ROOT / "data" / "raw"
ARTIST_ID = "f82bcf78-5b69-4622-a5ef-73800768d9ac"

load_dotenv(PROJECT_ROOT / ".env")
api_key = os.getenv("SETLIST_FM_API_KEY")

if not api_key:
    raise SystemExit("Missing SETLIST_FM_API_KEY in your .env file.")

RAW_DIR.mkdir(parents=True, exist_ok=True)

session = requests.Session()
session.headers.update({
    "x-api-key": api_key,
    "Accept": "application/json",
})


def get_page(page_number):
    file_path = RAW_DIR / f"jay_z_setlists_page_{page_number}.json"

    if file_path.exists():
        print(f"Page {page_number}: using saved file")
        return json.loads(file_path.read_text(encoding="utf-8"))

    # Space out requests. Stop if the service asks us to wait.
    time.sleep(2)

    response = session.get(
        f"https://api.setlist.fm/rest/1.0/artist/{ARTIST_ID}/setlists",
        params={"p": page_number},
        timeout=30,
    )

    if response.status_code == 429:
        retry_after = response.headers.get("Retry-After")
        message = "API rate limit reached. Your downloaded pages are saved."
        if retry_after:
            message += f"\nRetry-After from server: {retry_after}"
        raise SystemExit(
            message + "\nWait before running the script again."
        )

    if response.status_code != 200:
        raise SystemExit(
            f"Page {page_number}: HTTP {response.status_code}. "
            "Your downloaded pages are saved."
        )

    data = response.json()

    if not isinstance(data.get("setlist"), list):
        raise SystemExit(
            f"Page {page_number}: unexpected response. Stopping."
        )

    file_path.write_text(
        json.dumps(data, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    print(
        f"Page {page_number}: "
        f"saved {len(data['setlist'])} performances"
    )
    return data


def main():
    first_page = get_page(1)
    total = int(first_page["total"])
    page_size = int(first_page["itemsPerPage"])

    if page_size <= 0:
        raise SystemExit("Unexpected page size from API.")

    total_pages = math.ceil(total / page_size)
    all_setlists = list(first_page["setlist"])

    print(f"\nAvailable: {total} performances across {total_pages} pages\n")

    for page_number in range(2, total_pages + 1):
        data = get_page(page_number)
        all_setlists.extend(data["setlist"])

    # Keep one record per performance ID.
    unique_setlists = {
        setlist["id"]: setlist
        for setlist in all_setlists
    }

    output_path = RAW_DIR / "jay_z_setlists_all.json"
    output_path.write_text(
        json.dumps(
            list(unique_setlists.values()),
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    print(f"\nDone! Saved {len(unique_setlists)} unique performances.")
    print(f"Combined file: {output_path}")


if __name__ == "__main__":
    try:
        main()
    except requests.RequestException as error:
        raise SystemExit(
            f"Connection problem: {error}\n"
            "Your downloaded pages are saved. You can rerun the script."
        ) from None
    except KeyboardInterrupt:
        print("\nStopped. Your downloaded pages are saved.")
    finally:
        session.close()