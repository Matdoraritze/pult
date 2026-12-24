# Schritt 4b, nach nachlese.py. Aufruf: bau_nachlese.py <Teil> <Teile> liste_n.json n
# Erzeugt alle Wörter, hört sie mit einer Spracherkennung gegen und behält nur, was richtig verstanden wird.
import sys,re,json,time,os,numpy as np,warnings; warnings.filterwarnings('ignore')
from scipy.signal import resample_poly
teil,von=int(sys.argv[1]),int(sys.argv[2])
AUS=sys.argv[4] if len(sys.argv)>4 else 'gut'
from piper import PiperVoice, SynthesisConfig
from kokoro_onnx.tokenizer import Tokenizer
from faster_whisper import WhisperModel
import onnxruntime
L=json.load(open(sys.argv[3] if len(sys.argv)>3 else 'liste.json')); alle=L['woerter']; gross=set(L['gross'])
meine=[(i,w) for i,w in enumerate(alle) if (i//24)%von==teil]
v=PiperVoice.load('en_GB-vctk-medium.onnx'); m=WhisperModel('wh2',device='cpu',compute_type='int8',cpu_threads=2); tk=Tokenizer()
v2=PiperVoice.load('en_GB-cori-high.onnx')
SPK={'p228':90,'p225':107,'p268':66}
SR=22050
def syn(w,spk,ls,ns):
    t=w[0].upper()+w[1:]
    a=np.concatenate([c.audio_float_array for c in (v2 if spk=='cori' else v).synthesize(t+'.',SynthesisConfig(speaker_id=SPK.get(spk),length_scale=ls,noise_scale=ns,noise_w_scale=ns))])
    h=220; e=np.array([np.sqrt((a[i:i+h]**2).mean()) for i in range(0,len(a)-h,h)]); q=np.where(e>max(e.max()*.012,.0012))[0]
    a=a[max(0,q[0]*h-int(.025*SR)):min(len(a),(q[-1]+1)*h+int(.05*SR))].copy()
    f=int(.008*SR); a[:f]*=np.linspace(0,1,f); f=int(.03*SR); a[-f:]*=np.linspace(1,0,f)
    # gleiche Lautheit: Mittel der lauten Abschnitte
    e=np.array([np.sqrt((a[i:i+h]**2).mean()) for i in range(0,len(a)-h,h)]); r=np.sqrt((e[e>e.max()*.3]**2).mean())
    a*=.16/r; p=np.abs(a).max()
    if p>.95: a=np.tanh(a/p*1.25)/np.tanh(1.25)*.95
    return a.astype('float32')
# Die Erkennung schreibt Zahlen gern als Ziffern
ZAHL={'6':'six','18':'eighteen','19':'nineteen','70':'seventy','80':'eighty','90':'ninety','6th':'sixth'}
norm=lambda s: re.sub(r"[^a-z' ]",' ',re.sub(r'\d+(th)?',lambda m: ZAHL.get(m[0],m[0]),s.lower())).strip()
cache={}
def ph(s):
    s=norm(s)
    if s not in cache:
        x=tk.phonemize(s,'en-gb'); cache[s]=re.sub(r'[ˈˌ.ː ]','',x)
    return cache[s]
def gleich(w,h):
    w,h=norm(w),norm(h)
    return w==h or w.replace(' ','')==h.replace(' ','').replace('-','') or ph(w)==ph(h)
def hoeren(gruppe):
    x=[np.zeros(6000)]
    for w,a in gruppe: x+=[resample_poly(a,320,441),np.zeros(14000)]
    s,_=m.transcribe(np.concatenate(x).astype('float32'),beam_size=3,language='en',initial_prompt='Apple. House. To go. Yellow. To swim. Garden.',condition_on_previous_text=False,without_timestamps=True)
    h=[y.strip() for y in re.split(r'[.,!?;]+',''.join(y.text for y in s)) if y.strip()]
    if len(h)==len(gruppe): return [gleich(w,y) for (w,_),y in zip(gruppe,h)]
    return [any(gleich(w,y) for y in h) for w,_ in gruppe]
gut={}; wer={}; offen=meine; t=time.time()
for runde,(spk,ls,ns) in enumerate([('p228',1.4,.1),('cori',1.2,.3),('p228',1.0,.45),('cori',1.4,.15),('cori',1.1,.6),('p268',1.2,.3),('cori',1.5,.35),('p228',1.35,.6)]):
    rest=[]; n=4
    for g in range(0,len(offen),n):
        G=offen[g:g+n]; A=[(w,syn(w,spk,ls,ns)) for _,w in G]
        for (i,w),(_,a),ok in zip(G,A,hoeren(A)):
            if ok: gut[i]=a; wer[spk]=wer.get(spk,0)+1
            else: rest.append((i,w))
        if g//n%25==0: print(f'Teil {teil} Runde {runde}: {g+len(G)}/{len(offen)}, gut {len(gut)}, {time.time()-t:.0f}s',flush=True)
    offen=rest
np.savez(f'{AUS}_{teil}.npz',**{str(i):a for i,a in gut.items()}); json.dump([w for _,w in offen],open(f'{AUS}rest_{teil}.json','w'))
print('FERTIG',wer,teil,len(gut),'gut',len(offen),'nicht',flush=True)
