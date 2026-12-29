"""Ritar programikonen (samma staplar som favicon.svg) som maktspelet.ico."""
import os
import sys

from PIL import Image, ImageDraw

# Rektanglar ur public/favicon.svg (viewBox 32×32): x, y, bredd, höjd, färg.
BARS = [(4, 16, 5, 12, '#1f3a5f'), (11, 9, 5, 19, '#1f2a3a'), (18, 4, 5, 24, '#f6ad55'), (25, 13, 4, 15, '#1f3a5f')]
BACKGROUND = '#f1ddd1'


def draw(size: int) -> Image.Image:
    s = size / 32
    im = Image.new('RGBA', (size, size), BACKGROUND)
    d = ImageDraw.Draw(im)
    for x, y, w, h, color in BARS:
        d.rectangle([round(x * s), round(y * s), round((x + w) * s) - 1, round((y + h) * s) - 1], fill=color)
    return im


def main(out: str) -> None:
    draw(256).save(out, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'maktspelet.ico'))
