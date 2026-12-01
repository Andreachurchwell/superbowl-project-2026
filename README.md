# The Halftime Blueprint

*Predicting HOV’s halftime soundtrack.*

I’m combining music, data, and web development to explore what Jay-Z’s 2027 Super Bowl halftime show might sound like. I wanted to see which songs he keeps coming back to, how he mixes them live, and who might share the stage.

![SoFi Stadium lit up at night](frontend/public/images/sofi-night.png)

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite-5A45C9?logo=vite&logoColor=white)

## What’s on the board

- **Song rankings** surface eight working picks from Jay-Z’s recent and historical solo performances.
- **Recorded mixes** preserve the original segment labels and show counts alongside performance notes and source links.
- **Guest watch** is my six-person editorial shortlist, with shared songs and past performance credits for context.
- **Biggie tribute possibilities** include “Brooklyn’s Finest” (two documented shows) and “I Love the Dough” (one).

## How the predictions work

The experimental song model weights performance frequency **60% from ten documented 2026 solo shows and 40% from earlier documented solo shows**. Scores are ranking points and carry no probability estimates. The current scores predate the review of vocal and instrumental roles in recorded mixes. Guest choices reflect editorial judgment, and all halftime picks are unconfirmed.

## Project status

The dashboard runs locally. I’ve emailed setlist.fm for clarification on publishing the data snapshot, and public deployment is on hold while I wait for their response.

## Run it locally

| Technology | Role |
| --- | --- |
| Python and pandas | Process setlists, calculate rankings, and export dashboard data |
| React | Render the dashboard and its evidence views |
| Vite | Serve the frontend locally and build the static site |

**A fresh clone has no dashboard data.** Git excludes `data/`, which holds downloaded and processed records, and `frontend/public/data/`, which holds the generated JSON. The frontend needs `frontend/public/data/halftime-blueprint.json` to display the dashboard. With the project’s processed and reviewed inputs available locally, generate that file using the refresh step below before opening the dashboard.

Install Python and Node.js with npm. From the repository root in Git Bash, set up the Python environment for the data scripts.

```bash
python -m venv .venv
source .venv/Scripts/activate
python -m pip install -r requirements.txt
```

From the repository root, install the frontend packages and start Vite. Open the local address Vite prints.

```bash
cd frontend
npm ci
npm run dev
```

See the [frontend README](frontend/README.md) for lint, build, and frontend configuration details.

### Refresh dashboard data

The exporter works from existing files in `data/processed/`. It needs the ranking (`song_rankings_v1.csv`), performance tables (`performances.csv` and `songs_with_segment_evidence.csv`), recent segment counts and manual review (`recent_segment_counts.csv` and `recent_segment_review.csv`), the guest log (`recent_documented_guests.csv`), the collaboration tables (`collaboration_song_performances.csv` and `collaboration_collection_totals.csv`), and `guest_song_evidence.json`.

The set builder also uses `data/processed/song_candidates.csv` and the saved solo setlists and Hot 100 archive in `data/raw/jay_z_setlists_all.json` and `data/raw/billboard_hot_100.csv`.

With those inputs in place and the Python environment active, run this from the repository root.

```bash
python scripts/export_display_data.py
```

The command writes the sanitized dashboard JSON from those local inputs. Data collection, processing, and manual review happen upstream. Keep your `.env` file and API keys private and out of Git, the frontend, and public exports.

## Roadmap

- Improve predictions using reviewed performance segments.
- Refine the evidence behind each guest pick.
- Evaluate the picks against the actual show afterward.

## Sources and credits

- **Setlists and guest credits** come from community-maintained records, with links to individual sources in the dashboard. [setlist.fm](https://www.setlist.fm/) · [Terms of use](https://www.setlist.fm/help/terms)
- **Billboard Hot 100 history** is used for context outside the song score. [UT Data’s Billboard archive](https://github.com/utdata/rwd-billboard-data)
- **Banner image** was edited with ChatGPT. The original photographer is undocumented.
