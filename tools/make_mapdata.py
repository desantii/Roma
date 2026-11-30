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
# Lengths checked by eye against ROMA_Map.pdf where the automatic label match was wrong.
OVERRIDES = {
    ('Utica', 'Portus Magnus', True): 8, ('Cirta', 'Portus Magnus', False): 7, ('Portus Magnus', 'Tingi', False): 7,
    ('Carthago', 'Girba', False): 6, ('Carthago', 'Girba', True): 4, ('Carthago Nova', 'Valentia', True): 4,
    ('Carthago Nova', 'Gades', True): 5,
}
nm = lambda i: nodes[i]['name']
for r in routes:
    for (x, y, sea), L in OVERRIDES.items():
        if sea == r['sea'] and {nm(r['a']), nm(r['b'])} == {x, y}:
            r['len'] = L; r['est'] = False; r['checked'] = True
missing = [k for k in OVERRIDES if not any(r.get('checked') and r['sea'] == k[2] and {nm(r['a']), nm(r['b'])} == {k[0], k[1]} for r in routes)]
assert not missing, missing
for i, r in enumerate(routes): r['id'] = i
out = 'globalThis.ROMA_MAP = ' + json.dumps(dict(w=3060, h=2160, nodes=nodes, routes=routes), separators=(',', ':')) + ';\n'
out += 'if (typeof module !== "undefined") module.exports = globalThis.ROMA_MAP;\n'
open(sys.argv[2], 'w').write(out)
print(len(nodes), 'nodes', len(routes), 'routes', sum(r['greekRoad'] for r in routes), 'greek roads')
