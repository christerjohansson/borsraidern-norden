"""Skriver ländernas konturer som SVG-banor i samma utsnitt som Nordenkartan (viewBox 0 0 1600 1200).

Användning (från projektroten): python scripts/karta/landsformer.py
"""
import json
import os

from shapely.ops import unary_union

from rita_norden import H_PX, ROOT, W_PX, XMAX, XMIN, YMAX, YMIN, load, polys

# Åland hör till Finland och Färöarna till Danmark.
LAND = {'SWE': 'SE', 'NOR': 'NO', 'DNK': 'DK', 'FRO': 'DK', 'FIN': 'FI', 'ALD': 'FI', 'ISL': 'IS'}
MIN_AREA = 60_000_000  # m²; mindre öar syns inte i kartans storlek


def bana(g):
    out = []
    for p in polys(g):
        if p.area < MIN_AREA:
            continue
        pts = [(round((x - XMIN) / (XMAX - XMIN) * W_PX), round((YMAX - y) / (YMAX - YMIN) * H_PX)) for x, y in p.exterior.coords]
        rena = [q for i, q in enumerate(pts) if i == 0 or q != pts[i - 1]]
        if len(rena) > 3:
            out.append('M' + 'L'.join(f'{x} {y}' for x, y in rena[:-1]) + 'Z')
    return ''.join(out)


def main():
    form = {}
    for p, g in load('ne_10m_admin_0_countries'):
        land = LAND.get(p.get('ADM0_A3'))
        if land:
            form.setdefault(land, []).append(g)
    ut = {k: bana(unary_union(v).simplify(2500)) for k, v in sorted(form.items())}
    with open(os.path.join(ROOT, 'src', 'media', 'norden-lander.json'), 'w', encoding='utf-8') as f:
        json.dump(ut, f, indent=1)
        f.write('\n')
    print({k: len(v) for k, v in ut.items()})


if __name__ == '__main__':
    main()
