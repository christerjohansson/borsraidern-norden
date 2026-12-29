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
        assert m.port_free(port) is False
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
