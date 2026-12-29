# PyInstaller: ett enda program, Maktspelet.exe, med spelets filer (../dist) inpackade.
# Bygg från mappen desktop/:  pyinstaller --noconfirm maktspelet.spec
import os

ROOT = os.path.abspath(os.path.join(SPECPATH, '..'))
ICON = os.path.join(SPECPATH, 'maktspelet.ico')

a = Analysis(
    [os.path.join(SPECPATH, 'maktspelet.py')],
    pathex=[SPECPATH],
    datas=[(os.path.join(ROOT, 'dist'), 'dist')] + ([(ICON, '.')] if os.path.exists(ICON) else []),
    hiddenimports=[],
    excludes=['tkinter', 'unittest', 'pytest'],
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, a.binaries, a.datas, [],
    name='Maktspelet',
    console=False,
    icon=ICON if os.path.exists(ICON) else None,
    upx=False,
)
