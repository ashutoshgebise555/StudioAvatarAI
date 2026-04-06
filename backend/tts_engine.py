"""
StudioAvatarAI v3 Beta — TTS Engine (Sarvam AI / Bulbul v3)
Uses the correct endpoint and 30+ Indian English voices.
"""
import logging
import os
import base64
import httpx
from pathlib import Path
from typing import Callable

log = logging.getLogger("tts")

# Sarvam Bulbul v3 voices (as per official docs)
SARVAM_VOICES = {
    # Male voices
    "shubh":    "Shubh (Male, default)",
    "aditya":   "Aditya (Male)",
    "rahul":    "Rahul (Male)",
    "rohan":    "Rohan (Male)",
    "amit":     "Amit (Male)",
    "dev":      "Dev (Male)",
    "ratan":    "Ratan (Male)",
    "varun":    "Varun (Male)",
    "manan":    "Manan (Male)",
    "sumit":    "Sumit (Male)",
    "kabir":    "Kabir (Male)",
    "aayan":    "Aayan (Male)",
    "ashutosh": "Ashutosh (Male)",
    "advait":   "Advait (Male)",
    "anand":    "Anand (Male)",
    "tarun":    "Tarun (Male)",
    "sunny":    "Sunny (Male)",
    "mani":     "Mani (Male)",
    "gokul":    "Gokul (Male)",
    "vijay":    "Vijay (Male)",
    "mohit":    "Mohit (Male)",
    "rehan":    "Rehan (Male)",
    "soham":    "Soham (Male)",

    # Female voices
    "ritu":     "Ritu (Female)",
    "priya":    "Priya (Female)",
    "neha":     "Neha (Female)",
    "pooja":    "Pooja (Female)",
    "simran":   "Simran (Female)",
    "kavya":    "Kavya (Female)",
    "ishita":   "Ishita (Female)",
    "shreya":   "Shreya (Female)",
    "roopa":    "Roopa (Female)",
    "amelia":   "Amelia (Female)",
    "sophia":   "Sophia (Female)",
    "tanya":    "Tanya (Female)",
    "shruti":   "Shruti (Female)",
    "suhani":   "Suhani (Female)",
    "kavitha":  "Kavitha (Female)",
    "rupali":   "Rupali (Female)",
}
DEFAULT_VOICE = "shubh"

def _load_env():
    env_file = Path(__file__).parent / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ[k.strip()] = v.strip()

def generate_tts(
    script: str,
    job_id: str,
    voice: str = DEFAULT_VOICE,
    speaking_rate: float = 1.0,
    progress_cb: Callable = lambda p, s: None,
) -> str:
    from config import AUDIO_DIR
    _load_env()

    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError(
            "SARVAM_API_KEY not set. Add it to backend/.env\n"
            "Get your free key at: https://dashboard.sarvam.ai"
        )

    out_path = str(AUDIO_DIR / f"{job_id}.wav")
    progress_cb(0.1, "Synthesising voice with Sarvam AI (Bulbul v3)...")

    if voice not in SARVAM_VOICES:
        voice = DEFAULT_VOICE

    # v3 pace range: 0.5 to 2.0
    pace = max(0.5, min(2.0, speaking_rate))

    # Correct endpoint (no /v1/ prefix)
    url = "https://api.sarvam.ai/text-to-speech"
    headers = {
        "api-subscription-key": api_key,
        "Content-Type": "application/json",
    }
    payload = {
        "text": script,
        "target_language_code": "en-IN",          # Indian English
        "speaker": voice,
        "pace": pace,
        "model": "bulbul:v3",                      # Use v3
        "output_audio_codec": "wav",                # WAV format (base64)
        "speech_sample_rate": 24000,                # Good quality
    }

    log.info("Sarvam TTS: voice=%s, pace=%.2f, model=bulbul:v3", voice, pace)

    try:
        with httpx.Client(timeout=60.0) as client:
            res = client.post(url, json=payload, headers=headers)
    except Exception as e:
        raise RuntimeError(f"HTTP request failed: {e}")

    if res.status_code != 200:
        error_detail = res.text
        try:
            error_json = res.json()
            error_detail = error_json.get("message", error_detail)
        except:
            pass
        raise RuntimeError(
            f"Sarvam API error {res.status_code}: {error_detail}\n"
            "Check your API key and credits at dashboard.sarvam.ai"
        )

    data = res.json()
    # The API returns a list of base64-encoded audio strings
    audio_b64 = data.get("audios", [])[0] if data.get("audios") else None
    if not audio_b64:
        raise RuntimeError("Sarvam API returned no audio data")

    audio_bytes = base64.b64decode(audio_b64)

    with open(out_path, "wb") as f:
        f.write(audio_bytes)

    log.info("Audio saved -> %s (%d bytes)", out_path, len(audio_bytes))
    progress_cb(1.0, "Voice ready ✓")
    return out_path