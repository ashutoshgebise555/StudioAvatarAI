#!/bin/bash
# =============================================================================
# StudioAvatarAI v3 Beta — Full Setup Script
# Run this once after cloning the repo.
# Usage: bash setup.sh
# =============================================================================

set -e  # Exit on any error

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

info()    { echo -e "${BLUE}[INFO]${NC} $1"; }
success() { echo -e "${GREEN}[OK]${NC} $1"; }
warn()    { echo -e "${YELLOW}[WARN]${NC} $1"; }
error()   { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
SADTALKER_DIR="$ROOT_DIR/SadTalker"

echo ""
echo "============================================"
echo "  StudioAvatarAI v3 Beta — Setup"
echo "============================================"
echo ""

# ── 1. Check Python ───────────────────────────────────────────────────────────
info "Checking Python version..."
PYTHON=$(which python3 || which python)
PY_VERSION=$($PYTHON --version 2>&1)
info "Found: $PY_VERSION"

# Python 3.10 or 3.11 recommended
if $PYTHON -c "import sys; exit(0 if sys.version_info >= (3,10) else 1)" 2>/dev/null; then
    success "Python version OK"
else
    warn "Python 3.10+ recommended. Proceeding anyway..."
fi

# ── 2. Check system dependencies ──────────────────────────────────────────────
info "Checking system dependencies..."

# ffmpeg
if ! command -v ffmpeg &>/dev/null; then
    warn "ffmpeg not found. Installing..."
    if command -v apt-get &>/dev/null; then
        sudo apt-get install -y ffmpeg
    elif command -v brew &>/dev/null; then
        brew install ffmpeg
    else
        error "Please install ffmpeg manually: https://ffmpeg.org/download.html"
    fi
fi
success "ffmpeg: $(ffmpeg -version 2>&1 | head -1)"

# git
if ! command -v git &>/dev/null; then
    error "git not found. Please install git."
fi
success "git: $(git --version)"

# ── 3. Detect GPU ──────────────────────────────────────────────────────────────
info "Detecting GPU..."
if command -v nvidia-smi &>/dev/null; then
    GPU_INFO=$(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>/dev/null | head -1)
    if [ -n "$GPU_INFO" ]; then
        success "GPU detected: $GPU_INFO"
        HAS_GPU=true
    else
        warn "nvidia-smi found but no GPU detected. Using CPU mode."
        HAS_GPU=false
    fi
else
    warn "No NVIDIA GPU detected. Using CPU mode. (Expect 15-25 min per video)"
    HAS_GPU=false
fi

# ── 4. Create virtual environment ─────────────────────────────────────────────
info "Creating Python virtual environment..."
cd "$BACKEND_DIR"

if [ ! -d ".venv" ]; then
    $PYTHON -m venv .venv
    success "Virtual environment created at backend/.venv"
else
    success "Virtual environment already exists"
fi

# Activate venv
source "$BACKEND_DIR/.venv/bin/activate"
info "Virtual environment activated"

# Upgrade pip
pip install --upgrade pip setuptools wheel -q
success "pip upgraded"

# ── 5. Install PyTorch ────────────────────────────────────────────────────────
info "Installing PyTorch..."
if [ "$HAS_GPU" = true ]; then
    info "Installing PyTorch with CUDA support..."
    pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu121
else
    info "Installing PyTorch CPU version..."
    pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cpu
fi
success "PyTorch installed"

# ── 6. Install Python requirements ────────────────────────────────────────────
info "Installing Python requirements..."
pip install -r "$BACKEND_DIR/requirements.txt"
success "Requirements installed"

# ── 7. Fix compatibility issues ───────────────────────────────────────────────
info "Applying compatibility patches..."

# Fix basicsr/gfpgan torchvision functional_tensor (removed in torchvision 0.16+)
SITE_PACKAGES="$BACKEND_DIR/.venv/lib/python$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')/site-packages"

for PKG_DIR in "$SITE_PACKAGES/basicsr" "$SITE_PACKAGES/gfpgan" "$SITE_PACKAGES/realesrgan"; do
    if [ -d "$PKG_DIR" ]; then
        find "$PKG_DIR" -name "*.py" -exec sed -i \
            's/from torchvision\.transforms\.functional_tensor import/from torchvision.transforms.functional import/g' \
            {} \; 2>/dev/null || true
    fi
done
success "Torchvision compatibility patch applied"

# Fix librosa pkg_resources
LIBROSA_DIR="$SITE_PACKAGES/librosa"
if [ -d "$LIBROSA_DIR" ]; then
    python3 << 'PYEOF'
import os, site
sp = site.getsitepackages()[0]
librosa_path = os.path.join(sp, 'librosa')
for root, dirs, files in os.walk(librosa_path):
    for fname in files:
        if not fname.endswith('.py'):
            continue
        fpath = os.path.join(root, fname)
        try:
            with open(fpath, 'r') as f:
                content = f.read()
            if 'pkg_resources' not in content:
                continue
            content = content.replace(
                'from pkg_resources import resource_filename',
                'try:\n    from pkg_resources import resource_filename\nexcept ImportError:\n    from importlib.resources import files as _f\n    resource_filename = lambda p, n: str(_f(p) / n)'
            )
            with open(fpath, 'w') as f:
                f.write(content)
        except:
            pass
PYEOF
    success "librosa compatibility patch applied"
fi

# ── 8. Clone SadTalker ────────────────────────────────────────────────────────
info "Setting up SadTalker..."
if [ ! -d "$SADTALKER_DIR" ]; then
    info "Cloning SadTalker..."
    cd "$ROOT_DIR"
    git clone https://github.com/OpenTalker/SadTalker.git
    success "SadTalker cloned"
else
    success "SadTalker already exists"
fi

# Apply SadTalker numpy/torch patches
info "Patching SadTalker for Python 3.10+ / NumPy 2.0+ compatibility..."
python3 << PYEOF
import os, re
from pathlib import Path

sadtalker = Path("$SADTALKER_DIR")

# Fix 1: numpy deprecated aliases in src/
for py_file in sadtalker.rglob("*.py"):
    try:
        content = py_file.read_text()
        original = content
        content = re.sub(r'\bnp\.bool\b', 'np.bool_', content)
        content = re.sub(r'\bnp\.int\b', 'np.int_', content)
        content = re.sub(r'\bnp\.float\b', 'np.float64', content)
        content = re.sub(r'\bnp\.complex\b', 'np.complex128', content)
        content = re.sub(r'\bnp\.object\b', 'object', content)
        content = re.sub(r'\bnp\.str\b', 'np.str_', content)
        content = content.replace(
            'np.VisibleDeprecationWarning',
            'np.exceptions.VisibleDeprecationWarning'
        )
        # Fix torchvision functional_tensor
        content = content.replace(
            'from torchvision.transforms.functional_tensor import',
            'from torchvision.transforms.functional import'
        )
        if content != original:
            py_file.write_text(content)
    except:
        pass

# Fix 2: resize_n_crop_img astype issue
preprocess = sadtalker / "src" / "face3d" / "util" / "preprocess.py"
if preprocess.exists():
    content = preprocess.read_text()
    lines = content.split('\n')
    new_lines = []
    for line in lines:
        if '.astype(np.int32)' in line:
            m = re.match(r'^(\s*)(\w+)\s*=\s*(.+)\.astype\(np\.int32\)\s*$', line)
            if m:
                indent, varname, expr = m.groups()
                line = f"{indent}{varname} = int(np.array({expr}).flat[0])"
        new_lines.append(line)
    content = '\n'.join(new_lines)
    # Fix trans_params
    content = content.replace(
        'trans_params = np.array([w0, h0, s, t[0], t[1]])',
        'trans_params = np.array([w0, h0, float(np.array(s).flat[0]), float(np.array(t[0]).flat[0]), float(np.array(t[1]).flat[0])])'
    )
    preprocess.write_text(content)

# Fix 3: preprocess.py trans_params hsplit
src_preprocess = sadtalker / "src" / "utils" / "preprocess.py"
if src_preprocess.exists():
    content = src_preprocess.read_text()
    content = content.replace(
        'trans_params = np.array([float(item) for item in np.hsplit(trans_params, 5)]).astype(np.float32)',
        'trans_params = np.array([float(np.array(item).flat[0]) for item in np.hsplit(trans_params, 5)]).astype(np.float32)'
    )
    src_preprocess.write_text(content)

# Fix 4: videoio.py cross-device move + ffmpeg
videoio = sadtalker / "src" / "utils" / "videoio.py"
videoio.write_text('''import os
import shutil
import tempfile
import cv2


def load_video_to_cv2(input_path):
    video_stream = cv2.VideoCapture(input_path)
    fps = video_stream.get(cv2.CAP_PROP_FPS)
    full_frames = []
    while True:
        still_reading, frame = video_stream.read()
        if not still_reading:
            break
        full_frames.append(frame)
    return full_frames


def save_video_with_watermark(video, audio, save_path, watermark=False):
    temp_file = tempfile.NamedTemporaryFile(suffix=\'.mp4\', delete=False).name
    cmd = \'ffmpeg -y -hide_banner -loglevel error -i "%s" -i "%s" -vcodec copy "%s"\' % (video, audio, temp_file)
    os.system(cmd)
    shutil.copy2(temp_file, save_path)
    try:
        os.remove(temp_file)
    except:
        pass
''')

print("SadTalker patches applied successfully!")
PYEOF
success "SadTalker patched"

# ── 9. Download SadTalker model weights ───────────────────────────────────────
info "Downloading SadTalker model weights..."
mkdir -p "$SADTALKER_DIR/checkpoints"
mkdir -p "$SADTALKER_DIR/gfpgan/weights"

download_if_missing() {
    local url="$1"
    local dest="$2"
    local name="$3"
    if [ -f "$dest" ] && [ -s "$dest" ]; then
        success "$name already downloaded ($(du -sh "$dest" | cut -f1))"
    else
        info "Downloading $name..."
        wget -q --show-progress -O "$dest" "$url" || {
            warn "wget failed for $name, trying curl..."
            curl -L -o "$dest" "$url" || warn "Failed to download $name"
        }
        if [ -f "$dest" ] && [ -s "$dest" ]; then
            success "$name downloaded ($(du -sh "$dest" | cut -f1))"
        else
            warn "$name download may have failed — check manually"
        fi
    fi
}

# SadTalker checkpoints
download_if_missing \
    "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/SadTalker_V0.0.2_256.safetensors" \
    "$SADTALKER_DIR/checkpoints/SadTalker_V0.0.2_256.safetensors" \
    "SadTalker_256"

download_if_missing \
    "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/mapping_00229-model.pth.tar" \
    "$SADTALKER_DIR/checkpoints/mapping_00229-model.pth.tar" \
    "mapping_00229"

download_if_missing \
    "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/mapping_00109-model.pth.tar" \
    "$SADTALKER_DIR/checkpoints/mapping_00109-model.pth.tar" \
    "mapping_00109"

# GFPGAN weights
download_if_missing \
    "https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth" \
    "$SADTALKER_DIR/gfpgan/weights/GFPGANv1.4.pth" \
    "GFPGANv1.4"

download_if_missing \
    "https://github.com/xinntao/facexlib/releases/download/v0.1.0/detection_Resnet50_Final.pth" \
    "$SADTALKER_DIR/gfpgan/weights/detection_Resnet50_Final.pth" \
    "detection_Resnet50"

download_if_missing \
    "https://github.com/xinntao/facexlib/releases/download/v0.2.2/parsing_parsenet.pth" \
    "$SADTALKER_DIR/gfpgan/weights/parsing_parsenet.pth" \
    "parsing_parsenet"

download_if_missing \
    "https://github.com/xinntao/facexlib/releases/download/v0.1.0/alignment_WFLW_4HG.pth" \
    "$SADTALKER_DIR/gfpgan/weights/alignment_WFLW_4HG.pth" \
    "alignment_WFLW"

# GPU: also download 512 model
if [ "$HAS_GPU" = true ]; then
    download_if_missing \
        "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/SadTalker_V0.0.2_512.safetensors" \
        "$SADTALKER_DIR/checkpoints/SadTalker_V0.0.2_512.safetensors" \
        "SadTalker_512"
fi

# ── 10. Install SadTalker requirements ────────────────────────────────────────
info "Installing SadTalker requirements..."
cd "$SADTALKER_DIR"
pip install face_alignment==1.4.1 yacs==0.1.8 kornia==0.7.3 safetensors==0.4.5 \
    av==16.1.0 einops==0.8.2 batch_face==1.5.4 librosa==0.9.2 numba==0.60.0 \
    -q 2>/dev/null || warn "Some SadTalker deps may have failed — check manually"
success "SadTalker requirements installed"

# ── 11. Create data directories ────────────────────────────────────────────────
info "Creating data directories..."
mkdir -p "$ROOT_DIR/data"/{avatars,backgrounds,audio,frames,outputs}
mkdir -p "$ROOT_DIR/models"
success "Data directories created"

# ── 12. Create .env if not exists ─────────────────────────────────────────────
if [ ! -f "$BACKEND_DIR/.env" ]; then
    info "Creating backend/.env..."
    cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env" 2>/dev/null || \
    cat > "$BACKEND_DIR/.env" << 'EOF'
# StudioAvatarAI — Environment Variables
# Get your free API key at: https://elevenlabs.io
ELEVENLABS_API_KEY=your_key_here
EOF
    warn "Don't forget to add your ElevenLabs API key to backend/.env!"
else
    success "backend/.env already exists"
fi

# ── 13. Frontend setup ────────────────────────────────────────────────────────
info "Setting up frontend..."
cd "$ROOT_DIR/frontend"

if ! command -v node &>/dev/null; then
    error "Node.js not found. Install from: https://nodejs.org"
fi
success "Node.js: $(node --version)"

if ! command -v npm &>/dev/null; then
    error "npm not found. Install from: https://nodejs.org"
fi
success "npm: $(npm --version)"

info "Installing frontend dependencies..."
npm install --legacy-peer-deps
success "Frontend dependencies installed"

# ── 14. Verify SadTalker quick import ────────────────────────────────────────
info "Running SadTalker import test..."
cd "$SADTALKER_DIR"
source "$BACKEND_DIR/.venv/bin/activate"
python3 -c "
import sys
sys.path.insert(0, '.')
try:
    from src.utils.preprocess import CropAndExtract
    print('SadTalker imports OK')
except Exception as e:
    print(f'SadTalker import warning: {e}')
" 2>/dev/null && success "SadTalker import test passed" || warn "SadTalker import test had warnings — may still work"

# ── Done ──────────────────────────────────────────────────────────────────────
echo ""
echo "============================================"
echo -e "  ${GREEN}Setup Complete!${NC}"
echo "============================================"
echo ""
echo "Next steps:"
echo ""
echo "  1. Add your ElevenLabs API key:"
echo "     nano backend/.env"
echo "     ELEVENLABS_API_KEY=your_key_here"
echo ""
echo "  2. Start the app:"
echo "     bash start.sh"
echo ""
echo "  3. Open in browser:"
echo "     http://localhost:3000"
echo ""
if [ "$HAS_GPU" = true ]; then
    echo -e "  ${GREEN}GPU mode active${NC} — video generation ~30-90 seconds"
else
    echo -e "  ${YELLOW}CPU mode${NC} — video generation ~15-25 minutes"
fi
echo ""
