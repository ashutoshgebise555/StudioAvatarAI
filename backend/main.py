"""
StudioAvatarAI v3 Beta — FastAPI Backend
"""
import asyncio
import json
import uuid
import os
from pathlib import Path
from typing import AsyncGenerator

import aiofiles
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse, JSONResponse

# At the very top of your pipeline.py or main.py, before any model loads
import torch
torch.set_num_threads(4)  # Use all 4 vCPUs
torch.set_num_interop_threads(2)  # Threads for parallel operation execution

# Load .env
_env = Path(__file__).parent / ".env"
if _env.exists():
    for _line in _env.read_text().splitlines():
        _line = _line.strip()
        if _line and not _line.startswith("#") and "=" in _line:
            k, v = _line.split("=", 1)
            os.environ[k.strip()] = v.strip()

from config import AVATARS_DIR, BACKGROUNDS_DIR, AVAILABLE_VOICES
from pipeline import run_pipeline

app = FastAPI(title="StudioAvatarAI", version="3.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

@app.options("/{rest_of_path:path}")
async def preflight(rest_of_path: str):
    return JSONResponse(content={}, headers={
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "*",
    })

_jobs: dict = {}

def _update(job_id: str, progress: int, step: str, status: str = "running"):
    _jobs[job_id] = {"status": status, "progress": progress, "step": step, "error": None}

@app.get("/")
async def root():
    return {"message": "StudioAvatarAI v3 Beta", "version": "3.0.0"}

@app.get("/health")
async def health():
    import torch
    return {
        "status": "ok",
        "version": "3.0.0",
        "device": "cuda" if torch.cuda.is_available() else "cpu",
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
    }

@app.get("/voices")
async def list_voices():
    return {"voices": AVAILABLE_VOICES}

@app.post("/generate")
async def generate_avatar(
    avatar: UploadFile = File(...),
    background: UploadFile = File(...),
    script: str = Form(...),
    voice: str = Form("george"),
    removal_mode: str = Form("keep"),
    speaking_rate: float = Form(1.0),
):
    if voice not in AVAILABLE_VOICES:
        voice = "george"

    job_id = str(uuid.uuid4())
    _update(job_id, 0, "Initialising...")

    avatar_ext  = Path(avatar.filename).suffix or ".jpg"
    bg_ext      = Path(background.filename).suffix or ".jpg"
    avatar_path = AVATARS_DIR / f"{job_id}_avatar{avatar_ext}"
    bg_path     = BACKGROUNDS_DIR / f"{job_id}_bg{bg_ext}"

    async with aiofiles.open(avatar_path, "wb") as f:
        await f.write(await avatar.read())
    async with aiofiles.open(bg_path, "wb") as f:
        await f.write(await background.read())

    _update(job_id, 3, "Files uploaded")

    loop = asyncio.get_event_loop()
    loop.run_in_executor(None, _run_pipeline_sync,
        job_id, str(avatar_path), str(bg_path),
        script, voice, removal_mode, float(speaking_rate or 1.0))

    return {"job_id": job_id, "message": "Processing started"}


def _run_pipeline_sync(job_id, avatar_path, bg_path,
                       script, voice, removal_mode, speaking_rate):
    try:
        def progress_cb(pct: int, label: str):
            _update(job_id, pct, label)

        output = run_pipeline(
            avatar_path=avatar_path,
            bg_path=bg_path,
            script=script,
            job_id=job_id,
            voice=voice,
            removal_mode=removal_mode,
            speaking_rate=speaking_rate,
            progress_cb=progress_cb,
        )
        _jobs[job_id] = {
            "status": "done", "progress": 100,
            "step": "Video ready!", "error": None, "output": output,
        }
    except Exception as exc:
        import traceback
        traceback.print_exc()
        _jobs[job_id] = {
            "status": "error", "progress": 0,
            "step": "Failed", "error": str(exc),
        }


@app.get("/progress/{job_id}")
async def stream_progress(job_id: str):
    async def event_generator() -> AsyncGenerator[str, None]:
        while True:
            info = _jobs.get(job_id)
            if info is None:
                yield f"data: {json.dumps({'status':'not_found','progress':0,'step':'Unknown'})}\n\n"
                return
            yield f"data: {json.dumps(info)}\n\n"
            if info["status"] in ("done", "error"):
                return
            await asyncio.sleep(0.8)

    return StreamingResponse(event_generator(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no",
                 "Access-Control-Allow-Origin": "*"})


@app.get("/download/{job_id}")
async def download_video(job_id: str):
    info = _jobs.get(job_id)
    if not info or info["status"] != "done":
        raise HTTPException(404, "Video not ready")
    output_path = info.get("output")
    if not output_path or not Path(output_path).exists():
        raise HTTPException(404, "Output file missing")
    return FileResponse(output_path, media_type="video/mp4",
        filename=f"avatar_{job_id[:8]}.mp4",
        headers={"Access-Control-Allow-Origin": "*"})
