import json
import re
import unicodedata
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import pandas as pd

from display_titles import display_title
from run_ranking_coverage_review import reviewed_chart, split_segment
from run_ranking_experiment import Candidate, chart_index, read_csv, read_json, title_key, value_for_export

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "processed"
OUTPUT = DATA / "display"
FRONTEND_OUTPUT = ROOT / "frontend" / "public" / "data"

LEGACY_FILES = [
    "song_rankings_v1.csv",
    "recent_segment_counts.csv",
    "recent_documented_guests.csv",
]
COMPOSITE_CREDIT = re.compile(
    r"(?:&|\+|,|\bfeat(?:uring)?\b|\band\b)", re.IGNORECASE
)
BIGGIE_CREDIT = re.compile(r"(?:notorious\s*b\.?\s*i\.?\s*g\.?|biggie)", re.I)
TRIBUTE_TITLES = {
    "brooklyn's finest": "Brooklyn’s Finest",
    "i love the dough": "I Love the Dough",
}


def read_records(filename):
    path = DATA / filename
    if not path.exists():
        raise SystemExit(f"Required display source is missing: {path.name}")
    return pd.read_csv(path, dtype=str, keep_default_na=False).to_dict("records")


def text(value):
    return display_title(value or "")


def safe_url(value):
    value = str(value or "").strip()
    if value.startswith("https://www.setlist.fm/"):
        return value
    return ""


def guest_key(value):
    normalized = unicodedata.normalize("NFKD", value)
    normalized = "".join(char for char in normalized if not unicodedata.combining(char))
    normalized = normalized.replace("‐", "-").replace("‑", "-").casefold()
    return " ".join(normalized.split()).strip(" .")


def canonical_guest(value):
    if guest_key(value) == "beyonce":
        return "Beyoncé"
    return text(value)


def as_int(value):
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return 0


def as_float(value):
    try:
        return round(float(value), 2)
    except (TypeError, ValueError):
        return 0.0


def source_record(row):
    return {
        "date": text(row.get("date")),
        "venue": text(row.get("venue")),
        "segment": text(row.get("segment")),
        "documentedGuest": text(row.get("documented_guest")),
        "creditedArtist": text(row.get("credited_artist")),
        "performanceNote": text(row.get("performance_note")),
        "showNote": text(row.get("show_note")),
        "reviewedVocals": text(row.get("reviewed_vocals")),
        "reviewedInstrumentals": text(row.get("reviewed_instrumentals")),
        "sourceUrl": safe_url(row.get("source_url")),
    }


def normalize_song(value):
    normalized = unicodedata.normalize("NFKC", str(value or ""))
    normalized = normalized.replace("’", "'").replace("‘", "'")
    return " ".join(normalized.split()).casefold()


def song_label_matches(label, title):
    title_key = normalize_song(title)
    label_key = normalize_song(label)
    if label_key == title_key:
        return True
    return title_key in [
        normalize_song(part) for part in str(label or "").split(" / ")
    ]


def dated_examples(rows, newest_first=False):
    unique = {}
    for row in rows:
        show_id = row.get("show_id", "")
        if show_id:
            unique.setdefault(show_id, row)
    ordered = sorted(
        unique.values(),
        key=lambda row: row.get("date", ""),
        reverse=newest_first,
    )
    if len(ordered) > 2:
        ordered = ordered[:2] if newest_first else [ordered[0], ordered[-1]]
    return [
        {
            "date": text(row.get("date")),
            "sourceUrl": safe_url(row.get("source_url")),
        }
        for row in ordered
    ]


