"""Webbsidan på GitHub Pages: publiceras bara från main."""
import os

import yaml

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
WF = os.path.join(ROOT, '.github', 'workflows', 'pages.yml')


def load():
    with open(WF, encoding='utf-8') as f:
        return yaml.safe_load(f)


def test_startar_bara_pa_main_och_manuellt():
    on = load()[True]  # YAML läser nyckeln "on" som True
    assert set(on) == {'push', 'workflow_dispatch'}
    assert on['push']['branches'] == ['main']


def test_publicering_kraver_main():
    deploy = load()['jobs']['publicera']
    assert deploy['if'] == "github.ref == 'refs/heads/main'"
    assert deploy['permissions'] == {'pages': 'write', 'id-token': 'write'}
    assert deploy['environment']['name'] == 'github-pages'


def test_bygget_anvander_byggskriptet():
    steps = load()['jobs']['bygg']['steps']
    runs = ' '.join(s.get('run', '') for s in steps)
    assert 'scripts/bygg-sajt.sh _site' in runs
    assert any(s.get('uses', '').startswith('actions/upload-pages-artifact@') for s in steps)
    assert os.path.exists(os.path.join(ROOT, 'scripts', 'bygg-sajt.sh'))


def test_webbversionen_byggs_och_laggs_under_spela():
    steps = load()['jobs']['bygg']['steps']
    uses = [s.get('uses', '') for s in steps]
    runs = [s.get('run', '') for s in steps]
    assert any(u.startswith('actions/setup-node@') for u in uses)
    i_ci = next(i for i, r in enumerate(runs) if 'npm ci' in r)
    i_build = next(i for i, r in enumerate(runs) if 'npm run build:webb' in r)
    i_site = next(i for i, r in enumerate(runs) if 'bygg-sajt.sh' in r)
    assert i_ci < i_build < i_site
    with open(os.path.join(ROOT, 'scripts', 'bygg-sajt.sh'), encoding='utf-8') as f:
        script = f.read()
    assert 'dist-webb/.' in script and '/spela' in script
