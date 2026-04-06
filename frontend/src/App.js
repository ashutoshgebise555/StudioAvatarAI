import React, { useState, useCallback } from 'react';
import './App.css';
import BASE from './api';
import Header from './components/Header';
import StepIndicator from './components/StepIndicator';
import AvatarUpload from './components/AvatarUpload';
import BackgroundSetup from './components/BackgroundSetup';
import ScriptPanel from './components/ScriptPanel';
import GenerateButton from './components/GenerateButton';
import ProgressPanel from './components/ProgressPanel';
import VideoResult from './components/VideoResult';

const STEPS = ['Avatar', 'Background', 'Script & Voice'];

// Resize image in browser before uploading
function resizeImg(file, maxW = 960, maxH = 720, q = 0.85) {
  return new Promise(res => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.floor(img.width  * ratio);
      const h = Math.floor(img.height * ratio);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      c.toBlob(
        blob => res(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })),
        'image/jpeg', q
      );
    };
    img.src = url;
  });
}

export default function App() {
  const [step, setStep]         = useState(0);
  const [avatar, setAvatar]     = useState(null);
  const [bgSetup, setBgSetup]   = useState(null);
  const [script, setScript]     = useState('');
  const [voice, setVoice]       = useState('george');
  const [rate, setRate]         = useState(1.0);
  const [jobId, setJobId]       = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [error, setError]       = useState(null);
  const [resizing, setResizing] = useState(false);

  const canProceed = useCallback(() => {
    if (step === 0) return !!avatar;
    if (step === 1) {
      if (!bgSetup?.decision) return false;
      if (bgSetup.decision === 'keep') return true;
      if (!bgSetup.removalMode) return false;
      if (!bgSetup.bgSource) return false;
      if (bgSetup.bgSource === 'upload') return !!bgSetup.file;
      if (bgSetup.bgSource === 'color') return !!bgSetup.file;
      return false;
    }
    if (step === 2) return script.trim().length > 5;
    return false;
  }, [step, avatar, bgSetup, script]);

  const handleGenerate = async () => {
    setError(null);
    setResizing(true);
    try {
      const avatarFile = await resizeImg(avatar.file, 960, 720, 0.85);
      const bgFile     = bgSetup?.file
        ? await resizeImg(bgSetup.file, 1280, 720, 0.90)
        : null;

      setResizing(false);
      setStep(3);

      const form = new FormData();
      form.append('avatar',        avatarFile);
      form.append('background',    bgFile || avatarFile);
      form.append('script',        script);
      form.append('voice',         voice);
      form.append('removal_mode',  bgSetup?.removalMode || 'keep');
      form.append('speaking_rate', String(rate || 1.0));

      const res  = await fetch(`${BASE}/generate`, { method: 'POST', body: form });
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); }
      catch { throw new Error('Server error: ' + text.slice(0, 200)); }
      if (!res.ok) throw new Error(data.detail || 'Server error');
      setJobId(data.job_id);

    } catch (e) {
      setResizing(false);
      setError(e.message);
      setStep(2);
    }
  };

  const handleReset = () => {
    setStep(0); setAvatar(null); setBgSetup(null);
    setScript(''); setVoice('george'); setRate(1.0);
    setJobId(null); setVideoUrl(null); setError(null);
  };

  return (
    <div className="app">
      <div className="bg-orbs" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>

      <Header />

      <main className="main">
        {step < 3 && (
          <div className="hero">
            <span className="hero-tag">v3 Beta · AI-Powered Studio</span>
            <h1 className="hero-title">
              Create a <em>Talking Avatar</em><br />in under a minute
            </h1>
            <p className="hero-sub">
              Upload a photo, configure your background, write your script.<br />
              Our AI animates your avatar with natural lip sync, head movement &amp; expressions.
            </p>
          </div>
        )}

        {step < 3 && <StepIndicator steps={STEPS} current={step} />}

        <div className="step-content">
          {step === 0 && <AvatarUpload value={avatar} onChange={setAvatar} />}
          {step === 1 && <BackgroundSetup value={bgSetup} onChange={setBgSetup} avatar={avatar} />}
          {step === 2 && (
            <ScriptPanel
              script={script} setScript={setScript}
              voice={voice}   setVoice={setVoice}
              rate={rate}     setRate={setRate}
            />
          )}
          {step === 3 && jobId && (
            <ProgressPanel
              jobId={jobId}
              onDone={url => { setVideoUrl(url); setStep(4); }}
              onError={e  => { setError(e); setStep(2); }}
            />
          )}
          {step === 4 && (
            <VideoResult url={videoUrl} jobId={jobId} onReset={handleReset} />
          )}
        </div>

        {resizing && (
          <div style={{ textAlign: 'center', padding: '20px', color: 'var(--c-gold)' }}>
            ⚙️ Optimising images for upload...
          </div>
        )}

        {error && (
          <div className="error-banner">
            <span className="error-icon">⚠</span>
            <span>{error}</span>
            <button className="error-close" onClick={() => setError(null)}>✕</button>
          </div>
        )}

        {step < 3 && !resizing && (
          <div className="nav-row">
            {step > 0 && (
              <button className="btn-ghost" onClick={() => setStep(s => s - 1)}>← Back</button>
            )}
            <div style={{ flex: 1 }} />
            {step < 2 && (
              <button
                className={`btn-primary${!canProceed() ? ' disabled' : ''}`}
                disabled={!canProceed()}
                onClick={() => setStep(s => s + 1)}
              >
                Continue →
              </button>
            )}
            {step === 2 && (
              <GenerateButton disabled={!canProceed()} onClick={handleGenerate} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
