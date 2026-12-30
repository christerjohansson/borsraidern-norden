"""Webbsidan bor i grenen gh-pages. Skriptet uppdaterar demospelet och skärmbilderna där vid varje release."""
import os

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
SCRIPT = os.path.join(ROOT, 'scripts', 'uppdatera-webbsida.sh')


def read():
    with open(SCRIPT, encoding='utf-8') as f:
        return f.read()


def test_skriptet_finns():
    assert os.path.exists(SCRIPT)


def test_bygger_webbversionen_och_lagger_den_i_gh_pages():
    s = read()
    assert 'npm run build:webb' in s
    assert 'worktree add' in s and 'gh-pages' in s
    assert 'dist-webb' in s and '/spela' in s
    assert 'docs/images' in s and '/bilder' in s


def test_ingen_webbsida_eller_pages_flode_pa_utvecklingsgrenen():
    assert not os.path.exists(os.path.join(ROOT, 'site'))
    assert not os.path.exists(os.path.join(ROOT, '.github', 'workflows', 'pages.yml'))


WORKFLOW = os.path.join(ROOT, '.github', 'workflows', 'windows.yml')


def test_versionstaggen_pa_main_uppdaterar_webbsidan():
    """Bara versionstaggen på main uppdaterar gh-pages; ingen behöver pusha gh-pages för hand."""
    with open(WORKFLOW, encoding='utf-8') as f:
        wf = f.read()
    job = wf.split('\n  webbsida:\n', 1)
    assert len(job) == 2, 'jobbet webbsida saknas'
    body = job[1].split('\n  windows:\n')[0].split('\n  release:\n')[0]
    assert 'needs: kontroll' in body
    assert "needs.kontroll.outputs.main == 'true'" in body
    assert 'fetch-depth: 0' in body
    assert 'git fetch origin gh-pages:gh-pages' in body
    assert 'scripts/uppdatera-webbsida.sh --push' in body
    assert 'github-actions[bot]' in body


def test_skriptet_kan_pusha_gh_pages():
    s = read()
    assert '--push' in s
    assert 'git -C "$wt" push origin gh-pages' in s or 'push origin gh-pages' in s
