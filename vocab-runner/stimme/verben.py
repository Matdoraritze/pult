# Schritt 2b: ergänzt liste_x.json
# Verben mit „to“ am Stück: erkannt daran, dass -ing und -ed (oder eine unregelmäßige Form) gebräuchlich sind
import json, re
from wordfreq import zipf_frequency as z
L=json.load(open('liste.json')); W=L['woerter']; da={w.lower() for w in W}
X=json.load(open('liste_x.json'))
unreg=set('be have do say go get make know think take see come give find tell feel leave put mean keep let begin show hear run hold bring write sit stand lose pay meet set learn lead understand speak read spend grow win teach buy send build fall cut sell drive break wear eat hurt choose draw throw catch fight fly sing swim ride rise steal shake hide forget forgive blow bite dig drink feed freeze hang hit lay lend lie light ring seek shine shoot shut sink sleep slide spread steal stick strike swear sweep swing tear wake weave weep wind burn dream spell spill spoil bend bet bleed breed burst cast cling creep deal grind kneel leap quit rid shrink split spit sting stink stride tread undergo overcome become withdraw upset mistake overtake'.split())
def formen(w):
    v='aeiou'
    if w.endswith('ie'): return w[:-2]+'ying', w+'d'
    if w.endswith('e') and not w.endswith(('ee','oe','ye')): return w[:-1]+'ing', w+'d'
    if w.endswith('y') and w[-2] not in v: return w+'ing', w[:-1]+'ied'
    a=(w+'ing',w+'ed')
    if len(w)>2 and w[-1] not in v+'wxy' and w[-2] in v and w[-3] not in v:
        b=(w+w[-1]+'ing',w+w[-1]+'ed')
        if z(b[0],'en')>z(a[0],'en'): return b
    return a
c=[]
for w in W:
    if not re.fullmatch('[a-z]{2,}',w) or 'to '+w in da: continue
    i,e=formen(w); zi,ze=z(i,'en'),z(e,'en')
    if w in unreg: c.append((9,w))
    elif zi>2.55 and ze>2.45 and not w.endswith(('ing','ed')): c.append((zi+ze+.3*z(w,'en'),w))
c.sort(key=lambda t:-t[0]); c=['to '+w for _,w in c[:1500]]
print(len(c), c[150:175], c[700:720], c[-25:])
X['woerter']=[w for w in X['woerter'] if not w.startswith('to ')]+c; json.dump(X,open('liste_x.json','w')); print(len(X['woerter']))
