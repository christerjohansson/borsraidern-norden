"""Maktspelet för Windows: spelet i ett eget fönster (pywebview och WebView2), utan installation.

Spelet är en statisk webbsida (dist/) med motorn i en Web Worker. Fönstret laddar sidan från
pywebviews inbyggda webbserver på en fast lokal port, så att sparade spel (IndexedDB) och valt tema
finns kvar mellan körningar. Att ansluta till ett spelrum öppnar lärarens server i samma fönster.
"""
import mimetypes
import os
import socket
import sys
import urllib.request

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


WSAEACCES = 10013  # porten ligger i ett av Windows reserverade intervall, eller ett annat program håller den exklusivt


def bind_error(port: int):
    """None om porten går att binda exklusivt, annars felkoden (winerror på Windows, errno annars)."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            s.bind(('127.0.0.1', port))
        except OSError as e:
            return getattr(e, 'winerror', None) or e.errno or -1
        return None


def can_bind(port: int) -> bool:
    return bind_error(port) is None


def listening(port: int) -> bool:
    """Sant om något tar emot anslutningar på porten."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', port)) == 0


def serves_maktspelet(port: int) -> bool:
    """Sant om det som svarar på porten är Maktspelet (ett annat fönster av programmet).
    Frågar direkt, förbi systemets proxy, som annars kan fånga anrop till 127.0.0.1 på skol- och företagsdatorer."""
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f'http://127.0.0.1:{port}/index.html', timeout=1) as r:
            return f'<title>{APP}</title>' in r.read(4096).decode('utf-8', 'replace')
    except Exception:
        return False


def port_status(port: int) -> str:
    """'ledig', 'maktspelet' (programmet körs redan) eller 'annat' (porten är reserverad eller används av något annat).

    En nekad exklusiv bindning utan någon som lyssnar är oftast bara TIME_WAIT efter förra körningen;
    webbservern binder ändå (den tillåter återanvändning), så porten räknas då som ledig."""
    err = bind_error(port)
    if err is None:
        return 'ledig'
    if serves_maktspelet(port):
        return 'maktspelet'
    if listening(port) or err == WSAEACCES:
        return 'annat'
    return 'ledig'


_mutex = None


def single_instance() -> bool:
    """Sant för det första fönstret. På Windows hindrar en namngiven mutex två starter som sker nästan samtidigt."""
    global _mutex
    if sys.platform != 'win32':
        return True
    try:
        import ctypes
        kernel32 = ctypes.WinDLL('kernel32', use_last_error=True)
        _mutex = kernel32.CreateMutexW(None, False, 'Local\\Maktspelet')
        return ctypes.get_last_error() != 183  # ERROR_ALREADY_EXISTS
    except Exception:  # kontrollen får aldrig hindra en fungerande start
        return True


def fix_mimetypes() -> None:
    """Windows-registret kan ange text/plain för .js; moduler och Web Workers kräver JavaScript-typ."""
    for ext, kind in (('.js', 'text/javascript'), ('.mjs', 'text/javascript'), ('.css', 'text/css'),
                      ('.svg', 'image/svg+xml'), ('.woff2', 'font/woff2'), ('.woff', 'font/woff'),
                      ('.webp', 'image/webp'), ('.json', 'application/json'), ('.html', 'text/html')):
        mimetypes.add_type(kind, ext)


def port_taken_page() -> str:
    return (f'<p style="font-family:sans-serif;padding:2em">{APP} behöver port {PORT} på den här datorn, men den används av '
            'ett annat program eller är reserverad av Windows. Stäng programmet som använder porten och försök igen.</p>')


def busy_page() -> str:
    return (f'<p style="font-family:sans-serif;padding:2em">{APP} är redan igång i ett annat fönster. '
            'Stäng det och försök igen.</p>')


def missing_page() -> str:
    return (f'<p style="font-family:sans-serif;padding:2em">Spelets filer saknas i {APP}. '
            'Ladda ner programmet igen.</p>')


WEBVIEW2_URL = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703'


def webview2_page() -> str:
    return (f'<div style="font-family:sans-serif;padding:2em"><p>{APP} behöver Microsoft Edge WebView2, '
            'som saknas på den här datorn.</p>'
            f'<p><a href="{WEBVIEW2_URL}" target="_blank">Ladda ner WebView2 från Microsoft</a>, installera och starta {APP} igen.</p></div>')


def webview2_available() -> bool:
    """Utan WebView2 faller pywebview tillbaka på Internet Explorer, där spelet inte fungerar."""
    if sys.platform != 'win32':
        return True
    try:
        import webview.platforms.winforms as winforms
        return getattr(winforms, 'renderer', 'edgechromium') == 'edgechromium'
    except Exception:  # kontrollen får aldrig hindra en fungerande start
        return True


def home_url(port: int = PORT) -> str:
    return f'http://127.0.0.1:{port}/index.html'


def build_menu(window):
    """Menyn i fönstret: tillbaka till det egna spelet efter ett spelrum, eller om en sida inte gick att nå."""
    from webview.menu import Menu, MenuAction

    return [Menu(APP, [MenuAction('Till eget spel', lambda: window.load_url(home_url())),
                       MenuAction('Ladda om sidan', lambda: window.evaluate_js('location.reload()'))])]


def main(webview=None, port_check=port_status, has_webview2=webview2_available, single_instance=single_instance) -> int:
    if webview is None:
        import webview  # importeras här så att testerna kan köras utan fönstersystem

    def message(html: str) -> int:
        webview.create_window(APP, html=html, width=560, height=220)
        webview.start()
        return 1

    fix_mimetypes()
    if not os.path.exists(resource('dist', 'index.html')):
        return message(missing_page())
    if not single_instance():
        return message(busy_page())
    status = port_check(PORT)
    if status == 'maktspelet':
        return message(busy_page())
    if status == 'annat':
        return message(port_taken_page())
    if not has_webview2():
        webview.settings['OPEN_EXTERNAL_LINKS_IN_BROWSER'] = True
        return message(webview2_page())
    webview.settings['ALLOW_DOWNLOADS'] = True  # export av sparfiler, resultatfiler och CSV
    webview.settings['OPEN_EXTERNAL_LINKS_IN_BROWSER'] = True
    window = webview.create_window(f'{APP} – {SLOGAN}', resource('dist', 'index.html'), width=1440, height=900,
                                   min_size=(1024, 680), text_select=True)
    icon = resource('maktspelet.ico')
    webview.start(http_server=True, http_port=PORT, private_mode=False, storage_path=storage_dir(),
                  menu=build_menu(window), icon=icon if os.path.exists(icon) else None)
    return 0


if __name__ == '__main__':
    sys.exit(main())
