import re, sys
from PIL import Image, ImageDraw
def load(path):
    src=open(path).read()
    glyphs={}
    for m in re.finditer(r'<glyph\s+([^>]*?)/?>', src):
        a=m.group(1)
        u=re.search(r'unicode="([^"]*)"',a); d=re.search(r'\sd="([^"]*)"',a); adv=re.search(r'horiz-adv-x="([^"]*)"',a)
        if not u: continue
        ch=u.group(1)
        ch=re.sub(r'&#x([0-9a-fA-F]+);',lambda m:chr(int(m.group(1),16)),ch).replace('&amp;','&').replace('&lt;','<').replace('&gt;','>').replace('&quot;','"').replace('&apos;',"'")
        glyphs[ch]=(d.group(1) if d else '', float(adv.group(1)) if adv else 378)
    return glyphs
def strokes(d):
    toks=re.findall(r'[MLCZmlcz]|-?[\d.]+(?:e-?\d+)?',d)
    out=[];cur=None;i=0;cmd=None;pos=(0,0)
    while i<len(toks):
        t=toks[i]
        if t in 'MLCZmlcz': cmd=t;i+=1;continue
        if cmd=='M':
            pos=(float(toks[i]),float(toks[i+1]));i+=2;cur=[pos];out.append(cur);cmd='L'
        elif cmd=='L':
            pos=(float(toks[i]),float(toks[i+1]));i+=2;cur.append(pos)
        elif cmd=='C':
            p=[float(x) for x in toks[i:i+6]];i+=6
            x0,y0=pos
            for k in range(1,9):
                s=k/8
                x=(1-s)**3*x0+3*(1-s)**2*s*p[0]+3*(1-s)*s*s*p[2]+s**3*p[4]
                y=(1-s)**3*y0+3*(1-s)**2*s*p[1]+3*(1-s)*s*s*p[3]+s**3*p[5]
                cur.append((x,y))
            pos=(p[4],p[5])
        else: i+=1
    return out
if __name__=='__main__':
    text="Hallo! Das hier ist meine eigene Handschrift.\nabcdefghijklm nopqrstuvwxyz\nABCDEFGHIJKLM NOPQRSTUVWXYZ 0123456789 äöüß"
    fonts=sys.argv[2:]
    img=Image.new('RGB',(1800,330*len(fonts)),'white');dr=ImageDraw.Draw(img)
    for fi,f in enumerate(fonts):
        g=load(f);sc=0.09
        y0=fi*330+90;dr.text((5,fi*330+5),f,fill='red')
        for li,line in enumerate(text.split('\n')):
            x=20;by=y0+li*90
            for ch in line:
                d,adv=g.get(ch,('',378))
                for s in strokes(d):
                    pts=[(x+px*sc,by-py*sc) for px,py in s]
                    if len(pts)>1: dr.line(pts,fill='#1b2a4a',width=3,joint='curve')
                x+=adv*sc
    img.save(sys.argv[1])
