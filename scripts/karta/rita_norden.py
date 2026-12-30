"""Ritar Maktspelets Nordenkarta ur Natural Earth (10m, fri att använda) och skriver huvudstädernas läge.

Användning (från projektroten):
    pip install shapely pyproj matplotlib pillow
    python scripts/karta/rita_norden.py

Skriptet hämtar Natural Earths GeoJSON till .cache/natural-earth/ (första gången), ritar kartan
i 1600 × 1200 och skriver src/media/norden.webp och src/media/norden-huvudstader.json.
"""
import io
import json
import os
import sys
import urllib.request

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import PathPatch
from matplotlib.path import Path
from pyproj import Transformer
from shapely.geometry import shape, box, mapping
from shapely.ops import transform, unary_union  # noqa: E402

W_PX, H_PX = 1600, 1200
PROJ = Transformer.from_crs('EPSG:4326', '+proj=laea +lat_0=63 +lon_0=6 +datum=WGS84 +units=m', always_xy=True)
# Utsnitt i projicerade meter (Island till Finlands östgräns, Danmark till Nordkap)
CX, CY = PROJ.transform(6.5, 63.2)
HALF_W = 1_650_000
HALF_H = HALF_W * H_PX / W_PX
XMIN, XMAX, YMIN, YMAX = CX - HALF_W, CX + HALF_W, CY - HALF_H, CY + HALF_H
CLIP_LL = box(-75, 40, 70, 84)
VIEW = box(XMIN, YMIN, XMAX, YMAX).buffer(200_000)

NORDIC = {'SWE', 'NOR', 'DNK', 'FIN', 'ISL', 'ALD', 'FRO'}


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(ROOT, '.cache', 'natural-earth')
# En fast version av Natural Earth, så att kartan blir densamma varje gång den ritas.
NE_VERSION = 'v5.1.2'
SOURCE = f'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{NE_VERSION}/geojson'


def load(name, keep=None):
    path = os.path.join(CACHE, f'{name}.geojson')
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        print('hämtar', name)
        # Atomärt: hämta till en temporär fil och byt namn först när hämtningen är klar.
        part = path + '.part'
        urllib.request.urlretrieve(f'{SOURCE}/{name}.geojson', part)
        os.replace(part, path)
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    out = []
    for feat in data['features']:
        if keep and not keep(feat['properties']):
            continue
        g = shape(feat['geometry'])
        if not g.is_valid:
            g = g.buffer(0)
        g = g.intersection(CLIP_LL)
        if g.is_empty:
            continue
        g = transform(PROJ.transform, g).intersection(VIEW)
        if not g.is_empty:
            out.append((feat['properties'], g))
    return out


def polys(g):
    if g.geom_type == 'Polygon':
        return [g]
    if g.geom_type in ('MultiPolygon', 'GeometryCollection'):
        return [p for x in g.geoms for p in polys(x)]
    return []


def lines(g):
    if g.geom_type == 'LineString':
        return [g]
    if g.geom_type in ('MultiLineString', 'GeometryCollection'):
        return [l for x in g.geoms for l in lines(x)]
    return []


def fill(ax, g, **kw):
    for p in polys(g):
        verts, codes = [], []
        for ring in [p.exterior, *p.interiors]:
            xs, ys = ring.coords.xy
            pts = list(zip(xs, ys))
            verts += pts
            codes += [Path.MOVETO] + [Path.LINETO] * (len(pts) - 2) + [Path.CLOSEPOLY]
        ax.add_patch(PathPatch(Path(verts, codes), **kw))


def stroke(ax, g, **kw):
    for l in lines(g):
        xs, ys = l.coords.xy
        ax.plot(xs, ys, solid_capstyle='round', solid_joinstyle='round', **kw)


