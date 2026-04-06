"""
StudioAvatarAI v3 Beta — Configuration
"""
from pathlib import Path

BASE_DIR   = Path(__file__).parent.parent
DATA_DIR   = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"

AVATARS_DIR     = DATA_DIR / "avatars"
BACKGROUNDS_DIR = DATA_DIR / "backgrounds"
INPUTS_DIR      = DATA_DIR / "inputs"
FRAMES_DIR      = DATA_DIR / "frames"
AUDIO_DIR       = DATA_DIR / "audio"
OUTPUTS_DIR     = DATA_DIR / "outputs"

for _d in [AVATARS_DIR, BACKGROUNDS_DIR, INPUTS_DIR,
           FRAMES_DIR, AUDIO_DIR, OUTPUTS_DIR, MODELS_DIR]:
    _d.mkdir(parents=True, exist_ok=True)

VIDEO_FPS     = 25
VIDEO_WIDTH   = 1280
VIDEO_HEIGHT  = 720

AVAILABLE_VOICES = {
    # Male voices
    "shubh":   "Shubh - Default male voice",
    "amit":    "Amit - Male",
    "rahul":   "Rahul - Male",
    "rohan":   "Rohan - Male",
    "kabir":   "Kabir - Male",
    "anand":   "Anand - Male",
    "tarun":   "Tarun - Male",
    "vijay":   "Vijay - Male",
    
    # Female voices
    "ritu":    "Ritu - Female",
    "priya":   "Priya - Female",
    "neha":    "Neha - Female",
    "pooja":   "Pooja - Female",
    "simran":  "Simran - Female",
    "kavya":   "Kavya - Female",
    "ishita":  "Ishita - Female",
    "shreya":  "Shreya - Female",
    "roopa":   "Roopa - Female",
    "tanya":   "Tanya - Female",
    "shruti":  "Shruti - Female",
}
DEFAULT_VOICE = "shubh"

CHROMA_KEY_HSV_LOWER = (35, 50, 50)
CHROMA_KEY_HSV_UPPER = (85, 255, 255)
