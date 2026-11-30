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
# Corrections checked by eye against the board (ROMA_Map.pdf and the designer's close-ups).
# Value: length, or (length, peril). Unnamed sea junctions are J<node id>.
OVERRIDES = {
    ('Utica', 'Portus Magnus', True): (8, False), ('Cirta', 'Portus Magnus', False): 7, ('Portus Magnus', 'Tingi', False): 7,
    ('Carthago', 'Girba', False): 6, ('Carthago', 'Girba', True): 4, ('Carthago Nova', 'Valentia', True): 4,
    ('Carthago Nova', 'Gades', True): 5,
    # from the designer's close-ups (same map version as ROMA_Map.pdf)
    ('Narbo', 'Massilia', True): 3, ('Genua', 'Massilia', False): 4, ('Caralis', 'Massilia', True): (6, True),
    ('Narona', 'Dyrrhachium', False): 5, ('Thessalonice', 'Byzantium', False): 4, ('Nicaea', 'Byzantium', False): 2,
    ('Nicaea', 'Attalia', False): 4, ('Antiochia', 'Attalia', True): (5, True), ('Rhodus', 'Attalia', True): 3,
    ('Rhodus', 'Miletus', True): 3, ('Pergamun', 'Ephesus', True): 3,
    ('Cyrene', 'Paraetonium', False): 6, ('Cyrene', 'Paraetonium', True): 4, ('Paraetonium', 'Alexandria', False): 6,
    ('Paraetonium', 'Alexandria', True): 5, ('Cyrene', 'Berenice', True): 2, ('Cyrene', 'Syracusae', True): (8, True),
    ('Cnossus', 'Alexandria', True): (7, True), ('Salamis', 'Rhodus', True): (6, True),
    ('Thessalonice', 'J100', True): (7, False), ('Demetria', 'J100', True): (6, False), ('Athenae', 'J101', True): (7, False),
}
nm = lambda i: nodes[i]['name'] or f'J{i}'
for r in routes:
    for (x, y, sea), v in OVERRIDES.items():
        if sea == r['sea'] and {nm(r['a']), nm(r['b'])} == {x, y}:
            L, peril = (v if isinstance(v, tuple) else (v, None))
            r['len'] = L; r['est'] = False; r['checked'] = True
            if peril is not None: r['peril'] = peril
missing = [k for k in OVERRIDES if not any(r.get('checked') and r['sea'] == k[2] and {nm(r['a']), nm(r['b'])} == {k[0], k[1]} for r in routes)]
assert not missing, missing
for i, r in enumerate(routes): r['id'] = i
out = 'globalThis.ROMA_MAP = ' + json.dumps(dict(w=3060, h=2160, nodes=nodes, routes=routes), separators=(',', ':')) + ';\n'
out += 'if (typeof module !== "undefined") module.exports = globalThis.ROMA_MAP;\n'
open(sys.argv[2], 'w').write(out)
print(len(nodes), 'nodes', len(routes), 'routes', sum(r['greekRoad'] for r in routes), 'greek roads')