def build_possible_guests():
    evidence_path = DATA / "guest_song_evidence.json"
    if not evidence_path.exists():
        raise SystemExit("Required display source is missing: guest_song_evidence.json")

    evidence = json.loads(evidence_path.read_text(encoding="utf-8"))
    joint_rows = read_records("collaboration_song_performances.csv")
    totals = read_records("collaboration_collection_totals.csv")
    solo_rows = read_records("songs_with_segment_evidence.csv")
    recent_guest_rows = read_records("recent_documented_guests.csv")

    act_by_candidate = {
        "beyonce": "Jay-Z & Beyonce",
        "kanye west": "Jay-Z & Kanye West",
        "justin timberlake": "Jay-Z & Justin Timberlake",
        "linkin park": "Jay-Z & Linkin Park",
    }
    totals_by_act = {row["act"]: row for row in totals}
    joint_by_act = defaultdict(list)
    for row in joint_rows:
        joint_by_act[row.get("act", "")].append(row)

    candidates = {}
    for item in evidence.get("candidates", []):
        raw_name = item.get("guest_candidate", "")
        key = guest_key(raw_name)
        act = act_by_candidate.get(key)
        if not act:
            continue

        collection_total = totals_by_act.get(act, {})
        act_rows = joint_by_act.get(act, [])
        dates = [row.get("date", "") for row in act_rows if row.get("date")]
        songs = []
        for song_item in evidence.get("candidates", []):
            if guest_key(song_item.get("guest_candidate", "")) != key:
                continue

            title = song_item.get("song_or_mashup", "")
            joint_matches = [
                row for row in act_rows
                if song_label_matches(row.get("song", ""), title)
            ]
            solo_matches = [
                row for row in solo_rows
                if row.get("date", "").startswith("2026")
                and (
                    normalize_song(row.get("song")) == normalize_song(title)
                    or normalize_song(row.get("original_segment")) == normalize_song(title)
                )
            ]
            songs.append({
                "song": text(title),
                "jointShowCount": as_int(song_item.get("joint_shows_with_song")),
                "jointShowData": as_int(song_item.get("joint_shows_with_song_data")),
                "recentSoloShowCount": as_int(song_item.get("solo_shows_2026_with_song")),
                "jointExamples": dated_examples(joint_matches),
                "recentSoloExamples": dated_examples(solo_matches, newest_first=True),
            })

        recent_guest_matches = [
            row for row in recent_guest_rows
            if guest_key(row.get("documented_guest", "")) == key
        ]
        # Preserve evidence-file order. This is a review queue, not a ranking.
        if key not in candidates:
            candidate_gaps = [
                "These are crowd-maintained historical records, not rehearsal evidence or confirmation of a halftime appearance.",
                "Joint-act collections include songs listed for that act; they do not prove both artists performed every listed song.",
                "Only the selected shared-song review set is shown; the collected collaboration histories are incomplete.",
                "A song appearing in a Jay-Z solo show does not establish that the collaborator attended.",
            ]
            if not recent_guest_matches:
                candidate_gaps.append(
                    f"No explicit {text(raw_name)} guest credit appears in the collected 2026 recent guest records."
                )
            candidates[key] = {
                "name": canonical_guest(raw_name),
                "candidateType": "joint-history",
                "compositeCredit": False,
                "sourceCredits": [],
                "collection": (
                    "Jay-Z & Beyoncé" if act == "Jay-Z & Beyonce" else text(act)
                ),
                "collectionTotalShows": as_int(collection_total.get("total_shows")),
                "collectionShowsWithSongs": as_int(collection_total.get("shows_with_songs")),
                "collectionDateStart": text(min(dates)) if dates else "",
                "collectionDateEnd": text(max(dates)) if dates else "",
                "sharedSongs": songs,
                "recentGuestCredits": [source_record(row) for row in recent_guest_matches],
                "importantGaps": candidate_gaps,
            }

    recent_only = {}
    for row in recent_guest_rows:
        raw_name = row.get("documented_guest", "")
        key = guest_key(raw_name)
        if not key or key in candidates:
            continue
        if BIGGIE_CREDIT.search(raw_name) or BIGGIE_CREDIT.search(row.get("segment", "")):
            continue
        candidate = recent_only.setdefault(key, {
            "name": canonical_guest(raw_name),
            "candidateType": "recent-credit",
            "compositeCredit": bool(COMPOSITE_CREDIT.search(text(raw_name))),
            "sourceCredits": set(),
            "recentGuestCredits": [],
        })
        candidate["sourceCredits"].add(text(raw_name))
        candidate["recentGuestCredits"].append(source_record(row))

    for key, candidate in recent_only.items():
        gaps = [
            "No dedicated joint-act collection or curated shared-song review set is available for this exact credit in the current four-pair evidence set.",
            "A 2026 guest credit documents a past performance only; it is not evidence of a 2027 appearance or rehearsal.",
            "Recent song segments are not incorporated into a validated guest model, and no guest probabilities are available.",
        ]
        if candidate["compositeCredit"]:
            gaps.append(
                "This is a composite source credit; the records do not assign attendance to each named person individually."
            )
        candidates[key] = {
            **candidate,
            "sourceCredits": sorted(candidate["sourceCredits"]),
            "collection": "",
            "collectionTotalShows": 0,
            "collectionShowsWithSongs": 0,
            "collectionDateStart": "",
            "collectionDateEnd": "",
            "sharedSongs": [],
            "importantGaps": gaps,
        }

    return list(candidates.values())


