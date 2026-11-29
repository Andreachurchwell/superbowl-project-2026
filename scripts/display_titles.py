import re

# Covers the spellings found in title, note, and artist-credit fields.
N_WORD = re.compile(r"\bnigg(?:a|as|az|er|ers)\b", re.IGNORECASE)


def display_title(value):
    """Censor the N-word in display text without changing source records."""
    return N_WORD.sub("N****", str(value))


if __name__ == "__main__":
    print("Title formatter is ready.")