# The Halftime Blueprint

An independent project exploring Jay-Z’s possible 2027 halftime songs, recorded mixes, and vocal guests.

## What is shown

- **Working song picks:** the first eight entries from the existing 60/40 weighted-frequency baseline. They are ranking points, not probabilities, validated predictions, or a running order. This baseline predates the recent vocal/instrumental mix review; those mappings are not inputs to its scores.
- **The mixes:** original slash-separated segment labels, distinct-show counts, and expandable notes. A slash-separated label is a candidate combination, not proof both songs’ vocals were performed. Standalone labels remain in the evidence drawer.
- **Guest shortlist:** six editorial choices for review—Beyoncé, Rihanna, Alicia Keys, Kanye West, Pharrell Williams, and Justin Timberlake. Shared songs and past credits are supporting evidence only; there are no guest probabilities or confirmed-appearance claims. The full appearance log and method details are under “Explore the evidence.”
- **Tribute possibilities:** recent records identify “Brooklyn’s Finest” in two distinct shows and “I Love the Dough” in one. The exporter matches the reviewed song titles as well as Biggie artist credits; “Brooklyn’s Finest” has no cover-artist credit in its source rows. These titles are tribute material, not live guest candidates.

One visible note summarizes the uncertainty: “Independent predictions based on past performances. Songs and guests are unconfirmed.”

## Setup and commands

Requirements: Python, Node.js, and npm. The Python dependencies are listed in `requirements.txt`.

From the repository root, create a Python environment and install the project requirements:

	python -m venv .venv
	.\.venv\Scripts\Activate.ps1
	python -m pip install -r requirements.txt

Install and run the dashboard from `frontend/`:

	npm install
	npm run dev

From `frontend/`, `npm run build` creates the production site and `npm run lint` runs ESLint. Vite uses relative asset paths for GitHub Pages repository subpaths.

After updating processed/reviewed source data, refresh the sanitized static export from the repository root with `python scripts/export_display_data.py`. It reads the song ranking, reviewed segments, recent guest credits, collaboration collections, and guest-song evidence; writes `frontend/public/data/halftime-blueprint.json` and local display copies; and leaves source records and manual review work unchanged. Tribute counts use distinct source show IDs and the reviewed segment title and source credit fields. The browser does not call the setlist.fm API.

## Sources and limitations

Setlists, song credits, and guest entries are community-maintained records from [setlist.fm](https://www.setlist.fm/); source links accompany displayed evidence. The available joint-history collections cover Jay-Z with Beyoncé, Kanye West, Justin Timberlake, and Linkin Park. Coverage is incomplete; a song in a setlist does not prove that a collaborator attended a later show. Recent guest credits are historical records only.

The Billboard Hot 100 archive collected by the project’s chart script comes from [UT Data’s rwd-billboard-data](https://github.com/utdata/rwd-billboard-data). Chart history is supporting context and is not included in the song score.

The hero uses the project-provided [SoFi night image](frontend/public/images/sofi-night.png), edited with ChatGPT. The original image source/photographer is not documented; no source is claimed. The image edit credit is shown in the footer.

Keep the private `.env` file and API credentials out of frontend code, `VITE_` variables, browser requests, and public exports. Review the [setlist.fm API terms](https://www.setlist.fm/help/api-terms) before any public release: attribution is required and the terms also constrain delivery and retention of API data. This static, sanitized snapshot has not been approved for public distribution; do not deploy it until that use is confirmed as permitted.