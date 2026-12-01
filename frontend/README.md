# The Halftime Blueprint

An independent static dashboard with eight working song picks, a set builder, and a six-person editorial guest shortlist. **Behind the picks** collects the full searchable rankings, recorded mixes and their source notes, the historical guest appearance log, and the methodology and limitations.

The experimental baseline weights solo-show performance frequency **60% from ten documented 2026 shows and 40% from earlier documented shows**. The scores predate the vocal and instrumental review and carry no probability estimates. Verified Hot 100 peaks order the Charting songs tab. The default eight picks come from the frequency baseline. The guest shortlist reflects editorial judgment.

## My Halftime Set

- Browse **Start here**, **Charting songs**, **Recorded mixes**, or **All songs**. Search covers the full catalog.
- Add 1 to 30 songs or mixes directly, then reorder items, remove items, or clear the set. Reloading clears the draft.

Visitors can submit an ordered wish list with an optional nickname and up to three guest picks. Solo show is exclusive. **Submit to community** requests public sharing, and the owner must approve the list before it appears in the carousel or crowd favorites. Existing private submissions stay private. [Wish list setup](../supabase/README.md)

Owner moderation has a separate sign-in page and requires the configured Supabase Auth account. The [Supabase setup guide](../supabase/README.md) covers the migration and owner setup.

## Local development

Use Node.js with npm. Node 24 is recommended. The project declares no `engines` field. The installed Vite and ESLint engine ranges intersect at Node 20.19+ within 20.x, Node 22.13+ within 22.x, and Node 24 or later.

From `frontend/`, install dependencies and start Vite.

```bash
npm ci
npm run dev
```

Run these checks from `frontend/`.

```bash
node --test
npm run lint
npm run build
```

Vite writes the production build to `dist/`. The app uses Vite’s `BASE_URL` for `public/data/halftime-blueprint.json` and its public image URLs, including under a GitHub Pages repository subpath.

## Refresh dashboard data

Git ignores `data/` and `frontend/public/data/`, so a fresh clone needs a local dashboard snapshot or the 12 saved inputs to generate it. The [refresh input list](../README.md#refresh-dashboard-data) names all 12, including `song_candidates.csv`, `jay_z_setlists_all.json`, and the raw `billboard_hot_100.csv` used by the builder.

From the repository root with the project Python environment active, run `python scripts/export_display_data.py`. It reads the saved inputs and writes `frontend/public/data/halftime-blueprint.json` and the three copies under `data/processed/display/`. The live export imports censorship from `display_titles.py` and matching and mix helpers from `run_ranking_experiment.py` and `run_ranking_coverage_review.py`. Keep all three modules with the exporter.

### Rebuild upstream tables

Use the [upstream workflow](../README.md#rebuild-upstream-tables) to rebuild processed inputs from saved raw records. The solo setlist analysis feeds candidate building and the 60/40 ranking. Collaboration analysis and the solo-segment table feed the guest evidence. The segment initializer exits when `recent_segment_review.csv` exists, preserving it and its companion tables. `review_recent_shows.py` overwrites `recent_shows_review.md`, and the ranking experiment and coverage-review generators overwrite their own reports. Preserve hand edits before rerunning those generators.

The hero uses `public/images/sofi-night.png`, edited with ChatGPT. The original photographer is undocumented. The header and footer use `public/images/hov-hands.png`.

The frontend reads the local JSON and links to individual source records. Keep API keys out of this folder, `VITE_` variables, the built bundle, and browser traffic. Public deployment is on hold pending clarification from setlist.fm about publishing the local data snapshot. [setlist.fm API terms](https://www.setlist.fm/help/api-terms)
