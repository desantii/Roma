"""Extract cities and routes from ROMA_Map.pdf into a draft JSON graph."""
import json, math, sys, pdfplumber

pdf = pdfplumber.open(sys.argv[1]); p = pdf.page = pdf.pages[0]
BLACK = '(0.0, 0.0, 0.0, 1.0)'

def center(o): return ((o['x0']+o['x1'])/2, (o['top']+o['bottom'])/2)

# city dots and capital stars
dots = []
for o in p.curves:
    w, h = o['x1']-o['x0'], o['bottom']-o['top']
    if o.get('fill') and str(o.get('non_stroking_color')) == BLACK and (6 <= w <= 13 and 6 <= h <= 13 or 25 <= w <= 32):
        c = center(o)
        if not any(math.dist(c, d[0]) < 6 for d in dots):
            dots.append((c, w > 20))

words = p.extract_words(extra_attrs=['size'])
nums = [w for w in words if w['text'].isdigit() and not (w['x0'] > 2300 and w['top'] < 430)]
labels = [w for w in words if not w['text'].isdigit()]
# merge multiword labels on same line
names = []
for w in labels:
    if names and abs(names[-1]['top']-w['top']) < 3 and 0 <= w['x0']-names[-1]['x1'] < 15:
        names[-1] = dict(names[-1], text=names[-1]['text']+' '+w['text'], x1=w['x1'])
    else:
        names.append(dict(w))
REGION = {'GERMANIA','GALlIA','ROMA','Italia','grecia','hispania','carthago','aegyptus','galatia','Pannonia','Sicilia','Mare cantabricum','pontus euxinus','Mare Internum','vertere','britannia','(expansion)'}
names = [n for n in names if n['text'] not in REGION or n['text']=='ROMA' and n['top']>900]

cities = []
for (c, cap) in dots:
    best = min(names, key=lambda n: math.dist(c, ((n['x0']+n['x1'])/2, (n['top']+n['bottom'])/2)))
    d = math.dist(c, ((best['x0']+best['x1'])/2, (best['top']+best['bottom'])/2))
    cities.append({'name': best['text'] if d < 90 else None, 'x': round(c[0]), 'y': round(c[1]), 'capital': cap, 'd': round(d)})

routes = []
for o in p.curves + p.lines:
    if not o.get('dash'): continue
    pts = o['pts']
    routes.append({'pts': [[round(x), round(y)] for x, y in pts], 'dash': o['dash'][0][:2], 'lw': o.get('linewidth'),
                   'color': str(o.get('stroking_color'))})
json.dump({'cities': cities, 'routes': routes, 'nums': [[round((n['x0']+n['x1'])/2), round((n['top']+n['bottom'])/2), int(n['text'])] for n in nums]},
          open(sys.argv[2], 'w'), indent=1)
print(len(cities), 'cities', len(routes), 'routes', len(nums), 'numbers')
for c in sorted(cities, key=lambda c: c['d'], reverse=True)[:12]: print(c)
