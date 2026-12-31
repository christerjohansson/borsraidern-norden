"""Byggflödet för Windows-programmet: releaser görs bara från main."""
import os

import yaml

WF = os.path.join(os.path.dirname(__file__), '..', '..', '.github', 'workflows', 'windows.yml')


def load():
    with open(WF, encoding='utf-8') as f:
        return yaml.safe_load(f)


def test_startar_bara_pa_versionstaggar_och_manuellt():
    on = load()[True]  # YAML läser nyckeln "on" som True
    assert set(on) == {'push', 'workflow_dispatch'}
    assert on['push'] == {'tags': ['v*']}


def test_bygget_kraver_att_taggen_ligger_pa_main():
    jobs = load()['jobs']
    check = jobs['kontroll']
    steps = ' '.join(s.get('run', '') for s in check['steps'])
    assert 'origin/main' in steps and 'merge-base --is-ancestor' in steps
    assert check['steps'][0]['with']['fetch-depth'] == 0
    win = jobs['windows']
    assert win['needs'] == 'kontroll'
    assert win['if'] == "needs.kontroll.outputs.main == 'true'"


def test_manuell_korning_bara_fran_main():
    steps = ' '.join(s.get('run', '') for s in load()['jobs']['kontroll']['steps'])
    assert 'refs/heads/main' in steps


def test_taggnamnet_kommer_via_miljovariabel_inte_direkt_i_skalet():
    steps = load()['jobs']['windows']['steps']
    notes = next(s for s in steps if s.get('name') == 'Releasetext ur ändringsloggen')
    assert '${{' not in notes['run']
    assert notes['env']['TAGG'] == '${{ github.ref_name }}'
    assert '--out release-notes.md' in notes['run']


def test_webbappen_foljer_med_releasen():
    steps = load()['jobs']['windows']['steps']
    names = [s.get('name') for s in steps]
    assert names.index('Bygg spelet') < names.index('Packa webbappen')
    files = next(s for s in steps if s.get('name') == 'Bifoga till releasen')['with']['files']
    assert 'Maktspelet-webbapp.zip' in files and 'Maktspelet.exe' in files
