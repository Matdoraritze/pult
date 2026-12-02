"""Whisper ASR with word timestamps, processed in short silence-split segments (low memory).
usage: asr.py out.json wav [wav...]"""
import sys, json, gc, torch, numpy as np, soundfile as sf
from math import gcd
from scipy.signal import resample_poly
from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor, pipeline
torch.set_num_threads(4)
import os
M = os.environ.get('SCRATCH', '.') + '/models/whisper-turbo'
model = AutoModelForSpeechSeq2Seq.from_pretrained(M, torch_dtype=torch.float32, low_cpu_mem_usage=True)
proc = AutoProcessor.from_pretrained(M)
asr = pipeline('automatic-speech-recognition', model=model, tokenizer=proc.tokenizer, feature_extractor=proc.feature_extractor, device='cpu')
def segments(x, sr, maxlen=9.0):
    fr = int(.01 * sr); n = len(x) // fr
    db = 20 * np.log10(np.array([np.sqrt(np.mean(x[i * fr:(i + 1) * fr] ** 2)) + 1e-9 for i in range(n)]))
    db -= db.max(); sil = db < -38
    cuts = [0]; last = 0
    i = 0
    while i < n:
        if sil[i]:
            j = i
            while j < n and sil[j]: j += 1
            mid = (i + j) // 2
            if (j - i) >= 8 and (mid - last) * .01 >= 3.0: cuts.append(mid); last = mid
            i = j
        else:
            if (i - last) * .01 > maxlen: cuts.append(i); last = i
            i += 1
    cuts.append(n)
    return [(cuts[k] * fr, cuts[k + 1] * fr) for k in range(len(cuts) - 1) if cuts[k + 1] > cuts[k]]
res = {}
for f in sys.argv[2:]:
    x, sr = sf.read(f); x = x.mean(1) if x.ndim > 1 else x
    g = gcd(sr, 16000); x16 = resample_poly(x, 16000 // g, sr // g).astype(np.float32)
    words, text = [], []
    for a, b in segments(x16, 16000):
        seg = x16[a:b]
        if len(seg) < 1600: continue
        with torch.inference_mode():
            out = asr(seg.copy(), return_timestamps='word', generate_kwargs={'language': 'german', 'task': 'transcribe'})
        off = a / 16000
        for c in out['chunks']:
            s0, s1 = c['timestamp']; words.append((c['text'].strip(), round(off + (s0 or 0), 3), round(off + (s1 if s1 is not None else (s0 or 0) + .2), 3)))
        text.append(out['text'].strip()); gc.collect()
    res[f] = {'text': ' '.join(text), 'words': words, 'dur': len(x) / sr}
    print('==', f.split('/')[-1], round(len(x) / sr, 2), 's\n  ', ' '.join(text), flush=True)
json.dump(res, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)

