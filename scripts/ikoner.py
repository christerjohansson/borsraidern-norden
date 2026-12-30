"""Ritar webbappens ikoner ur samma staplar som favicon.svg. Användning: python scripts/ikoner.py"""
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(ROOT, 'desktop'))
from make_icon import BACKGROUND, draw  # noqa: E402
from PIL import Image  # noqa: E402

ut = os.path.join(ROOT, 'public', 'ikoner')
os.makedirs(ut, exist_ok=True)
for n in (180, 192, 512):
    draw(n).convert('RGB').save(os.path.join(ut, f'ikon-{n}.png'), optimize=True)
# Maskerbar ikon: innehållet ryms i mitten, så att systemet kan runda hörnen.
m = Image.new('RGB', (512, 512), BACKGROUND)
m.paste(draw(352).convert('RGB'), (80, 80))
m.save(os.path.join(ut, 'ikon-mask-512.png'), optimize=True)
