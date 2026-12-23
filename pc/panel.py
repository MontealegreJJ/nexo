"""Pone (o actualiza) la página de Aria en PhoneBox por su propia API, sin tocar las demás páginas.
Uso: python pc/panel.py      Antes de guardar deja una copia de config.json al lado de la original."""
import json, os, shutil, time, urllib.request

URL = 'http://127.0.0.1:8765/api/settings'
AQUI = os.path.dirname(os.path.abspath(__file__))
html = open(os.path.join(AQUI, 'panel.html'), encoding='utf-8').read()
r = urllib.request.urlopen(URL, timeout=10)
version, cfg = r.headers.get('X-Config-Version'), json.loads(r.read())

antes = [s['id'] for s in cfg['shortcuts']]
exe = os.path.join(os.environ['USERPROFILE'], 'AriaWidget', 'AriaWidget.exe')
atajo = {'id': 'aria-hablar', 'label': 'Aria', 'icon': '🎙️', 'color': '#ff8a1f', 'iconStyle': 'tile', 'cmd': exe, 'args': '--hablar', 'toggle': False, 'subPageHold': False}
cfg['shortcuts'] = [s for s in cfg['shortcuts'] if s['id'] != 'aria-hablar'] + [atajo]
pagina = {'id': 'aria', 'title': 'Aria', 'icon': '✨', 'enabled': True, 'widgets': [
    {'id': 'aria1', 'type': 'html', 'x': 0, 'y': 0, 'w': 12, 'h': 6, 'options': {'html': html, 'transparent': True, 'swipe': True}}]}
# una cuadrícula sin atajos escogidos los muestra todos: se le dejan los que tenía, para que no cambie
for p in cfg['pages']:
    for w in p.get('widgets') or []:
        if w.get('type') == 'shortcuts' and not (w.get('options') or {}).get('ids'):
            w.setdefault('options', {})['ids'] = [x for x in antes if x != 'aria-hablar']
i = next((i for i, p in enumerate(cfg['pages']) if p.get('id') == 'aria'), None)
if i is None: cfg['pages'].insert(1, pagina)  # justo después de Inicio
else: cfg['pages'][i] = pagina

original = os.path.join(os.environ['APPDATA'], 'PhoneBox', 'config.json')
copia = original + time.strftime('.antes-de-aria-%Y%m%d-%H%M%S')
shutil.copy2(original, copia)
q = urllib.request.Request(URL, json.dumps(cfg).encode(), {'Content-Type': 'application/json', 'X-Config-Version': version or ''}, method='PUT')
print('guardado', urllib.request.urlopen(q, timeout=15).status)
nueva = json.loads(urllib.request.urlopen(URL, timeout=10).read())
print('paginas', [p.get('id') for p in nueva['pages']], '| atajos', [s['id'] for s in nueva['shortcuts']])