def build_builder_collection(reviewed_segments):
    raw = ROOT / "data" / "raw"
    candidates = read_records("song_candidates.csv")
    reviews = {(row["show_id"], int(row["position"])): row for row in reviewed_segments}
    labels = defaultdict(list)
    for row in candidates:
        labels[title_key(row["song"])].append(row["song"])

    aliases, records = defaultdict(set), []
    for show in read_json(raw / "jay_z_setlists_all.json"):
        try:
            date = datetime.strptime(show.get("eventDate", ""), "%d-%m-%Y").date().isoformat()
        except (ValueError, TypeError):
            continue
        entries = (entry for section in show.get("sets", {}).get("set", [])
                   for entry in section.get("song", []) if (entry.get("name") or "").strip())
        for position, entry in enumerate(entries, 1):
            review = reviews.get((show["id"], position), {})
            label = entry["name"].strip()
            if review.get("segment") != label:
                review = {}
            if entry.get("tape") or review.get("tape_playback", "").casefold() == "true":
                continue
            parts = split_segment(label)
            if not parts:
                continue
            row = {
                "segment": label, "date": date, "venue": show.get("venue", {}).get("name", ""),
                "performance_note": entry.get("info", ""), "show_note": show.get("info", ""),
                "credited_artist": entry.get("cover", {}).get("name", ""),
                "documented_guest": entry.get("with", {}).get("name", ""), "source_url": show.get("url", ""),
                **review,
            }
            hint = re.fullmatch(r"(.+?)\s+\(censored version\)", row["performance_note"], re.I)
            if hint and len(parts) == 1 and title_key(label) in labels:
                aliases[title_key(hint[1])].add(title_key(label))
            records.append((parts, source_record(row)))

    owners = {alias: next(iter(keys)) for alias, keys in aliases.items()
              if len(keys) == 1 and alias not in keys}
    for alias, key in owners.items():
        labels[key].extend(labels.pop(alias, []))
    alternates, songs, mixes = defaultdict(set), defaultdict(list), defaultdict(list)
    covers = defaultdict(set)
    for alias, key in owners.items():
        alternates[key].add(alias)
    for parts, record in records:
        if len(parts) > 1:
            mixes[record["segment"]].append(record)
        for part in parts:
            key = title_key(part)
            key = owners.get(key, key)
            if key in labels:
                songs[key].append((len(parts) == 1, record))
                if len(parts) == 1 and record["creditedArtist"]:
                    covers[key].add(record["creditedArtist"])

    chart_records, _ = chart_index(read_csv(raw / "billboard_hot_100.csv"), labels.keys() | owners.keys())
    builder = []
    for key, variants in labels.items():
        title = text(variants[0])
        _, _, chart, _ = reviewed_chart(key, Candidate(title, covers[key]), alternates[key], chart_records)
        examples = {}
        for _, record in sorted(songs[key], key=lambda pair: (pair[0], pair[1]["date"]), reverse=True):
            examples.setdefault((record["date"], record["sourceUrl"]), record)
            if len(examples) == 5:
                break
        builder.append({
            "title": title, "kind": "song", "records": list(examples.values()),
            "alternateTitles": sorted({text(label) for label in variants[1:]} - {title}),
            "chartPeak": min(chart.positions.values()) if chart else None,
            "chartTitle": value_for_export(chart.title) if chart else "",
            "chartCredit": text(chart.credit) if chart else "",
        })
    builder.extend({"title": title, "kind": "mix", "records": sorted(
        records, key=lambda row: row["date"], reverse=True,
    )} for title, records in mixes.items())
    return builder


