import json
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INPUT = ROOT / "data" / "raw" / "jay_z_setlists_all.json"
OUTPUT = ROOT / "data" / "processed" / "recent_shows_review.md"


def main():
    shows = json.loads(INPUT.read_text(encoding="utf-8"))
    recent = []

    for show in shows:
        try:
            date = datetime.strptime(show["eventDate"], "%d-%m-%Y")
        except (KeyError, ValueError):
            continue

        if date.year == 2026:
            recent.append((date, show))

    recent.sort(key=lambda item: item[0], reverse=True)

    lines = [
        "# Jay-Z: documented 2026 performances",
        "",
        "Recorded order and original song labels are preserved.",
        "A listed guest or note describes that performance only.",
        "",
    ]

    for date, show in recent:
        venue = show.get("venue", {}).get("name", "Unknown venue")
        lines.extend([
            f"## {date:%Y-%m-%d} — {venue}",
            "",
            f"Source: {show.get('url', '')}",
            "",
        ])

        if show.get("info"):
            lines.extend([f"Show note: {show['info']}", ""])

        number = 0

        for section in show.get("sets", {}).get("set", []):
            if section.get("encore"):
                lines.extend(["### Encore", ""])
            elif section.get("name"):
                lines.extend([f"### {section['name']}", ""])

            for song in section.get("song", []):
                name = (song.get("name") or "").strip()
                if not name:
                    continue

                number += 1
                details = []

                if song.get("tape"):
                    details.append("tape playback")

                guest = song.get("with", {}).get("name")
                if guest:
                    details.append(f"with {guest}")

                cover = song.get("cover", {}).get("name")
                if cover:
                    details.append(f"credited to {cover}")

                if song.get("info"):
                    details.append(song["info"])

                suffix = f" — {'; '.join(details)}" if details else ""
                lines.append(f"{number}. {name}{suffix}")

        if number == 0:
            lines.append("No song entries recorded.")

        lines.append("")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(lines), encoding="utf-8")

    print(f"Saved {len(recent)} shows to:")
    print(OUTPUT)
    print("\nOpen the file in VS Code.")
    print("Press Ctrl+Shift+V to preview it.")


if __name__ == "__main__":
    main()