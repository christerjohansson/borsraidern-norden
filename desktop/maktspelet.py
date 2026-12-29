"""Maktspelet för Windows: spelet i ett eget fönster (pywebview och WebView2), utan installation.

Spelet är en statisk webbsida (dist/) med motorn i en Web Worker. Fönstret laddar sidan från
pywebviews inbyggda webbserver på en fast lokal port, så att sparade spel (IndexedDB) och valt tema
finns kvar mellan körningar. Att ansluta till ett spelrum öppnar lärarens server i samma fönster.
"""
import mimetypes
import os
import socket
import sys

APP = 'Maktspelet'
SLOGAN = 'Makt kostar. Vad är du beredd att betala?'
# Fast port: webbläsarens lagring hör till adressen, och en ny port skulle tömma de sparade spelen.
PORT = 42017


def resource(*parts: str) -> str:
    """Sökväg till en fil som PyInstaller packat med programmet (eller bredvid skriptet vid utveckling)."""
    base = getattr(sys, '_MEIPASS', None) or os.path.dirname(os.path.abspath(__file__))
    return os.path.join(base, *parts)


def storage_dir() -> str:
    """Spelets lagring (WebView2-profilen): %APPDATA%\\Maktspelet."""
    base = os.environ.get('APPDATA') or os.path.join(os.path.expanduser('~'), '.config')
    path = os.path.join(base, APP)
    os.makedirs(path, exist_ok=True)
    return path


def port_free(port: int) -> bool:
    """Sant om ingen redan lyssnar på porten (till exempel ett annat Maktspelet-fönster)."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', port)) != 0


def fix_mimetypes() -> None:
    """Windows-registret kan ange text/plain för .js; moduler och Web Workers kräver JavaScript-typ."""
    for ext, kind in (('.js', 'text/javascript'), ('.mjs', 'text/javascript'), ('.css', 'text/css'),
                      ('.svg', 'image/svg+xml'), ('.woff2', 'font/woff2'), ('.woff', 'font/woff'),
                      ('.webp', 'image/webp'), ('.json', 'application/json'), ('.html', 'text/html')):
        mimetypes.add_type(kind, ext)


def busy_page() -> str:
    return (f'<p style="font-family:sans-serif;padding:2em">{APP} är redan igång i ett annat fönster. '
            'Stäng det och försök igen.</p>')


def missing_page() -> str:
    return (f'<p style="font-family:sans-serif;padding:2em">Spelets filer saknas i {APP}. '
            'Ladda ner programmet igen.</p>')


def main() -> int:
    import webview  # importeras här så att testerna kan köras utan fönstersystem

    fix_mimetypes()
    index = resource('dist', 'index.html')
    if not os.path.exists(index):
        webview.create_window(APP, html=missing_page(), width=560, height=200)
        webview.start()
        return 1
    if not port_free(PORT):
        webview.create_window(APP, html=busy_page(), width=560, height=200)
        webview.start()
        return 1
    webview.settings['ALLOW_DOWNLOADS'] = True  # export av sparfiler, resultatfiler och CSV
    webview.settings['OPEN_EXTERNAL_LINKS_IN_BROWSER'] = True
    webview.create_window(f'{APP} – {SLOGAN}', index, width=1440, height=900, min_size=(1024, 680), text_select=True)
    icon = resource('maktspelet.ico')
    webview.start(http_server=True, http_port=PORT, private_mode=False, storage_path=storage_dir(),
                  icon=icon if os.path.exists(icon) else None)
    return 0


if __name__ == '__main__':
    sys.exit(main())