def build_public_data():
    rankings = read_records("song_rankings_v1.csv")
    segment_counts = read_records("recent_segment_counts.csv")
    reviewed_segments = read_records("recent_segment_review.csv")
    guest_rows = read_records("recent_documented_guests.csv")
    performances = read_records("performances.csv")

    years = [
        (row.get("date", "")[:4], as_int(row.get("unique_songs")))
        for row in performances
        if row.get("date") and as_int(row.get("unique_songs")) > 0
    ]
    recent_show_total = sum(year == "2026" for year, _ in years)
    historical_show_total = sum(year < "2026" for year, _ in years)

    segment_evidence = defaultdict(list)
    for row in reviewed_segments:
        segment_evidence[row.get("segment_key", "")].append(row)

    segments = []
    for row in segment_counts:
        evidence = segment_evidence.get(row.get("segment_key", ""), [])
        segments.append({
            "segment": text(row.get("segment")),
            "showsPlayed": as_int(row.get("shows_played")),
            "lastPerformed": text(row.get("last_performed")),
            "records": [source_record(item) for item in evidence],
        })

    guests_by_key = {}
    for row in guest_rows:
        source_name = text(row.get("documented_guest"))
        if not source_name:
            continue
        key = guest_key(row.get("documented_guest", ""))
        guest = guests_by_key.setdefault(key, {
            "name": canonical_guest(row.get("documented_guest", "")),
            "sourceCredits": set(),
            "showIds": set(),
            "records": [],
            "compositeCredit": bool(COMPOSITE_CREDIT.search(source_name)),
        })
        guest["sourceCredits"].add(source_name)
        guest["showIds"].add(row.get("show_id", ""))
        guest["records"].append(source_record(row))
        guest["compositeCredit"] = guest["compositeCredit"] or bool(
            COMPOSITE_CREDIT.search(source_name)
        )

    guests = [
        {
            "name": item["name"],
            "showCount": len(item["showIds"] - {""}),
            "compositeCredit": item["compositeCredit"],
            "sourceCredits": sorted(item["sourceCredits"]),
            "records": item["records"],
        }
        for item in guests_by_key.values()
    ]

    tribute_evidence = defaultdict(dict)
    for row in reviewed_segments:
        parts = [normalize_song(part) for part in str(row.get("segment", "")).split(" / ")]
        for title_key, display_name in TRIBUTE_TITLES.items():
            title_match = title_key in parts or title_key == normalize_song(row.get("segment", ""))
            credit_match = title_key == "i love the dough" and bool(
                BIGGIE_CREDIT.search(row.get("credited_artist", ""))
            )
            if title_match or credit_match:
                show_id = row.get("show_id", "")
                if show_id:
                    tribute_evidence[title_key].setdefault(show_id, row)

    tributes = []
    for title_key, display_name in TRIBUTE_TITLES.items():
        shows = tribute_evidence.get(title_key, {})
        tributes.append({
            "segment": text(display_name),
            "documentedShows": len(shows),
            "records": [source_record(row) for row in sorted(shows.values(), key=lambda item: item.get("date", ""))],
            "classification": "tribute possibility · not a live guest candidate",
        })

    songs = [
        {
            "rank": as_int(row.get("rank")),
            "song": text(row.get("song")),
            "recentShows": as_int(row.get("recent_shows")),
            "historicalShows": as_int(row.get("historical_shows")),
            "rankingPoints": as_float(row.get("ranking_score")),
        }
        for row in rankings
    ]

    return {
        "meta": {
            "title": "The Halftime Blueprint",
            "subtitle": "Predicting HOV’s songs, mixes, and special guests.",
            "independentProject": True,
            "recentShowCount": recent_show_total,
            "historicalShowCount": historical_show_total,
            "rankingMethod": (
                "Experimental weighted frequency baseline: 60% of the frequency "
                "across documented 2026 shows and 40% across earlier documented "
                "solo shows. Ranking points are not percentages or probabilities."
            ),
            "attribution": "Setlist data supplied by setlist.fm; individual records link to their source.",
        },
        "songs": songs,
        "segments": segments,
        "possibleGuests": build_possible_guests(),
        "recentGuestCredits": guests,
        "tributeMaterial": tributes,
        "builder": build_builder_collection(reviewed_segments),
    }


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    FRONTEND_OUTPUT.mkdir(parents=True, exist_ok=True)

    # Keep the existing local display exports available to analysis workflows.
    for filename in LEGACY_FILES:
        source = DATA / filename
        if not source.exists():
            print(f"Skipped missing local display file: {filename}")
            continue

        table = pd.read_csv(source, dtype=str, keep_default_na=False)
        for column in table.columns:
            table[column] = table[column].map(text)
        table = table.drop(columns=["song_key", "segment_key"], errors="ignore")
        destination = OUTPUT / filename.replace(".csv", ".json")
        destination.write_text(
            json.dumps(table.to_dict("records"), indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

    public_path = FRONTEND_OUTPUT / "halftime-blueprint.json"
    public_path.write_text(
        json.dumps(build_public_data(), indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )
    print(f"Saved sanitized frontend data: {public_path.relative_to(ROOT)}")
    print("Original analysis, review, and raw files were not changed.")


if __name__ == "__main__":
    main()
