import json, math, random, copy
f = json.load(open('work/font-readit.json'))
rng = random.Random(5)
def jit(pts, a=0.012):
    out=[]
    for i,(x,y) in enumerate(pts):
        t=i/max(1,len(pts)-1)
        out += [round(x+rng.gauss(0,a*0.3),4), round(y+rng.gauss(0,a*0.3),4), round(0.5+0.15*math.sin(math.pi*t),3)]
    return out
def circle(cx, cy, r, n=18, start=0.3):
    return [(cx+r*math.cos(start+2*math.pi*i/n), cy+r*math.sin(start+2*math.pi*i/n)) for i in range(n+1)]
def arc(cx, cy, rx, ry, a0, a1, n=14):
    return [(cx+rx*math.cos(a0+(a1-a0)*i/n), cy+ry*math.sin(a0+(a1-a0)*i/n)) for i in range(n+1)]
extra = {
  '°': lambda: [jit(circle(0.18,-0.88,0.09))],
  '^': lambda: [jit([(0.02,-0.62),(0.12,-0.8),(0.2,-0.95),(0.3,-0.8),(0.4,-0.62)])],
  '€': lambda: [jit(arc(0.42,-0.5,0.33,0.5,-0.9,0.9*-1+2*math.pi-0.9+0.0)), jit([(0.0,-0.6),(0.45,-0.6)]), jit([(0.0,-0.42),(0.42,-0.42)])],
  '§': lambda: [jit(arc(0.25,-0.78,0.17,0.15,-0.3,math.pi+1.2)+arc(0.25,-0.48,0.17,0.15,-math.pi/2-1.0,math.pi/2)[::-1][:0]+arc(0.25,-0.48,0.17,0.15,-math.pi/2,math.pi/2)+arc(0.25,-0.2,0.17,0.15,-math.pi+0.3, -1.6-math.pi)[::-1][:0]),
               jit(arc(0.25,-0.2,0.17,0.15,math.pi+0.3,-1.2,))],
}
for ch, fn in extra.items():
    f['glyphs'][ch] = [{'s': fn()} for _ in range(3)]
json.dump(f, open('work/font-final.json','w'))
noa = copy.deepcopy(f); avars = noa['glyphs'].pop('a')
json.dump(noa, open('work/font-noa.json','w')); json.dump(avars, open('work/a-variants.json','w'))
print(len(f['glyphs']), len(f['cursive']['glyphs']))
