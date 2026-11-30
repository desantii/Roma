"""Assign each city to a civilization's starting territory by map colour."""
import json, sys, collections
from PIL import Image
g = json.load(open(sys.argv[1])); im = Image.open(sys.argv[2]).convert('RGB')
REF = {'gaul': (32, 104, 58), 'rome': (166, 28, 42), 'greece': (58, 160, 170), 'carthage': (98, 40, 140), 'egypt': (230, 145, 30), 'sea': (172, 222, 245)}
def cls(px): return min(REF, key=lambda k: sum((a-b)**2 for a, b in zip(px, REF[k])))
for c in g['cities']:
    votes = collections.Counter()
    for dx in range(-22, 23, 4):
        for dy in range(-22, 23, 4):
            if dx*dx+dy*dy < 100: continue
            votes[cls(im.getpixel((min(im.width-1,max(0,c['x']+dx)), min(im.height-1,max(0,c['y']+dy)))))] += 1
    votes.pop('sea', None)
    c['territory'] = votes.most_common(1)[0][0] if votes else None
json.dump(g, open(sys.argv[1], 'w'), indent=1)
for t in REF: print(t, sorted(c['name'] for c in g['cities'] if c['territory'] == t))
