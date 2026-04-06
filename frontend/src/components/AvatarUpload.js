import React, { useRef, useState, useCallback } from 'react';

export default function AvatarUpload({ value, onChange }) {
  const inputRef = useRef();
  const [drag, setDrag] = useState(false);

  const handleFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return;
    onChange({ file, preview: URL.createObjectURL(file) });
  }, [onChange]);

  return (
    <div className="card">
      <p className="card-title">🧑 Upload Your Avatar</p>
      <p className="card-sub">
        Upload a clear portrait photo — frontal shot, good lighting, face visible.
        You'll choose how the background is handled in the next step.
      </p>

      <div
        className={`upload-zone ${drag ? 'drag-over' : ''} ${value ? 'has-file' : ''}`}
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); handleFile(e.dataTransfer.files[0]); }}
        onClick={() => !value && inputRef.current.click()}
        role="button" tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && inputRef.current.click()}
        style={{ minHeight: 220 }}
      >
        {value ? (
          <>
            <img src={value.preview} alt="Avatar" className="upload-preview" />
            <div className="preview-overlay">
              <button className="preview-overlay-text"
                onClick={e => { e.stopPropagation(); inputRef.current.click(); }}>
                🔄 Change Photo
              </button>
            </div>
            <span className="preview-badge">✓ Avatar Ready</span>
          </>
        ) : (
          <>
            <div className="upload-icon">🧑‍💼</div>
            <p className="upload-title">Drop your portrait photo here</p>
            <p className="upload-hint">PNG, JPG, WEBP — up to 20MB</p>
            <button className="upload-btn" type="button">Browse files</button>
          </>
        )}
      </div>
      <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={e => handleFile(e.target.files[0])} />

      {value && (
        <div style={{ marginTop: 18, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {['Frontal portrait', 'Clear lighting', 'Face visible', 'High resolution'].map(t => (
            <span key={t} style={{
              fontSize: 12, color: 'var(--c-teal)',
              background: 'rgba(61,224,199,0.08)',
              border: '1px solid rgba(61,224,199,0.2)',
              borderRadius: 20, padding: '3px 10px',
            }}>✓ {t}</span>
          ))}
        </div>
      )}
    </div>
  );
}
