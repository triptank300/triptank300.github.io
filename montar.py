"""Gera dist/app (versão instalável, offline) e dist/artefato (página no Claude) a partir de src/."""
import hashlib, json, shutil, zipfile
from pathlib import Path
from PIL import Image, ImageDraw
R = Path(__file__).parent; S = R / 'src'; D = R / 'dist'
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; manifest-src 'self'; worker-src 'self'; "
       "connect-src 'self' https://photon.komoot.io https://valhalla1.openstreetmap.de; base-uri 'none'; form-action 'none'; "
       "trusted-types tank; require-trusted-types-for 'script'")
APP = '''<meta name="theme-color" content="#e8501f">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Tank 300">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icones/192.png">
<link rel="apple-touch-icon" href="icones/180.png">'''

def icone(px, borda=0):
    n = 1024; im = Image.new('RGB', (n, n), '#e8501f'); d = ImageDraw.Draw(im); k = 1 - borda
    q = lambda *v: [n / 2 + (x - n / 2) * k for x in v]
    d.rounded_rectangle(q(262, 190, 762, 520), 60 * k, fill='#1a0d07'); d.rounded_rectangle(q(312, 240, 712, 440), 26 * k, fill='#f7a585')
    d.rounded_rectangle(q(172, 420, 852, 730), 56 * k, fill='#1a0d07')
    for x in (292, 732):
        d.ellipse(q(x - 68, 500, x + 68, 636), fill='#ffffff'); d.rectangle(q(x - 68, 556, x + 68, 580), fill='#1a0d07')
    d.rounded_rectangle(q(412, 516, 612, 620), 18 * k, fill='#ffffff'); d.rounded_rectangle(q(424, 528, 556, 608), 10 * k, fill='#1d5fd6')
    for x in (222, 662): d.rounded_rectangle(q(x, 700, x + 140, 850), 30 * k, fill='#1a0d07')
    return im.resize((px, px), Image.LANCZOS)

def main():
    if D.exists(): shutil.rmtree(D)
    html = (S / 'index.html').read_text('utf8'); arqs = ['css/app.css'] + [f'js/{n}.js' for n in ('base', 'cofre', 'motor', 'rota', 'telas', 'app')]
    for alvo in ('app', 'artefato'):
        o = D / alvo
        for a in arqs: (o / a).parent.mkdir(parents=True, exist_ok=True); shutil.copy(S / a, o / a)
        app = alvo == 'app'
        (o / 'js/config.js').write_text("'use strict';\nconst CONFIG = { app: %s };\n" % str(app).lower(), 'utf8', newline='\n')
        t = html.replace('<!--CSP-->', f'<meta http-equiv="Content-Security-Policy" content="{CSP}">' if app else '').replace('<!--APP-->', APP if app else '')
        if not app: t = t.replace(',viewport-fit=cover', '')
        (o / 'index.html').write_text(t, 'utf8', newline='\n')
    o = D / 'app'; (o / 'icones').mkdir()
    for nome, px, b in (('180', 180, 0), ('192', 192, 0), ('512', 512, 0), ('mask', 512, .18)): icone(px, b).save(o / 'icones' / f'{nome}.png', optimize=True)
    for a in ('manifest.webmanifest', '_headers'): shutil.copy(S / 'pwa' / a, o / a)
    todos = sorted(p.relative_to(o).as_posix() for p in o.rglob('*') if p.is_file() and p.name not in ('_headers', 'index.html'))
    sw = (S / 'pwa/sw.js').read_text('utf8'); m = hashlib.sha256(sw.encode())
    for a in todos + ['index.html']: m.update((o / a).read_bytes())
    (o / 'sw.js').write_text(sw.replace('__HASH__', m.hexdigest()[:12]).replace('__ARQ__', json.dumps(['./'] + todos)), 'utf8', newline='\n')
    with zipfile.ZipFile(D / 'autonomia-tank-300.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        for p in sorted(o.rglob('*')):
            if p.is_file(): z.write(p, p.relative_to(o))
    print('ok', m.hexdigest()[:12], sum(p.stat().st_size for p in o.rglob('*') if p.is_file()) // 1024, 'KB')
main()
