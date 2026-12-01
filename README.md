# The Halftime Blueprint

*Predicting HOV’s halftime soundtrack.*

I’m combining music, data, and web development to explore what Jay-Z’s 2027 Super Bowl halftime show might sound like. I wanted to see which songs he keeps coming back to, how he mixes them live, and who might share the stage.

![SoFi Stadium lit up at night](frontend/public/images/sofi-night.png)

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite-5A45C9?logo=vite&logoColor=white)

## What’s on the board

- **Our current picks** shows eight songs from the experimental ranking of Jay-Z’s recent and historical solo performances.
- **My Halftime Set** lets you build and reorder a set using Start here, Charting songs, Recorded mixes, or All songs. Search covers the whole catalog. Add 1 to 30 songs or mixes and submit them with an optional nickname and guest picks. Submitting requests public sharing after owner approval. Wish lists already saved as private stay private. Reloading clears the draft.
- **Community wish lists** showcases approved public submissions. Crowd favorites count songs, mixes, and guest choices separately.
- **Possible halftime guests** is my six-person editorial shortlist, with possible songs or mixes and expandable source evidence.
- **Biggie tribute possibilities** include “Brooklyn’s Finest” (two documented shows) and “I Love the Dough” (one).
- **Behind the picks** collects the full searchable song rankings, original recorded mix labels and notes, the historical guest appearance log, and the methodology and limitations.

## How the predictions work

The experimental song model weights performance frequency **60% from ten documented 2026 solo shows and 40% from earlier documented solo shows**. Scores are ranking points and carry no probability estimates. The current scores predate the review of vocal and instrumental roles in recorded mixes. Hot 100 peaks order the Charting songs tab. Guest choices reflect editorial judgment, and all halftime picks are unconfirmed.

## Project status

The dashboard runs locally. I’ve emailed setlist.fm for clarification on publishing the data snapshot, and public deployment is on hold while I wait for their response.

The timing-free submission flow has been verified with a private test. Community browsing, audience totals, and owner moderation require the community migration and owner setup. [Supabase setup guide](supabase/README.md)

## Run it locally

| Technology | Role |
| --- | --- |
| Python and pandas | Process setlists, calculate rankings, and export dashboard data |
| React | Render the dashboard and its evidence views |
| Vite | Serve the frontend locally and build the static site |

**A fresh clone has no dashboard data.** Git excludes `data/`, which holds downloaded and processed records, and `frontend/public/data/`, which holds the generated JSON. The frontend needs `frontend/public/data/halftime-blueprint.json` to display the dashboard. With the project’s processed and reviewed inputs available locally, generate that file using the refresh step below before opening the dashboard.

Install Python and Node.js with npm. Node 24 is recommended. The installed Vite and ESLint versions both accept Node 20.19+ within 20.x, Node 22.13+ within 22.x, or Node 24 and later. From the repository root in Git Bash, set up the Python environment for the data scripts.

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

From `frontend/`, run `node --test`, `npm run lint`, and `npm run build` for the builder and wish list tests, lint, and production build. See the [frontend README](frontend/README.md) for frontend details.

### Refresh dashboard data

The exporter reads 12 existing local files. Keep the saved inputs in these locations.

| Folder | Required files |
| --- | --- |
| `data/processed/` | `song_rankings_v1.csv`, `performances.csv`, `songs_with_segment_evidence.csv`, `song_candidates.csv` |
| `data/processed/` | `recent_segment_counts.csv`, `recent_segment_review.csv`, `recent_documented_guests.csv` |
| `data/processed/` | `collaboration_song_performances.csv`, `collaboration_collection_totals.csv`, `guest_song_evidence.json` |
| `data/raw/` | `jay_z_setlists_all.json`, `billboard_hot_100.csv` |

With those inputs in place and the Python environment active, run this from the repository root.

```bash
python scripts/export_display_data.py
```

The command writes `frontend/public/data/halftime-blueprint.json` and three legacy JSON copies under `data/processed/display/`. It uses `display_titles.py` for censorship and imports chart and title matching and mix parsing from `run_ranking_experiment.py` and `run_ranking_coverage_review.py`. Keep those modules with the exporter. Their helpers support the live export, while running their experiment commands generates separate research reports. Keep your `.env` file and API keys private and out of Git, the frontend, and public exports.

### Rebuild upstream tables

Use this workflow when the processed inputs need to be rebuilt from saved raw data. Run each script from the repository root with the project Python environment active.

| Script | Reads and writes |
| --- | --- |
| `python scripts/analyze_setlists.py` | Reads `data/raw/jay_z_setlists_all.json` and writes `performances.csv` and `song_performances.csv`. |
| `python scripts/build_candidates.py` | Reads `song_performances.csv` and writes `songs_with_segment_evidence.csv` and `song_candidates.csv`. |
| `python scripts/rank_songs.py` | Reads `performances.csv` and `songs_with_segment_evidence.csv` and writes the live `song_rankings_v1.csv`. |
| `python scripts/analyze_collaborations.py` | Reads `all_setlists.json` from each of the four saved folders under `data/raw/collaborations/` (`jay_z_beyonce`, `jay_z_kanye`, `jay_z_timberlake`, and `jay_z_linkin_park`). Writes the two collaboration inputs. |
| `python scripts/build_guest_evidence.py` | Reads the two collaboration inputs and `songs_with_segment_evidence.csv` and writes `guest_song_evidence.json`. |
| `python scripts/build_segment_evidence.py` | Initializes `recent_segment_review.csv`, `recent_segment_counts.csv`, and `recent_documented_guests.csv` from the saved solo setlists. It exits before writing any of the three files when `recent_segment_review.csv` already exists. |

All table outputs in this workflow go under `data/processed/`. Preserve an existing manual review and its companion counts and credits for a refresh. The initializer’s guard protects the review CSV, so use a disposable copy to regenerate an initial review for comparison. `python scripts/review_recent_shows.py` overwrites `data/processed/recent_shows_review.md`. The experiment and coverage-review scripts also overwrite their generated review reports under `data/processed/experiments/`. Save any hand edits to generated reports before rerunning their generators.

## Roadmap

### Research plans

- Improve predictions using reviewed performance segments.
- Refine the evidence behind each guest pick.
- Evaluate the picks against the actual show afterward.

## Sources and credits

- **Setlists and guest credits** come from community-maintained records, with links to individual sources in the dashboard. [setlist.fm](https://www.setlist.fm/) · [Terms of use](https://www.setlist.fm/help/terms)
- **Billboard Hot 100 history** supports the builder’s Charting songs tab. [UT Data’s Billboard archive](https://github.com/utdata/rwd-billboard-data)
- **Banner image** was edited with ChatGPT. The original photographer is undocumented.
