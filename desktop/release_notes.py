"""Skriver avsnittet för en version ur CHANGELOG.md, som text till GitHub-releasen.

Användning: python desktop/release_notes.py v0.10.1 [CHANGELOG.md] > release-notes.md
"""
import re
import sys


def section(changelog: str, tag: str) -> str:
    version = tag.lstrip('v')
    with open(changelog, encoding='utf-8') as f:
        text = f.read()
    m = re.search(rf'^## \[{re.escape(version)}\].*?(?=^## \[|\Z)', text, flags=re.M | re.S)
    return m.group(0).strip() + '\n' if m else ''


if __name__ == '__main__':
    out = section(sys.argv[2] if len(sys.argv) > 2 else 'CHANGELOG.md', sys.argv[1])
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stdout.write(out or f'Maktspelet {sys.argv[1]}\n')
