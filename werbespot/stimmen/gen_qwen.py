import sys, time, json, torch, soundfile as sf, numpy as np
torch.set_num_threads(4)
from qwen_tts import Qwen3TTSModel
import os
S = os.environ.get('SCRATCH', '.')
t0 = time.time()
m = Qwen3TTSModel.from_pretrained(S + '/models/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32, attn_implementation='sdpa')
print('load', round(time.time() - t0, 1), flush=True)
jobs = json.load(open(sys.argv[1]))
for j in jobs:
    torch.manual_seed(j.get('seed', 0))
    t0 = time.time()
    wavs, sr = m.generate_voice_design(text=j['texts'], instruct=j['instruct'], language='German',
                                      temperature=j.get('temp', 0.8), top_k=j.get('top_k', 40), repetition_penalty=1.05,
                                      subtalker_temperature=j.get('stemp', 0.8))
    for k, w in enumerate(wavs):
        fn = f"{S}/vo/{j['name']}_{k}.wav"; sf.write(fn, w, sr)
        print(j['name'], k, 'dur', round(len(w) / sr, 2), 'gen', round(time.time() - t0, 1), fn, flush=True)
