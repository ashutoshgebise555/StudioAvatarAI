import React, { useRef, useState, useCallback, useEffect } from 'react';

// Convert HSL to hex
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))));
  };
  return `#${[f(0), f(8), f(4)].map(x => x.toString(16).padStart(2, '0')).join('')}`;
}

// Generate a solid-color File from hex
function colorToFile(hex) {
  return new Promise(res => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280; canvas.height = 720;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = hex;
    ctx.fillRect(0, 0, 1280, 720);
    canvas.toBlob(
      blob => res(new File([blob], 'bg_color.jpg', { type: 'image/jpeg' })),
      'image/jpeg', 0.95
    );
  });
}

// Get dominant hue from avatar for complementary suggestion
function getDominantHue(imgSrc) {
  return new Promise(res => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 40; c.height = 40;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 40, 40);
      const data = ctx.getImageData(0, 0, 40, 40).data;
      let rS = 0, gS = 0, bS = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        rS += data[i]; gS += data[i+1]; bS += data[i+2]; n++;
      }
      const r = rS/n/255, g = gS/n/255, b = bS/n/255;
      const max = Math.max(r,g,b), min = Math.min(r,g,b);
      let h = 0;
      if (max !== min) {
        const d = max - min;
        if (max === r) h = ((g-b)/d + (g<b?6:0)) / 6;
        else if (max === g) h = ((b-r)/d + 2) / 6;
        else h = ((r-g)/d + 4) / 6;
      }
      res(Math.round(h * 360));
    };
    img.onerror = () => res(220);
    img.src = imgSrc;
  });
}

const PRESETS = [
  { label: 'Studio Dark',  h: 0,   s: 0,  l: 5  },
  { label: 'Deep Blue',    h: 220, s: 60, l: 10 },
  { label: 'Forest',       h: 140, s: 40, l: 8  },
  { label: 'Midnight',     h: 260, s: 50, l: 8  },
  { label: 'Corporate',    h: 210, s: 55, l: 12 },
  { label: 'Warm Dark',    h: 20,  s: 40, l: 8  },
];