def main(out_img, out_json):
    fig = plt.figure(figsize=(W_PX / 100, H_PX / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(XMIN, XMAX)
    ax.set_ylim(YMIN, YMAX)
    ax.set_aspect('equal')
    ax.axis('off')
    fig.patch.set_facecolor('#c6e2ec')

    # Havsdjup: grundare är ljusare
    for name, color in (('ne_10m_bathymetry_K_200', '#b6d8e7'), ('ne_10m_bathymetry_J_1000', '#a6cee1'), ('ne_10m_bathymetry_I_2000', '#97c3da')):
        for _, g in load(name):
            fill(ax, g, facecolor=color, edgecolor='none')

    countries = load('ne_10m_admin_0_countries')
    land = unary_union([g for _, g in load('ne_10m_land')])
    # Ljus vattenlinje längs kusten
    fill(ax, land.buffer(9000).simplify(1500), facecolor='#d7ebf2', edgecolor='none')
    fill(ax, land.buffer(3500).simplify(800), facecolor='#e3f1f6', edgecolor='none')
    # Land: övriga Europa dämpat, Norden i naturfärg
    fill(ax, land, facecolor='#ecebe4', edgecolor='none')
    nordic = unary_union([g for p, g in countries if p.get('ADM0_A3') in NORDIC or p.get('SOV_A3') in ('SWE', 'NOR', 'DNK', 'FIN', 'ISL') and p.get('ADM0_A3') != 'GRL'])
    nordic = nordic.intersection(land.buffer(1))
    # Grönskande söder, kalare fjäll och tundra i norr: band efter breddgrad
    bands = [(54, '#d9e6c6'), (58, '#d6e3c2'), (61, '#d8e2c4'), (64, '#dde3cb'), (67, '#e3e5d3'), (69.5, '#e8e8dc')]
    for i, (lat, color) in enumerate(bands):
        top = bands[i + 1][0] if i + 1 < len(bands) else 84
        band = transform(PROJ.transform, box(-75, lat, 70, top).segmentize(0.5))
        fill(ax, nordic.intersection(band), facecolor=color, edgecolor='none')
    stroke(ax, nordic.boundary, color='#8fa889', linewidth=0.6, alpha=0.8)
    stroke(ax, (land.difference(nordic)).boundary, color='#b9b8ae', linewidth=0.5, alpha=0.8)

    for _, g in load('ne_10m_glaciated_areas'):
        fill(ax, g, facecolor='#fbfdfe', edgecolor='#cfe3ec', linewidth=0.5)
    for p, g in load('ne_10m_lakes', keep=lambda p: (p.get('scalerank') or 0) <= 9):
        fill(ax, g, facecolor='#b6d9e8', edgecolor='#9cc5d8', linewidth=0.35)
    for p, g in load('ne_10m_rivers_lake_centerlines', keep=lambda p: p.get('featurecla') != 'Lake Centerline'):
        stroke(ax, g, color='#a2cbdd', linewidth=0.7 if (p.get('scalerank') or 9) <= 6 else 0.45)
    for _, g in load('ne_10m_admin_0_boundary_lines_land'):
        stroke(ax, g, color='#ffffff', linewidth=2.4, alpha=0.9)
        stroke(ax, g, color='#9b998c', linewidth=0.8, linestyle=(0, (4, 2.5)))

    buf = io.BytesIO()
    fig.savefig(buf, format='png', dpi=100, facecolor=fig.get_facecolor())
    plt.close(fig)
    from PIL import Image
    Image.open(buf).convert('RGB').save(out_img, 'WEBP', quality=88, method=6)

    caps = {'SE': (18.0686, 59.3293), 'NO': (10.7522, 59.9139), 'DK': (12.5683, 55.6761),
            'FI': (24.9384, 60.1699), 'IS': (-21.9426, 64.1466)}
    pts = {}
    for country, (lon, lat) in caps.items():
        x, y = PROJ.transform(lon, lat)
        pts[country] = {'x': round((x - XMIN) / (XMAX - XMIN) * 100, 2), 'y': round((YMAX - y) / (YMAX - YMIN) * 100, 2)}
    with open(out_json, 'w', encoding='utf-8') as f:
        json.dump(pts, f, indent=2)
        f.write('\n')
    print(pts)


if __name__ == '__main__':
    main(os.path.join(ROOT, 'src', 'media', 'norden.webp'), os.path.join(ROOT, 'src', 'media', 'norden-huvudstader.json'))
