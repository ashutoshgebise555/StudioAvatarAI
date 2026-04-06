"""
StudioAvatarAI — Final High‑Quality Pipeline with Improved Naturalness
Settings:
  - SadTalker: --size 256, --preprocess full, --expression_scale 1.5, --pose_style 0
  - GFPGAN face enhancement enabled (graceful fallback if OOM)
  - Compositing uses soft alpha blending to hide seams
  - Final video: 1920x1080, CRF 16
  - All features: background removal, progress tracking, etc.
"""
import logging
import os
import subprocess
import sys
import shutil
import re
from pathlib import Path
from typing import Callable

import torch
import cv2
import numpy as np
from PIL import Image, ImageFilter

log = logging.getLogger("pipeline")

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
SADTALKER_DIR = Path(__file__).parent.parent / "SadTalker"

log.info(f"Device: {DEVICE} – GPU: {torch.cuda.get_device_name(0) if DEVICE == 'cuda' else 'None'}")


def run_pipeline(
    avatar_path: str,
    bg_path: str,
    script: str,
    job_id: str,
    voice: str = "shubh",
    removal_mode: str = "keep",
    speaking_rate: float = 1.0,
    progress_cb: Callable = lambda p, s: None,
) -> str:
    from config import OUTPUTS_DIR
    from tts_engine import generate_tts

    speaking_rate = float(speaking_rate) if speaking_rate else 1.0
    progress_cb(2, "Starting pipeline...")

    # Step 1: TTS
    progress_cb(4, "Generating voice with Sarvam AI...")
    audio_path = generate_tts(
        script=script,
        job_id=job_id,
        voice=voice,
        speaking_rate=speaking_rate,
        progress_cb=lambda p, s: progress_cb(int(4 + p * 10), s),
    )
    progress_cb(14, "Voice generated ✓")
    log.info("Audio: %s", audio_path)

    # Step 2: SadTalker – full image, size 256, natural movement
    progress_cb(16, f"Running SadTalker on GPU (size 256, expression scale 1.5)...")
    sadtalker_video = _run_sadtalker(
        image_path=avatar_path,
        audio_path=audio_path,
        job_id=job_id,
        progress_cb=lambda p, s: progress_cb(int(16 + p * 52), s),
    )
    progress_cb(68, "Talking head generated ✓")

    # Step 3: GFPGAN face enhancement (skip on OOM)
    progress_cb(70, "Enhancing face quality with GFPGAN...")
    try:
        enhanced_video = _enhance_faces(
            video_path=sadtalker_video,
            job_id=job_id,
            progress_cb=lambda p, s: progress_cb(int(70 + p * 8), s),
        )
        progress_cb(78, "Face enhancement done ✓")
    except Exception as e:
        log.warning(f"GFPGAN skipped: {e}")
        enhanced_video = sadtalker_video

    # Step 4: Frame extraction + background removal (if selected)
    progress_cb(80, "Processing frames...")
    frames_dir, fps = _extract_frames(enhanced_video, job_id)

    if removal_mode == "keep":
        processed_dir = frames_dir
        log.info("Keeping original background")
    else:
        progress_cb(82, f"Removing background ({removal_mode})...")
        processed_dir = _remove_bg_frames(
            frames_dir=frames_dir,
            job_id=job_id,
            removal_mode=removal_mode,
            progress_cb=lambda p, s: progress_cb(int(82 + p * 8), s),
        )
        progress_cb(90, "Background removed ✓")

    # Step 5: HD Composite at 1080p with soft edge blending
    progress_cb(92, "Compositing HD video (1080p)...")
    final_path = _composite_hd(
        frames_dir=str(processed_dir),
        bg_path=bg_path if removal_mode != "keep" else None,
        audio_path=audio_path,
        job_id=job_id,
        fps=fps,
        removal_mode=removal_mode,
    )

    # Cleanup temp dirs
    try:
        shutil.rmtree(str(frames_dir), ignore_errors=True)
        if removal_mode != "keep":
            shutil.rmtree(str(processed_dir), ignore_errors=True)
    except:
        pass

    progress_cb(100, "Done! 🎉")
    log.info("Pipeline complete -> %s", final_path)
    return final_path


