"""Write game/mapdata.js from tools/graph.json (output of build_graph.py + territories.py)."""
import json, sys
g = json.load(open(sys.argv[1]))
CAP = {'Carthago': 'carthage', 'Athenae': 'greece', 'Alexandria': 'egypt', 'Lutetia': 'gaul', 'ROMA': 'rome'}
nodes = []
for i, n in enumerate(g['nodes']):
    if n['city'] is not None:
        c = g['cities'][n['city']]
        name = 'Roma' if c['name'] == 'ROMA' else c['name']
        nodes.append(dict(id=i, name=name, x=n['x'], y=n['y'], terr=c['territory'], capital=CAP.get(c['name'])))
    else:
        nodes.append(dict(id=i, name=None, x=round(n['x']), y=round(n['y']), terr=None, capital=None))
routes = []
for r in g['routes']:
    pts = [[round(p[0]), round(p[1])] for p in r['pts']]
    routes.append(dict(a=r['a'], b=r['b'], len=r['len'], sea=r['sea'], greekRoad=bool(r['road'] and not r['sea']),
                       peril=bool(r.get('peril')), est=bool(r.get('estimated')), pts=pts))
# Corrections from the designer's board (see tools/board_routes.txt). Unnamed sea junctions are J<node id>.
import os
nm = lambda i: nodes[i]['name'] or f'J{i}'
by_name = {n['name']: n['id'] for n in nodes if n['name']}
# Routes the automatic extraction attached to the wrong city: (A, B, sea) -> new (A, B)
REWIRE = {('Narbo', 'Massilia', False): ('Tolosa', 'Massilia'), ('Cremona', 'Aquileia', False): ('Mediolanum', 'Aquileia')}
for r in routes:
    for (x, y, sea), (nx, ny) in REWIRE.items():
        if sea == r['sea'] and {nm(r['a']), nm(r['b'])} == {x, y}:
            r['a'], r['b'], r['pts'] = by_name[nx], by_name[ny], []
OVERRIDES = {}
for line in open(os.path.join(os.path.dirname(__file__), 'board_routes.txt')):
    p = line.strip().split('|')
    if not line.strip() or line.startswith('#'): continue
    if p[0] == 'SEA': OVERRIDES[(p[1], p[2], True)] = (int(p[3]), p[4] == '1')
    else: OVERRIDES[(p[0], p[1], False)] = int(p[2])
# Aegean lanes into the Hellespont junctions (numbers on the board; the stretch on to Byzantium is unnumbered)
OVERRIDES.update({('Thessalonice', 'J100', True): (7, False), ('Demetria', 'J100', True): (6, False), ('Athenae', 'J101', True): (7, False)})
for r in routes:
    for (x, y, sea), v in OVERRIDES.items():
        if sea == r['sea'] and {nm(r['a']), nm(r['b'])} == {x, y}:
            L, peril = (v if isinstance(v, tuple) else (v, None))
            r['len'] = L; r['est'] = False; r['checked'] = True
            if peril is not None: r['peril'] = peril
missing = [k for k in OVERRIDES if not any(r.get('checked') and r['sea'] == k[2] and {nm(r['a']), nm(r['b'])} == {k[0], k[1]} for r in routes)]
assert not missing, missing
# Routes the designer added after simulation (not on the printed board): (A, B, sea, length, peril)
ADDED = [('Syracusae', 'Sparta', True, 6, False), ('Cirta', 'Carthago Nova', True, 8, False),
         ('Utica', 'Cirta', True, 3, False), ('Cirta', 'Portus Magnus', True, 5, False)]
for x, y, sea, L, peril in ADDED:
    routes.append(dict(a=by_name[x], b=by_name[y], len=L, sea=sea, greekRoad=False, peril=peril, est=False, pts=[], checked=True, added=True))
for i, r in enumerate(routes): r['id'] = i
out = 'globalThis.ROMA_MAP = ' + json.dumps(dict(w=3060, h=2160, nodes=nodes, routes=routes), separators=(',', ':')) + ';\n'
out += 'if (typeof module !== "undefined") module.exports = globalThis.ROMA_MAP;\n'
open(sys.argv[2], 'w').write(out)
print(len(nodes), 'nodes', len(routes), 'routes', sum(r['greekRoad'] for r in routes), 'greek roads')
