import json, sys
from PIL import Image, ImageDraw
g = json.load(open(sys.argv[1])); im = Image.open(sys.argv[2]).convert('RGB')
sc = im.width / 3060
im = Image.blend(im, Image.new('RGB', im.size, 'white'), 0.55); d = ImageDraw.Draw(im)
N = g['nodes']
for i, r in enumerate(g['routes']):
    pts = [(N[r['a']]['x'], N[r['a']]['y'])] + [tuple(p) for p in r['pts']] + [(N[r['b']]['x'], N[r['b']]['y'])]
    col = 'blue' if r['sea'] else ('black' if r['len'] else 'red')
    if r['sea'] and not r['len']: col = 'magenta'
    d.line([(x*sc, y*sc) for x, y in pts], fill=col, width=3 if r['road'] else 2)
    mx, my = pts[len(pts)//2]
    d.text((mx*sc+3, my*sc), f"{r['len'] or '?'}", fill='darkgreen' if r['len'] else 'red')
for n in N:
    d.ellipse([n['x']*sc-4, n['y']*sc-4, n['x']*sc+4, n['y']*sc+4], fill='orange' if n['city'] is None else 'black')
for c in g['cities']: d.text((c['x']*sc+5, c['y']*sc-12), c['name'] or '??', fill='black')
im.save(sys.argv[3])
