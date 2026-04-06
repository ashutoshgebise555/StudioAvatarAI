import React, { useEffect, useState } from 'react';
import BASE from '../api';

const MAX_CHARS = 1000;

const VOICES_FALLBACK = {
  "george":  "George - Warm Storyteller (Male)",
  "sarah":   "Sarah - Mature, Reassuring (Female)",
  "brian":   "Brian - Deep, Comforting (Male)",
  "alice":   "Alice - Clear, Engaging (Female)",
  "charlie": "Charlie - Confident, Energetic (Male)",
  "daniel":  "Daniel - Steady Broadcaster (Male)",
  "laura":   "Laura - Enthusiastic (Female)",
  "matilda": "Matilda - Professional (Female)",
  "river":   "River - Relaxed, Neutral",
  "liam":    "Liam - Energetic (Male)",
  "jessica": "Jessica - Playful, Warm (Female)",
  "eric":    "Eric - Smooth, Trustworthy (Male)",
  "will":    "Will - Relaxed Optimist (Male)",
  "roger":   "Roger - Laid-Back, Casual (Male)",
  "bill":    "Bill - Wise, Mature (Male)",
};

export default function ScriptPanel({ script, setScript, voice, setVoice, rate, setRate }) {
  const [voices, setVoices] = useState(VOICES_FALLBACK);

  useEffect(() => {
    fetch(`${BASE}/voices`)
      .then(r => r.json())
      .then(d => { if (d.voices) setVoices(d.voices); })
      .catch(() => {});
  }, []);

  const estSeconds = script.length > 5 ? Math.ceil(script.length / 15) : null;

  return (
    <div className="card">
      <p className="card-title">🎙️ Script & Voice Settings</p>
      <p className="card-sub">Write what your avatar will say, then choose a voice and speaking rate.</p>

      <div className="script-grid">
        {/* Script textarea */}
        <div>
          <div className="label-row">
            <span className="field-label">Your Script</span>
            <span className="field-hint">{script.length}/{MAX_CHARS}</span>
          </div>
          <textarea
            className="script-textarea"
            value={script}
            onChange={e => setScript(e.target.value.slice(0, MAX_CHARS))}
            placeholder={"Type what your avatar should say...\n\nExample:\nHello! I'm excited to share something special with you today. Welcome to the future of communication."}
          />
          <p className="char-count" style={{
            color: script.length > MAX_CHARS * 0.9 ? 'var(--c-warning)' : '',
          }}>
            {estSeconds
              ? `~${estSeconds}s of speech · ${10000 - script.length} chars remaining on free tier`
              : 'Write at least 6 characters to generate'}
          </p>
        </div>

        {/* Voice settings */}
        <div className="voice-panel">
          <div>
            <div className="voice-label">Voice</div>
            <select className="voice-select" value={voice}
              onChange={e => setVoice(e.target.value)}>
              {Object.entries(voices).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="label-row">
              <span className="voice-label">Speaking Rate</span>
              <span className="rate-value">{(rate || 1.0).toFixed(1)}×</span>
            </div>
            <div className="rate-row">
              <span style={{ fontSize: 11, color: 'var(--c-text-3)' }}>Slow</span>
              <input type="range" min="0.7" max="1.5" step="0.1"
                value={rate || 1.0}
                onChange={e => setRate(parseFloat(e.target.value))}
                className="rate-slider" />
              <span style={{ fontSize: 11, color: 'var(--c-text-3)' }}>Fast</span>
            </div>
          </div>

          <div className="divider" />

          <div style={{
            padding: '14px 16px',
            background: 'var(--c-raised)',
            borderRadius: 10,
            border: '1px solid var(--c-border)',
          }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--c-text-2)', marginBottom: 10 }}>
              💡 Script Tips
            </p>
            {[
              'Keep sentences short and natural',
              'Avoid special characters & symbols',
              'Speak conversationally for best results',
              '10,000 chars free per month (ElevenLabs)',
              'Max ~60 seconds recommended',
            ].map(t => (
              <p key={t} style={{ fontSize: 12, color: 'var(--c-text-3)', marginBottom: 5, lineHeight: 1.5 }}>
                · {t}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
