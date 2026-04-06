import os
import requests
from pathlib import Path

checkpoints_dir = Path("./checkpoints")
gfpgan_dir = Path("./gfpgan/weights")

checkpoints_dir.mkdir(exist_ok=True)
gfpgan_dir.mkdir(parents=True, exist_ok=True)

checkpoints = {
    "SadTalker_V0.0.2_256.safetensors": "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/SadTalker_V0.0.2_256.safetensors",
    "mapping_00229-model.pth.tar": "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/mapping_00229-model.pth.tar",
    "mapping_00109-model.pth.tar": "https://github.com/OpenTalker/SadTalker/releases/download/v0.0.2-rc/mapping_00109-model.pth.tar",
}

gfpgan_weights = {
    "GFPGANv1.4.pth": "https://github.com/TencentARC/GFPGAN/releases/download/v1.3.0/GFPGANv1.4.pth",
    "detection_Resnet50_Final.pth": "https://github.com/xinntao/facexlib/releases/download/v0.1.0/detection_Resnet50_Final.pth",
    "parsing_parsenet.pth": "https://github.com/xinntao/facexlib/releases/download/v0.2.2/parsing_parsenet.pth",
    "alignment_WFLW_4HG.pth": "https://github.com/xinntao/facexlib/releases/download/v0.1.0/alignment_WFLW_4HG.pth",
}

print("Downloading SadTalker checkpoints...")
for name, url in checkpoints.items():
    out = checkpoints_dir / name
    if not out.exists():
        print(f"  {name}")
        r = requests.get(url, stream=True)
        with open(out, 'wb') as f:
            for chunk in r.iter_content(1024*1024):
                f.write(chunk)
    else:
        print(f"  {name} already exists")

print("\nDownloading GFPGAN weights...")
for name, url in gfpgan_weights.items():
    out = gfpgan_dir / name
    if not out.exists():
        print(f"  {name}")
        r = requests.get(url, stream=True)
        with open(out, 'wb') as f:
            for chunk in r.iter_content(1024*1024):
                f.write(chunk)
    else:
        print(f"  {name} already exists")

print("\nAll done.")