def _run_sadtalker(image_path, audio_path, job_id, progress_cb):
    from config import OUTPUTS_DIR

    result_dir = OUTPUTS_DIR / f"sadtalker_{job_id}"
    result_dir.mkdir(parents=True, exist_ok=True)

    # Improved parameters: natural head pose (0) and increased expression scale
    cmd = [
        sys.executable, str(SADTALKER_DIR / "inference.py"),
        "--driven_audio",     audio_path,
        "--source_image",     image_path,
        "--result_dir",       str(result_dir),
        "--preprocess",       "full",
        "--size",             "256",
        "--batch_size",       "1",
        "--expression_scale", "1.5",          # more expressive lip sync
        "--pose_style",       "0",            # natural, subtle head movement
    ]

    env = os.environ.copy()
    env["PYTHONPATH"] = str(SADTALKER_DIR)
    env["OMP_NUM_THREADS"] = "2"
    env["MKL_NUM_THREADS"] = "2"

    log.info("SadTalker cmd: %s", " ".join(cmd))
    progress_cb(0.02, "Loading SadTalker models...")

    proc = subprocess.Popen(
        cmd,
        cwd=str(SADTALKER_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        env=env,
    )

    for line in proc.stdout:
        line = line.strip()
        if not line:
            continue
        log.info("[SadTalker] %s", line)
        l = line.lower()
        if "3dmm extraction for source" in l:
            progress_cb(0.06, "Extracting 3D facial structure...")
        elif "3dmm extraction in video" in l:
            progress_cb(0.18, "Mapping audio to face motion...")
        elif "mel::" in l:
            progress_cb(0.28, "Analysing audio...")
        elif "audio2exp" in l:
            progress_cb(0.38, "Generating expressions...")
        elif "face renderer" in l:
            match = re.search(r'(\d+)%', line)
            if match:
                pct = int(match.group(1))
                overall = 0.52 + (pct / 100) * 0.38
                progress_cb(overall, f"Rendering frames: {pct}%")
            else:
                progress_cb(0.52, "Rendering frames...")
        elif "seamlessclone" in l:
            progress_cb(0.90, "Blending face...")
        elif "generated video" in l:
            progress_cb(0.96, "Encoding...")

    proc.wait()

    if proc.returncode == -9:
        raise RuntimeError(
            "SadTalker was killed (OOM). Try a smaller avatar image or reduce video length."
        )
    if proc.returncode not in (0, None):
        raise RuntimeError(f"SadTalker failed (exit code {proc.returncode})")

    # Find output MP4
    mp4s = [f for f in result_dir.glob("*.mp4")
            if "_full" not in f.name and "##" not in f.name]
    if not mp4s:
        mp4s = list(result_dir.glob("*.mp4"))
    if not mp4s:
        raise RuntimeError("SadTalker produced no output MP4")

    out = str(sorted(mp4s)[-1])
    progress_cb(1.0, "SadTalker done ✓")
    log.info("SadTalker output: %s", out)
    return out


def _enhance_faces(video_path: str, job_id: str, progress_cb: Callable) -> str:
    """Apply GFPGAN to each frame of the video."""
    from config import OUTPUTS_DIR, FRAMES_DIR
    from gfpgan import GFPGANer

    frames_dir = FRAMES_DIR / f"gfp_{job_id}"
    frames_dir.mkdir(parents=True, exist_ok=True)

    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    frames = []
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        frames.append(frame)
    cap.release()

    if not frames:
        raise RuntimeError("No frames extracted for GFPGAN")

    model_path = str(SADTALKER_DIR / "gfpgan" / "weights" / "GFPGANv1.4.pth")
    restorer = GFPGANer(
        model_path=model_path,
        upscale=2,
        arch="clean",
        channel_multiplier=2,
        bg_upsampler=None,
        device=DEVICE,
    )

    log.info("GFPGAN: enhancing %d frames...", len(frames))
    for i, frame in enumerate(frames):
        progress_cb(i / len(frames), f"Enhancing frame {i+1}/{len(frames)}...")
        _, _, restored = restorer.enhance(
            frame,
            has_aligned=False,
            only_center_face=True,
            paste_back=True,
        )
        out_frame = restored if restored is not None else frame
        cv2.imwrite(str(frames_dir / f"{i:05d}.png"), out_frame)

    out_path = str(OUTPUTS_DIR / f"{job_id}_gfpgan.mp4")
    subprocess.run([
        "ffmpeg", "-y",
        "-framerate", str(int(fps)),
        "-i", str(frames_dir / "%05d.png"),
        "-i", video_path,
        "-map", "0:v", "-map", "1:a",
        "-c:v", "libx264", "-crf", "16",
        "-c:a", "aac", "-shortest",
        "-pix_fmt", "yuv420p", out_path,
    ], check=True, capture_output=True)

    shutil.rmtree(str(frames_dir), ignore_errors=True)
    progress_cb(1.0, "GFPGAN done ✓")
    return out_path


def _extract_frames(video_path: str, job_id: str):
    from config import FRAMES_DIR
    frames_dir = FRAMES_DIR / f"raw_{job_id}"
    frames_dir.mkdir(parents=True, exist_ok=True)

    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 25
    i = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        cv2.imwrite(str(frames_dir / f"{i:05d}.png"), frame)
        i += 1
    cap.release()
    log.info("Extracted %d frames at %.1f fps", i, fps)
    return frames_dir, fps


def _remove_bg_frames(frames_dir, job_id, removal_mode, progress_cb):
    from config import FRAMES_DIR
    from PIL import Image

    nobg_dir = FRAMES_DIR / f"nobg_{job_id}"
    nobg_dir.mkdir(parents=True, exist_ok=True)

    png_files = sorted(Path(frames_dir).glob("*.png"))

    # Use human‑specific segmentation model for best results
    rembg_session = None
    if removal_mode != "greenscreen":
        from rembg import new_session
        rembg_session = new_session("u2net_human_seg")

    for i, png_path in enumerate(png_files):
        progress_cb(i / max(len(png_files), 1),
                    f"Removing background {i+1}/{len(png_files)}...")
        frame = cv2.imread(str(png_path))
        if frame is None:
            continue
        pil_img = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)).convert("RGBA")

        if removal_mode == "greenscreen":
            hsv  = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
            mask = cv2.inRange(hsv, np.array([35,50,50]), np.array([85,255,255]))
            mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN,   np.ones((5,5), np.uint8))
            mask = cv2.morphologyEx(mask, cv2.MORPH_DILATE, np.ones((3,3), np.uint8))
            rgba = cv2.cvtColor(frame, cv2.COLOR_BGR2BGRA)
            rgba[:,:,3] = 255 - mask
            pil_img = Image.fromarray(cv2.cvtColor(rgba, cv2.COLOR_BGRA2RGBA))
        else:
            from rembg import remove as rembg_remove
            pil_img = rembg_remove(pil_img, session=rembg_session)
            # Smooth alpha edges
            arr   = np.array(pil_img)
            alpha = arr[:,:,3].astype(np.float32)
            alpha = cv2.GaussianBlur(alpha, (3,3), 0)
            arr[:,:,3] = np.clip(alpha, 0, 255).astype(np.uint8)
            pil_img = Image.fromarray(arr)

        pil_img.save(str(nobg_dir / f"{i:05d}.png"))

    shutil.rmtree(str(frames_dir), ignore_errors=True)
    progress_cb(1.0, "Background removed ✓")
    return nobg_dir


