"""Turn raw extracted map data into a city/route graph with segment counts."""
import json, math, sys
raw = json.load(open(sys.argv[1]))
C = raw['cities']
for i, c in enumerate(C):
    c['id'] = i
    if c['name'] == 'Thebae' and c['y'] > 1800: c['name'] = 'Thebae Aegypti'

SNAP = 28
nodes = [dict(x=c['x'], y=c['y'], city=c['id']) for c in C]
def node_for(pt):
    best = min(range(len(nodes)), key=lambda i: math.dist(pt, (nodes[i]['x'], nodes[i]['y'])))
    lim = SNAP if nodes[best]['city'] is not None else 14
    if math.dist(pt, (nodes[best]['x'], nodes[best]['y'])) <= lim: return best
    nodes.append(dict(x=pt[0], y=pt[1], city=None)); return len(nodes)-1

pieces = []
for r in raw['routes']:
    sea = r['color'].startswith('(0.848')
    a, b = node_for(r['pts'][0]), node_for(r['pts'][-1])
    if a == b: continue
    pieces.append(dict(a=a, b=b, sea=sea, pts=r['pts'], road=r['lw'] == 4.0))

# merge chains through non-city junctions of degree 2
from collections import defaultdict
adj = defaultdict(list)
for i, p in enumerate(pieces): adj[p['a']].append(i); adj[p['b']].append(i)
used = set(); routes = []
def walk(start, pi):
    path = [pi]; cur = pieces[pi]['b'] if pieces[pi]['a'] == start else pieces[pi]['a']
    while nodes[cur]['city'] is None and len(adj[cur]) == 2:
        nxt = [q for q in adj[cur] if q not in path]
        if not nxt: break
        q = nxt[0]; path.append(q)
        cur = pieces[q]['b'] if pieces[q]['a'] == cur else pieces[q]['a']
    return path, cur
for n in range(len(nodes)):
    if nodes[n]['city'] is None and len(adj[n]) == 2: continue
    for pi in adj[n]:
        if pi in used: continue
        path, end = walk(n, pi); used.update(path)
        pts = [pt for q in path for pt in pieces[q]['pts']]
        routes.append(dict(a=n, b=end, sea=pieces[pi]['sea'], road=pieces[pi]['road'], pts=pts))

seen = {}
for r in routes:
    k = (min(r['a'], r['b']), max(r['a'], r['b']), r['sea'])
    if k not in seen or r['road']: seen[k] = r
routes = list(seen.values())

def seg_dist(p, a, b):
    ax, ay = a; bx, by = b; px, py = p
    dx, dy = bx-ax, by-ay; L = dx*dx+dy*dy or 1
    t = max(0, min(1, ((px-ax)*dx+(py-ay)*dy)/L))
    return math.dist(p, (ax+t*dx, ay+t*dy))
def route_dist(p, r):
    pts = [(nodes[r['a']]['x'], nodes[r['a']]['y'])] + [tuple(q) for q in r['pts']] + [(nodes[r['b']]['x'], nodes[r['b']]['y'])]
    return min(seg_dist(p, pts[i], pts[i+1]) for i in range(len(pts)-1))
pairs = []
for ni, n in enumerate(raw['nums']):
    for ri, r in enumerate(routes):
        d = route_dist(n[:2], r)
        if d < 60: pairs.append((d, ni, ri))
pairs.sort(); usedN = set()
for d, ni, ri in pairs:
    if ni in usedN or 'len' in routes[ri]: continue
    usedN.add(ni); routes[ri]['len'] = raw['nums'][ni][2]; routes[ri]['labelDist'] = round(d)
def pixlen(r):
    pts = [(nodes[r['a']]['x'], nodes[r['a']]['y'])] + [tuple(q) for q in r['pts']] + [(nodes[r['b']]['x'], nodes[r['b']]['y'])]
    return sum(math.dist(pts[i], pts[i+1]) for i in range(len(pts)-1))
known = [pixlen(r)/r['len'] for r in routes if r.get('len')]
ppseg = sorted(known)[len(known)//2]
for r in routes:
    if not r.get('len'):
        r['len'] = max(1, round(pixlen(r)/ppseg)); r['estimated'] = True
import pdfplumber
pg = pdfplumber.open(sys.argv[3]).pages[0]
for im in pg.images:
    w, h = im['x1']-im['x0'], im['bottom']-im['top']
    if 30 <= w <= 40 and 25 <= h <= 34:
        c = ((im['x0']+im['x1'])/2, (im['top']+im['bottom'])/2)
        r = min((r for r in routes if r['sea']), key=lambda r: route_dist(c, r))
        r['peril'] = True
print('perilous routes', sum(bool(r.get('peril')) for r in routes))
print('px per segment', round(ppseg))
json.dump(dict(cities=C, nodes=nodes, routes=routes), open(sys.argv[2], 'w'), indent=1)
print(len(routes), 'routes;', sum(bool(r.get('estimated')) for r in routes), 'estimated')
