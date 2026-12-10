import React, { useState } from 'react';
import { AppPreferences, PhotoRatio, StampPosition } from '../types';

interface SettingsModalProps {
  preferences: AppPreferences;
  onUpdate: (next: AppPreferences) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  preferences,
  onUpdate,
  onClose,
}) => {
  const [codeInput, setCodeInput] = useState(preferences.proCode);
  const [codeNotice, setCodeNotice] = useState('');

  const handleRedeem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (!clean) {
      onUpdate({ ...preferences, proCode: '' });
      setCodeNotice('Pro code cleared.');
      return;
    }
    onUpdate({ ...preferences, proCode: clean });
    setCodeNotice(`Code ${clean} saved locally.`);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      onClick={onClose}
    >
      <div className="modal-card sheet-card" onClick={(e) => e.stopPropagation()}>
        <div className="section-header-row">
          <div>
            <h3 className="card-title">Settings</h3>
            <p className="card-subtitle" style={{ marginBottom: 0 }}>
              Camera framing, stamp position, and Pro code.
            </p>
          </div>
          <button type="button" className="btn-primary btn-compact" onClick={onClose}>
            Done
          </button>
        </div>

        <div className="settings-stack">
          <div className="setting-box">
            <span className="field-label">Stamp Position</span>
            <div className="segmented-tabs">
              {(['bottom', 'top'] as StampPosition[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  className={`seg-tab ${preferences.stampPosition === pos ? 'active' : ''}`}
                  onClick={() => onUpdate({ ...preferences, stampPosition: pos })}
                >
                  {pos === 'bottom' ? 'Bottom' : 'Top'}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-box">
            <span className="field-label">Photo Aspect Ratio</span>
            <div className="segmented-tabs three-col">
              {(['4:3', '16:9', '1:1'] as PhotoRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  className={`seg-tab ${preferences.photoRatio === ratio ? 'active' : ''}`}
                  onClick={() => onUpdate({ ...preferences, photoRatio: ratio })}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <label className="setting-toggle-row">
            <span>
              <strong>Rule-of-Thirds Grid</strong>
              <small>Show alignment grid on the camera viewfinder</small>
            </span>
            <input
              type="checkbox"
              checked={preferences.showGrid}
              onChange={(e) =>
                onUpdate({ ...preferences, showGrid: e.target.checked })
              }
            />
          </label>

          <form onSubmit={handleRedeem} className="setting-box">
            <label className="field-label">
              Pro / Trial Code
              <div className="inline-action-row">
                <input
                  type="text"
                  className="text-input"
                  placeholder="e.g. HQ7K-M2WD"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                />
                <button type="submit" className="btn-secondary btn-compact">
                  Apply
                </button>
              </div>
            </label>
            {codeNotice && <span className="inline-hint">{codeNotice}</span>}
          </form>

          <div className="setting-box">
            <span className="field-label">Privacy &amp; Storage</span>
            <p className="inline-hint" style={{ margin: 0, lineHeight: 1.5 }}>
              Photos, staff IDs, shifts, and attendance records stay locally on this device. Week Off mode hides GPS coordinates from stamped photos.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