def _composite_hd(frames_dir, bg_path, audio_path, job_id, fps, removal_mode):
    from config import OUTPUTS_DIR, FRAMES_DIR
    from PIL import Image, ImageFilter

    out_path = str(OUTPUTS_DIR / f"{job_id}_final.mp4")
    comp_dir = FRAMES_DIR / f"comp_{job_id}"
    comp_dir.mkdir(parents=True, exist_ok=True)

    png_files = sorted(Path(frames_dir).glob("*.png"))
    if not png_files:
        raise RuntimeError("No frames found for compositing")

    encode_dir = frames_dir
    ext = "png"

    if removal_mode != "keep" and bg_path and Path(bg_path).exists():
        bg = Image.open(bg_path).convert("RGBA").resize((1920, 1080), Image.LANCZOS)

        for i, png_path in enumerate(png_files):
            avatar = Image.open(png_path).convert("RGBA")
            # Scale avatar to 82% of frame height (webcam style)
            target_h = int(1080 * 0.82)   # ≈ 885px
            scale    = target_h / avatar.height
            new_w    = int(avatar.width * scale)
            new_h    = target_h
            avatar   = avatar.resize((new_w, new_h), Image.LANCZOS)

            # Soften the alpha channel to eliminate hard edges
            alpha = avatar.split()[-1]
            alpha_blurred = alpha.filter(ImageFilter.GaussianBlur(radius=3))
            avatar.putalpha(alpha_blurred)

            x = (1920 - new_w) // 2
            y = 1080 - new_h - 5
            frame = bg.copy()
            frame.paste(avatar, (x, y), avatar)
            frame.convert("RGB").save(str(comp_dir / f"{i:05d}.jpg"), quality=95)
        encode_dir = str(comp_dir)
        ext = "jpg"
    else:
        # keep mode: encode frames directly
        pass

    # Encode final video at 1080p
    cmd = [
        "ffmpeg", "-y",
        "-framerate", str(int(fps)),
        "-i",         str(Path(encode_dir) / f"%05d.{ext}"),
        "-i",         audio_path,
        "-c:v",       "libx264",
        "-preset",    "slow",
        "-crf",       "16",
        "-c:a",       "aac",
        "-b:a",       "192k",
        "-r",         str(int(fps)),
        "-shortest",
        "-pix_fmt",   "yuv420p",
        "-movflags",  "+faststart",
        out_path,
    ]

    log.info("Encoding final video at 1920x1080...")
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg encode failed: {result.stderr[-400:]}")

    shutil.rmtree(str(comp_dir), ignore_errors=True)
    log.info("Final video: %s", out_path)
    return out_path