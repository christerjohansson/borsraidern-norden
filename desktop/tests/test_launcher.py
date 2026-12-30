"""Tester för Windows-startaren (körs utan fönster)."""
import mimetypes
import os
import socket
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import maktspelet as m  # noqa: E402


def test_resource_hittar_filer_bredvid_skriptet():
    assert m.resource('maktspelet.py') == os.path.join(os.path.dirname(os.path.abspath(m.__file__)), 'maktspelet.py')


def test_resource_anvander_pyinstallers_mapp(monkeypatch, tmp_path):
    monkeypatch.setattr(sys, '_MEIPASS', str(tmp_path), raising=False)
    assert m.resource('dist', 'index.html') == os.path.join(str(tmp_path), 'dist', 'index.html')


def test_storage_dir_skapar_maktspelet_under_appdata(monkeypatch, tmp_path):
    monkeypatch.setenv('APPDATA', str(tmp_path))
    path = m.storage_dir()
    assert path == os.path.join(str(tmp_path), 'Maktspelet')
    assert os.path.isdir(path)


def test_port_free_ar_falsk_nar_porten_anvands():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        s.listen(1)
        port = s.getsockname()[1]
        assert m.can_bind(port) is False
    assert m.PORT == 42017


def test_fix_mimetypes_vinner_over_registrets_text_plain():
    mimetypes.add_type('text/plain', '.js')  # så kan Windows-registret se ut
    m.fix_mimetypes()
    assert mimetypes.guess_type('assets/index-abc.js')[0] == 'text/javascript'
    assert mimetypes.guess_type('assets/worker.mjs')[0] == 'text/javascript'
    assert mimetypes.guess_type('assets/app.css')[0] == 'text/css'
    assert mimetypes.guess_type('assets/font.woff2')[0] == 'font/woff2'


def test_upptagen_port_ger_begripligt_besked():
    html = m.busy_page()
    assert 'Maktspelet' in html and 'redan' in html


def test_ikonen_har_alla_storlekar(tmp_path):
    import make_icon
    from PIL import Image
    out = tmp_path / 'm.ico'
    make_icon.main(str(out))
    im = Image.open(out)
    assert (256, 256) in im.info['sizes'] and (16, 16) in im.info['sizes']


class FakeWebview:
    """Ersätter pywebview i testerna: sparar fönster och startargument."""

    def __init__(self):
        self.windows = []
        self.started = None
        self.settings = {}

    def create_window(self, title, url=None, html=None, **kw):
        w = type('W', (), {'title': title, 'url': url, 'html': html, 'kw': kw, 'loaded': []})()
        w.load_url = lambda u, w=w: w.loaded.append(u)
        self.windows.append(w)
        return w

    def start(self, **kw):
        self.started = kw


def _dist(tmp_path, monkeypatch):
    (tmp_path / 'dist').mkdir()
    (tmp_path / 'dist' / 'index.html').write_text('<!doctype html>')
    monkeypatch.setattr(sys, '_MEIPASS', str(tmp_path), raising=False)
    monkeypatch.setenv('APPDATA', str(tmp_path / 'appdata'))


def test_main_startar_med_fast_port_och_bestaende_lagring(tmp_path, monkeypatch):
    _dist(tmp_path, monkeypatch)
    wv = FakeWebview()
    assert m.main(webview=wv, port_check=lambda p: 'ledig', single_instance=lambda: True, has_webview2=lambda: True) == 0
    assert wv.started['http_server'] is True and wv.started['http_port'] == m.PORT
    assert wv.started['private_mode'] is False
    assert wv.started['storage_path'] == os.path.join(str(tmp_path / 'appdata'), 'Maktspelet')
    assert wv.settings['ALLOW_DOWNLOADS'] is True


def test_menyn_tar_spelaren_tillbaka_till_eget_spel(tmp_path, monkeypatch):
    _dist(tmp_path, monkeypatch)
    wv = FakeWebview()
    m.main(webview=wv, port_check=lambda p: 'ledig', single_instance=lambda: True, has_webview2=lambda: True)
    menu = wv.started['menu']
    actions = {a.title: a for a in menu[0].items}
    assert 'Till eget spel' in actions
    actions['Till eget spel'].function()
    assert wv.windows[0].loaded == [f'http://127.0.0.1:{m.PORT}/index.html']


def test_utan_webview2_visas_hur_man_installerar(tmp_path, monkeypatch):
    _dist(tmp_path, monkeypatch)
    wv = FakeWebview()
    assert m.main(webview=wv, port_check=lambda p: 'ledig', single_instance=lambda: True, has_webview2=lambda: False) == 1
    assert 'WebView2' in wv.windows[0].html and 'http_port' not in (wv.started or {})


