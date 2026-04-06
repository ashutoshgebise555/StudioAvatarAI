import React from 'react';

export default function VideoResult({ url, jobId, onReset }) {
  return (
    <div className="result-wrapper">
      <h2 className="result-title">✨ Avatar Ready!</h2>
      <p className="result-sub">
        Your AI talking avatar has been generated. Preview and download below.
      </p>

      <div className="video-frame">
        <video
          controls
          autoPlay
          loop
          src={url}
          style={{ width: '100%' }}
        />
      </div>

      <div className="result-actions">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="btn-download"
        >
          ⬇ Download MP4
        </a>
        <button className="btn-new" onClick={onReset}>
          + Create Another
        </button>
      </div>

      <div style={{
        marginTop: 20, padding: '12px 16px',
        background: 'var(--c-raised)', borderRadius: 10,
        border: '1px solid var(--c-border)',
        textAlign: 'left',
      }}>
        <p style={{ fontSize: 12, color: 'var(--c-text-3)', lineHeight: 1.7 }}>
          📁 <strong style={{ color: 'var(--c-text-2)' }}>Job ID:</strong>{' '}
          <span style={{ fontFamily: 'monospace', fontSize: 11 }}>{jobId}</span><br />
          🎬 <strong style={{ color: 'var(--c-text-2)' }}>Format:</strong> MP4, H.264, 1280×720, 25fps<br />
          💡 <strong style={{ color: 'var(--c-text-2)' }}>Tip:</strong> Right-click the video to save it directly.
        </p>
      </div>
    </div>
  );
}
