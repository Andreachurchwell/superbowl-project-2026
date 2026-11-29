# The Halftime Blueprint

An independent static dashboard with eight working song picks, recorded combinations, and a six-person editorial vocal-guest shortlist. The full song ranking, standalone segment records, 2026 appearance log, and method details are available in collapsed evidence disclosures.

The 60/40 song score is a raw-frequency experimental baseline built before recent vocal/instrumental mix review; those reviewed mappings have not been incorporated. It is not a validated prediction, probability, or running order. The guest shortlist is editorial and assigns no probabilities.

## Local development

From this directory:

- `npm run dev` starts Vite.
- `npm run build` creates the production site in `dist/`.
- `npm run lint` runs the configured ESLint check.

The app loads `public/data/halftime-blueprint.json` using Vite's `BASE_URL`, so assets and the data file resolve under a GitHub Pages repository subpath.

## Refresh dashboard data

From the repository root, run `python scripts/export_display_data.py` using the project Python environment. The command reads the reviewed ranking and segment CSVs, the recent guest log, the collaboration CSVs, and `guest_song_evidence.json`; applies the shared censorship formatter; removes internal matching keys; and writes `public/data/halftime-blueprint.json`. It preserves source files and manual review work. Tribute possibilities are identified by reviewed song title as well as Biggie artist credit and counted by distinct show IDs. This includes “Brooklyn’s Finest” (two shows) even though its source rows have no cover-artist credit, and “I Love the Dough” (one show).

The hero uses `public/images/sofi-night.png`, edited with ChatGPT. The original source/photographer is not documented; no source is claimed. The footer carries the edit credit.

The frontend is static and makes no setlist.fm API requests. Never put the API key in this folder, a `VITE_` variable, the built bundle, or browser traffic. Visible source links point to individual setlist.fm records. Review the [setlist.fm API terms](https://www.setlist.fm/help/api-terms) before any public release: they require attribution and constrain data delivery and retention. This snapshot is for development until that use is confirmed as permitted.