def test_upptagen_port_visar_besked(tmp_path, monkeypatch):
    _dist(tmp_path, monkeypatch)
    wv = FakeWebview()
    assert m.main(webview=wv, port_check=lambda p: 'maktspelet', single_instance=lambda: True, has_webview2=lambda: True) == 1
    assert 'redan' in wv.windows[0].html


def test_port_status_skiljer_eget_spel_fran_annat_program(monkeypatch):
    monkeypatch.setattr(m, 'bind_error', lambda port: 10048)
    monkeypatch.setattr(m, 'serves_maktspelet', lambda port: True)
    assert m.port_status(m.PORT) == 'maktspelet'
    monkeypatch.setattr(m, 'serves_maktspelet', lambda port: False)
    monkeypatch.setattr(m, 'listening', lambda port: True)
    assert m.port_status(m.PORT) == 'annat'
    monkeypatch.setattr(m, 'bind_error', lambda port: None)
    assert m.port_status(m.PORT) == 'ledig'


def test_omstart_strax_efter_stangning_ar_ledig(monkeypatch):
    # TIME_WAIT efter förra körningen: exklusiv bindning nekas (10048) men ingen lyssnar.
    monkeypatch.setattr(m, 'bind_error', lambda port: 10048)
    monkeypatch.setattr(m, 'serves_maktspelet', lambda port: False)
    monkeypatch.setattr(m, 'listening', lambda port: False)
    assert m.port_status(m.PORT) == 'ledig'


def test_reserverad_port_ar_annat(monkeypatch):
    # Windows reserverade portintervall (Hyper-V/WSL) ger WSAEACCES (10013).
    monkeypatch.setattr(m, 'bind_error', lambda port: 10013)
    monkeypatch.setattr(m, 'serves_maktspelet', lambda port: False)
    monkeypatch.setattr(m, 'listening', lambda port: False)
    assert m.port_status(m.PORT) == 'annat'


def test_kontrollen_gar_forbi_systemets_proxy(monkeypatch):
    seen = {}

    class Opener:
        def open(self, url, timeout):
            raise OSError('ingen server')

    def build_opener(*handlers):
        seen['handlers'] = handlers
        return Opener()

    monkeypatch.setattr(m.urllib.request, 'build_opener', build_opener)
    assert m.serves_maktspelet(1) is False
    proxy = [h for h in seen['handlers'] if isinstance(h, m.urllib.request.ProxyHandler)]
    assert proxy and proxy[0].proxies == {}


def test_can_bind_ar_falsk_nar_porten_ar_upptagen():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        s.listen(1)
        assert m.can_bind(s.getsockname()[1]) is False
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        free = s.getsockname()[1]
    assert m.can_bind(free) is True


def test_annat_program_pa_porten_ger_eget_besked(tmp_path, monkeypatch):
    _dist(tmp_path, monkeypatch)
    wv = FakeWebview()
    assert m.main(webview=wv, port_check=lambda p: 'annat', has_webview2=lambda: True, single_instance=lambda: True) == 1
    assert 'ett annat program' in wv.windows[0].html and 'redan igång' not in wv.windows[0].html


def test_andra_samtidiga_start_stoppas_av_mutex(tmp_path, monkeypatch):
    _dist(tmp_path, monkeypatch)
    wv = FakeWebview()
    assert m.main(webview=wv, port_check=lambda p: 'ledig', has_webview2=lambda: True, single_instance=lambda: False) == 1
    assert 'redan igång' in wv.windows[0].html


def test_releasetexten_tas_ur_andringsloggen(tmp_path):
    import release_notes
    log = tmp_path / 'CHANGELOG.md'
    log.write_text('# Ändringslogg\n\n## [0.10.1] – 2026-12-30\n\nRättningar.\n\n### Rättat\n- A\n\n## [0.10.0] – 2026-12-29\n\nGammalt.\n', encoding='utf-8')
    text = release_notes.section(str(log), 'v0.10.1')
    assert text.startswith('## [0.10.1]') and '- A' in text and '0.10.0' not in text
    assert release_notes.section(str(log), 'v9.9.9') == ''


def test_releasetexten_skrivs_som_utf8_med_out(tmp_path):
    import subprocess, sys as _sys
    log = tmp_path / 'CHANGELOG.md'
    log.write_text('# Ändringslogg\n\n## [0.12.0] – 2026-12-30\n\nÄgarmakt – årsstämma och fusion.\n', encoding='utf-8')
    out = tmp_path / 'notes.md'
    script = os.path.join(os.path.dirname(__file__), '..', 'release_notes.py')
    subprocess.run([_sys.executable, script, 'v0.12.0', str(log), '--out', str(out)], check=True)
    assert out.read_text(encoding='utf-8').startswith('## [0.12.0]')
    assert 'Ägarmakt – årsstämma' in out.read_text(encoding='utf-8')
