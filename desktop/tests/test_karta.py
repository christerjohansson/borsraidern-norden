"""Kartskriptet hämtar Natural Earth från en fast version och laddar ned atomärt."""
import os

SCRIPT = os.path.join(os.path.dirname(__file__), '..', '..', 'scripts', 'karta', 'rita_norden.py')


def text():
    with open(SCRIPT, encoding='utf-8') as f:
        return f.read()


def test_fast_version_av_natural_earth():
    s = text()
    assert '/master/' not in s
    assert "NE_VERSION = 'v5.1.2'" in s


def test_nedladdningen_ar_atomar():
    s = text()
    assert '.part' in s and 'os.replace(' in s