export default function BackgroundSetup({ value, onChange, avatar }) {
  const inputRef  = useRef();
  const canvasRef = useRef();
  const [drag, setDrag]          = useState(false);
  const [decision, setDecision]  = useState(value?.decision  || null);
  const [removal,  setRemoval]   = useState(value?.removalMode || null);
  const [bgSource, setBgSource]  = useState(value?.bgSource   || null);
  const [hue,  setHue]           = useState(220);
  const [sat,  setSat]           = useState(60);
  const [lght, setLght]          = useState(10);
  const [suggestedHue, setSug]   = useState(null);

  const pickedColor = hslToHex(hue, sat, lght);

  // Suggest complementary hue from avatar
  useEffect(() => {
    if (!avatar?.preview) return;
    getDominantHue(avatar.preview).then(h => setSug((h + 180) % 360));
  }, [avatar]);

  // Notify parent on state changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!decision) { onChange(null); return; }
    if (decision === 'keep') {
      onChange({ decision: 'keep', removalMode: 'keep', bgSource: null, file: null, preview: null });
      return;
    }
    if (!removal || !bgSource) {
      onChange({ decision, removalMode: removal, bgSource, file: null, preview: null });
      return;
    }
    if (bgSource === 'color') {
      colorToFile(pickedColor).then(file => {
        onChange({ decision, removalMode: removal, bgSource, file, preview: pickedColor });
      });
    }
  }, [decision, removal, bgSource, pickedColor]);

  const handleBgFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const preview = URL.createObjectURL(file);
    onChange({ decision, removalMode: removal, bgSource: 'upload', file, preview });
  }, [decision, removal, onChange]);

  // Draw preview canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 640, 360);

    const drawAvatar = () => {
      if (!avatar?.preview) return;
      const av = new Image();
      av.onload = () => {
        const scale = Math.min(270/av.width, 310/av.height);
        const w = av.width*scale, h = av.height*scale;
        ctx.drawImage(av, (640-w)/2, 360-h-4, w, h);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(8, 8, 210, 22);
        ctx.fillStyle = '#f0d060';
        ctx.font = '11px DM Sans, sans-serif';
        ctx.fillText('Preview (approximate)', 14, 23);
      };
      av.src = avatar.preview;
    };

    if (decision === 'keep' && avatar?.preview) {
      const av = new Image();
      av.onload = () => {
        ctx.drawImage(av, 0, 0, 640, 360);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(8,8,220,22);
        ctx.fillStyle = '#f0d060';
        ctx.font = '11px DM Sans, sans-serif';
        ctx.fillText('Original background kept', 14, 23);
      };
      av.src = avatar.preview;
    } else if (bgSource === 'color') {
      ctx.fillStyle = pickedColor;
      ctx.fillRect(0, 0, 640, 360);
      drawAvatar();
    } else if (value?.preview && value.preview.startsWith('blob')) {
      const bg = new Image();
      bg.onload = () => { ctx.drawImage(bg, 0, 0, 640, 360); drawAvatar(); };
      bg.src = value.preview;
    } else if (decision === 'change') {
      ctx.fillStyle = pickedColor;
      ctx.fillRect(0, 0, 640, 360);
      drawAvatar();
    }
  }, [value, avatar, decision, bgSource, pickedColor]);

  return (
    <div className="card">
      <p className="card-title">🖼️ Background Setup</p>
      <p className="card-sub">Choose how your avatar should appear in the final video.</p>

      {/* Step A: Keep or Change */}
      <div className="label-row">
        <span className="field-label">What do you want to do with the background?</span>
      </div>
      <div className="mode-selector" style={{ marginTop: 10 }}>
        {[
          { id: 'keep',   icon: '🖼️', title: 'Keep Original',    desc: 'Use avatar photo as-is. Best quality — no cutout artifacts.' },
          { id: 'change', icon: '✂️', title: 'Change Background', desc: 'Cut out avatar and place on a new background or color.' },
        ].map(m => (
          <button key={m.id} type="button"
            className={`mode-card ${decision === m.id ? 'selected' : ''}`}
            onClick={() => { setDecision(m.id); setRemoval(null); setBgSource(null); }}>
            <div className="mode-card-icon">{m.icon}</div>
            <div className="mode-card-title">{m.title}</div>
            <div className="mode-card-desc">{m.desc}</div>
          </button>
        ))}
      </div>

      {/* Step B: Removal method */}
      {decision === 'change' && (
        <>
          <div className="divider" />
          <div className="label-row">
            <span className="field-label">How should we cut out the avatar?</span>
          </div>
          <div className="mode-selector" style={{ marginTop: 10 }}>
            {[
              { id: 'ai',          icon: '🤖', title: 'AI Removal',   desc: 'Works on any photo. Neural segmentation — recommended.' },
              { id: 'greenscreen', icon: '🟢', title: 'Green Screen', desc: 'Chroma key. Use for studio shots on green/blue backgrounds.' },
            ].map(m => (
              <button key={m.id} type="button"
                className={`mode-card ${removal === m.id ? 'selected' : ''}`}
                onClick={() => setRemoval(m.id)}>
                <div className="mode-card-icon">{m.icon}</div>
                <div className="mode-card-title">{m.title}</div>
                <div className="mode-card-desc">{m.desc}</div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Step C: Background source */}
      {decision === 'change' && removal && (
        <>
          <div className="divider" />
          <div className="label-row">
            <span className="field-label">What background should the avatar stand on?</span>
          </div>
          <div className="mode-selector" style={{ marginTop: 10 }}>
            {[
              { id: 'upload', icon: '📁', title: 'Upload Image',  desc: 'Use your own photo or scene as background.' },
              { id: 'color',  icon: '🎨', title: 'Solid Color',   desc: 'Pick a clean color that makes the avatar stand out.' },
            ].map(m => (
              <button key={m.id} type="button"
                className={`mode-card ${bgSource === m.id ? 'selected' : ''}`}
                onClick={() => setBgSource(m.id)}>
                <div className="mode-card-icon">{m.icon}</div>
                <div className="mode-card-title">{m.title}</div>
                <div className="mode-card-desc">{m.desc}</div>
              </button>
            ))}
          </div>
        </>
      )}

      {/* Upload background image */}
      {decision === 'change' && removal && bgSource === 'upload' && (
        <>
          <div className="divider" />
          <div
            className={`upload-zone ${drag ? 'drag-over' : ''} ${value?.file && bgSource==='upload' ? 'has-file' : ''}`}
            onDragOver={e => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); handleBgFile(e.dataTransfer.files[0]); }}
            onClick={() => !(value?.file && bgSource==='upload') && inputRef.current.click()}
            role="button" tabIndex={0}
          >
            {value?.file && bgSource === 'upload' ? (
              <>
                <img src={value.preview} alt="Background" className="upload-preview" />
                <div className="preview-overlay">
                  <button className="preview-overlay-text"
                    onClick={e => { e.stopPropagation(); inputRef.current.click(); }}>
                    🔄 Change Background
                  </button>
                </div>
                <span className="preview-badge">✓ Background Ready</span>
              </>
            ) : (
              <>
                <div className="upload-icon">🌆</div>
                <p className="upload-title">Drop your background image here</p>
                <p className="upload-hint">PNG, JPG — 1280×720 recommended</p>
                <button className="upload-btn" type="button">Browse files</button>
              </>
            )}
          </div>
          <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => handleBgFile(e.target.files[0])} />
        </>
      )}

      {/* Color picker */}
      {decision === 'change' && removal && bgSource === 'color' && (
        <>
          <div className="divider" />
          <div style={{ background: 'var(--c-raised)', borderRadius: 12, padding: 20, border: '1px solid var(--c-border)' }}>

            {/* Hue */}
            <div className="label-row">
              <span className="field-label">Hue</span>
              <span className="rate-value">{hue}°</span>
            </div>
            <div style={{ position: 'relative', height: 20, borderRadius: 8, marginTop: 8, marginBottom: 4,
              background: 'linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' }}>
              <input type="range" min="0" max="360" value={hue}
                onChange={e => setHue(Number(e.target.value))}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
              {/* Thumb indicator */}
              <div style={{
                position: 'absolute', top: '50%', transform: 'translate(-50%,-50%)',
                left: `${(hue/360)*100}%`,
                width: 18, height: 18, borderRadius: '50%',
                border: '3px solid white', background: hslToHex(hue, 80, 50),
                pointerEvents: 'none', boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
              }} />
            </div>

            {/* Saturation */}
            <div className="label-row" style={{ marginTop: 16 }}>
              <span className="field-label">Saturation</span>
              <span className="rate-value">{sat}%</span>
            </div>
            <input type="range" min="0" max="100" value={sat}
              onChange={e => setSat(Number(e.target.value))}
              className="rate-slider" style={{ width: '100%', marginTop: 6 }} />

            {/* Lightness */}
            <div className="label-row" style={{ marginTop: 16 }}>
              <span className="field-label">Darkness</span>
              <span className="rate-value">{lght}%</span>
            </div>
            <input type="range" min="0" max="35" value={lght}
              onChange={e => setLght(Number(e.target.value))}
              className="rate-slider" style={{ width: '100%', marginTop: 6 }} />
            <p style={{ fontSize: 11, color: 'var(--c-text-3)', marginTop: 4 }}>
              Keep low (5–15%) for best contrast with your avatar
            </p>

            {/* Swatch */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 18 }}>
              <div style={{
                width: 52, height: 52, borderRadius: 10,
                background: pickedColor,
                border: '2px solid var(--c-border)', flexShrink: 0,
                boxShadow: `0 4px 20px ${pickedColor}60`,
              }} />
              <div>
                <p style={{ fontSize: 13, color: 'var(--c-text-1)', fontWeight: 600 }}>Selected Color</p>
                <p style={{ fontSize: 12, color: 'var(--c-text-3)', fontFamily: 'monospace' }}>{pickedColor.toUpperCase()}</p>
              </div>
            </div>

            {/* AI suggestion */}
            {suggestedHue !== null && (
              <div style={{ marginTop: 16 }}>
                <p style={{ fontSize: 12, color: 'var(--c-text-3)', marginBottom: 8 }}>
                  ✨ Smart suggestion based on your avatar:
                </p>
                <button type="button"
                  onClick={() => { setHue(suggestedHue); setSat(55); setLght(8); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    background: 'var(--c-surface)', border: '1px solid var(--c-border)',
                    borderRadius: 8, padding: '8px 14px', cursor: 'pointer',
                    color: 'var(--c-text-2)', fontSize: 13,
                  }}>
                  <div style={{
                    width: 22, height: 22, borderRadius: 6,
                    background: hslToHex(suggestedHue, 55, 8),
                    border: '1px solid rgba(255,255,255,0.15)',
                  }} />
                  Apply complementary ({suggestedHue}° hue)
                </button>
              </div>
            )}

            {/* Presets */}
            <div style={{ marginTop: 18 }}>
              <p style={{ fontSize: 12, color: 'var(--c-text-3)', marginBottom: 10 }}>Scene presets:</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {PRESETS.map(p => (
                  <button key={p.label} type="button"
                    onClick={() => { setHue(p.h); setSat(p.s); setLght(p.l); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 7,
                      background: 'var(--c-surface)', border: '1px solid var(--c-border)',
                      borderRadius: 8, padding: '6px 12px', cursor: 'pointer',
                      color: 'var(--c-text-2)', fontSize: 12, transition: 'all 0.2s',
                    }}>
                    <div style={{
                      width: 16, height: 16, borderRadius: 4,
                      background: hslToHex(p.h, p.s, p.l),
                      border: '1px solid rgba(255,255,255,0.1)',
                    }} />
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Preview Canvas */}
      {decision && (
        <>
          <div className="divider" />
          <div className="label-row">
            <span className="field-label">📐 Composition Preview</span>
            <span className="field-hint">Approximate — final render is higher quality</span>
          </div>
          <canvas ref={canvasRef} width={640} height={360}
            style={{
              width: '100%', borderRadius: 12, marginTop: 10,
              border: '1px solid var(--c-border)', background: '#111',
              display: 'block',
            }} />
          {!avatar?.preview && (
            <p style={{ fontSize: 12, color: 'var(--c-text-3)', marginTop: 6 }}>
              ← Upload an avatar in Step 1 to see the full preview
            </p>
          )}
        </>
      )}

      {decision && (
        <>
          <div className="divider" />
          <p style={{ fontSize: 12, color: 'var(--c-text-3)', lineHeight: 1.7 }}>
            💡 <strong style={{ color: 'var(--c-text-2)' }}>Tip:</strong>{' '}
            {decision === 'keep'
              ? 'Keeping the original background gives the cleanest result with no cutout artifacts. Perfect for portraits taken in front of a plain wall.'
              : 'AI Removal works best on portraits with clear separation between the subject and background.'}
          </p>
        </>
      )}
    </div>
  );
}
