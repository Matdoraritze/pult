set -x
SCRATCH=${SCRATCH:-$PWD}
cd ${SCRATCH}
export UV_HTTP_TIMEOUT=600 HF_HUB_DISABLE_XET=1
uv venv -q -p /usr/local/bin/python3 qwen-venv
uv pip install -p qwen-venv/bin/python --index-url https://download.pytorch.org/whl/cpu --extra-index-url https://pypi.org/simple torch torchaudio qwen-tts huggingface_hub soundfile transformers accelerate && echo QWEN_INSTALL_OK || (uv pip install -p qwen-venv/bin/python torch torchaudio qwen-tts huggingface_hub soundfile && echo QWEN_INSTALL_OK2)
qwen-venv/bin/python -c "
from huggingface_hub import snapshot_download
for r in ['Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign','Qwen/Qwen3-TTS-Tokenizer-12Hz']:
    print(snapshot_download(r, local_dir='${SCRATCH}/models/'+r.split('/')[1]))
print(snapshot_download('openai/whisper-large-v3-turbo', local_dir='${SCRATCH}/models/whisper-turbo', allow_patterns=['*.json','*.safetensors','*.txt','*.model']))
" && echo QWEN_DL_OK
uv venv -q -p /usr/local/bin/python3 tools-venv && uv pip install -q -p tools-venv/bin/python numpy scipy soundfile pyloudnorm matplotlib pillow && echo TOOLS_OK
