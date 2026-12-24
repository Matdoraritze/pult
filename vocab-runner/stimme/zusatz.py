# Schritt 2a → liste_x.json
# Zusammenziehungen (I'm, don't …) und ein paar Wörter mit Bindestrich oder Apostroph
import json
L=json.load(open('liste.json')); da={w.lower() for w in L['woerter']}
out=[]
def add(w):
    if w.lower() not in da and w not in out: out.append(w)
for w in "I'm|you're|he's|she's|it's|we're|they're|I've|you've|we've|they've|I'll|you'll|he'll|she'll|it'll|we'll|they'll|I'd|you'd|he'd|she'd|we'd|they'd|isn't|aren't|wasn't|weren't|don't|doesn't|didn't|haven't|hasn't|hadn't|won't|wouldn't|can't|couldn't|shouldn't|mustn't|needn't|let's|that's|what's|who's|there's|here's|where's|o'clock|mother-in-law|father-in-law|brother-in-law|sister-in-law".split('|'): add(w)
json.dump({'woerter':out,'gross':[]},open('liste_x.json','w')); print(len(out))
