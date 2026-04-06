import React, { useEffect, useState } from 'react';
import BASE from '../api';

const STAGES = [
  { label: 'Generating voice',             threshold: 14  },
  { label: 'SadTalker: 3D face extraction',threshold: 25  },
  { label: 'SadTalker: Mapping audio',      threshold: 38  },
  { label: 'SadTalker: Rendering frames',   threshold: 65  },
  { label: 'GFPGAN: Enhancing face',        threshold: 80  },
  { label: 'Removing background',           threshold: 90  },
  { label: 'Compositing HD video',          threshold: 97  },
];

export default function ProgressPanel({ jobId, onDone, onError }) {
  const [progress,   setProgress]   = useState(0);
  const [stepLabel,  setStepLabel]  = useState('Initialising...');
  const [elapsed,    setElapsed]    = useState(0);

  // Elapsed timer
  useEffect(() => {
    const t = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!jobId) return;
    const es = new EventSource(`${BASE}/progress/${jobId}`);

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        setProgress(data.progress || 0);
        setStepLabel(data.step || '');
        if (data.status === 'done') {
          es.close();
          onDone(`${BASE}/download/${jobId}`);
        }
        if (data.status === 'error') {
          es.close();
          onError(data.error || 'Processing failed');
        }
      } catch {}
    };

    es.onerror = () => {
      es.close();
      onError('Connection lost. Please retry.');
    };

    return () => es.close();
  }, [jobId, onDone, onError]);

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
  };

  const estimateRemaining = () => {
    if (progress <= 0) return '~15-20 min on CPU';
    const rate = elapsed / progress;
    const remaining = Math.round(rate * (100 - progress));
    if (remaining > 60) return `~${Math.round(remaining/60)}m remaining`;
    return `~${remaining}s remaining`;
  };

  return (
    <div className="progress-wrapper">
      <h2 className="progress-title">🎬 Generating Your Avatar</h2>
      <p className="progress-step-label">{stepLabel}</p>

      <div className="progress-bar-track">
        <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, marginBottom: 24 }}>
        <span className="progress-pct">{progress}%</span>
        <span style={{ fontSize: 12, color: 'var(--c-text-3)' }}>
          {formatTime(elapsed)} elapsed · {estimateRemaining()}
        </span>
      </div>

      <ul className="progress-steps-list">
        {STAGES.map((s, i) => {
          const isDone   = progress > s.threshold;
          const isActive = !isDone && progress >= (i === 0 ? 0 : STAGES[i-1].threshold);
          return (
            <li key={i} className={`progress-step-item ${isDone ? 'done' : isActive ? 'active' : ''}`}>
              <span className="step-dot" />
              <span style={{ flex: 1 }}>{s.label}</span>
              {isDone && <span style={{ fontSize: 12, color: 'var(--c-teal)' }}>✓</span>}
              {isActive && !isDone && (
                <span style={{ fontSize: 11, color: 'var(--c-gold)', animation: 'pulse 1.5s infinite' }}>
                  running...
                </span>
              )}
            </li>
          );
        })}
      </ul>

      <div style={{
        marginTop: 28, padding: '12px 16px',
        background: 'var(--c-raised)', borderRadius: 10,
        border: '1px solid var(--c-border)',
      }}>
        <p style={{ fontSize: 12, color: 'var(--c-text-3)', lineHeight: 1.7 }}>
          ⏳ <strong style={{ color: 'var(--c-text-2)' }}>CPU estimated time:</strong> 15–25 minutes<br />
          ⚡ <strong style={{ color: 'var(--c-text-2)' }}>GPU estimated time:</strong> 30–90 seconds<br />
          Don't close this tab — processing continues in the background.
        </p>
      </div>
    </div>
  );
}
