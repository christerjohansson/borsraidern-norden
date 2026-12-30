"""Skriver avsnittet för en version ur CHANGELOG.md, som text till GitHub-releasen.

Användning: python desktop/release_notes.py v0.10.1 [CHANGELOG.md] [--out release-notes.md]
Med --out skrivs filen direkt i UTF-8, oberoende av skalets teckenkodning.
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
    args = sys.argv[1:]
    target = None
    if '--out' in args:
        i = args.index('--out')
        target = args[i + 1]
        del args[i:i + 2]
    text = section(args[1] if len(args) > 1 else 'CHANGELOG.md', args[0]) or f'Maktspelet {args[0]}\n'
    if target:
        with open(target, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
    else:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stdout.write(text)
