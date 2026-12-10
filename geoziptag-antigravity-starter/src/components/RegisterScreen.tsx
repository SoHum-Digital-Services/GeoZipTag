import React, { useMemo, useState } from 'react';
import {
  AttendanceRecord,
  ShiftStatus,
  TeamCloudState,
  TeamSendMode,
} from '../types';
import { CloudIcon, DownloadIcon, PinIcon, TrashIcon } from './Icons';

interface RegisterScreenProps {
  records: AttendanceRecord[];
  teamCloud: TeamCloudState;
  onUpdateCloud: (next: TeamCloudState) => void;
  onDeleteRecord: (id: string) => void;
  onResetDemo: () => void;
}

function statusBadgeClass(status: ShiftStatus): string {
  if (status === 'ON TIME') return 'badge badge-on-time';
  if (status === 'LATE') return 'badge badge-late';
  if (status === 'EARLY') return 'badge badge-early';
  return 'badge badge-weekoff';
}

function csvCell(value: string | number): string {
  const str = String(value).replace(/"/g, '""');
  return `"${str}"`;
}

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  records,
  teamCloud,
  onUpdateCloud,
  onDeleteRecord,
  onResetDemo,
}) => {
  const [viewMode, setViewMode] = useState<'local' | 'cloud'>('local');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [previewRecord, setPreviewRecord] = useState<AttendanceRecord | null>(null);

  // Team Cloud UI states
  const [joinCode, setJoinCode] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamPin, setNewTeamPin] = useState('');
  const [managerPin, setManagerPin] = useState('');
  const [cloudUnlocked, setCloudUnlocked] = useState(false);
  const [cloudStatus, setCloudStatus] = useState('');

  const sections = useMemo(
    () => [
      'ALL',
      ...Array.from(
        new Set(['Office Staff', 'Field Team', 'Site Crew', ...records.map((r) => r.teamSection)])
      ),
    ],
    [records]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      if (sectionFilter !== 'ALL' && item.teamSection !== sectionFilter) return false;
      if (q) {
        const hay =
          `${item.employeeId} ${item.employeeName} ${item.teamSection} ${item.locationLabel} ${item.action} ${item.status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, sectionFilter, searchQuery]);

  const exportCsv = () => {
    const header =
      'ID,Employee ID,Employee Name,Team Section,Action,Status,People In Photo,Timestamp,Location,Coordinates,Note';
    const rows = filtered.map((r) =>
      [
        csvCell(r.id),
        csvCell(r.employeeId),
        csvCell(r.employeeName),
        csvCell(r.teamSection),
        csvCell(r.action),
        csvCell(r.status),
        csvCell(r.peopleInPhoto ?? 1),
        csvCell(r.timestamp),
        csvCell(r.locationLabel),
        csvCell(r.coordinates),
        csvCell(r.photoNote),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'geoziptag-attendance-register.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadPhoto = (record: AttendanceRecord) => {
    if (!record.photoDataUrl) return;
    const link = document.createElement('a');
    link.href = record.photoDataUrl;
    link.download = `${record.employeeId}-${record.action.toLowerCase().replace(/\s+/g, '-')}.jpg`;
    link.click();
  };

  const handleJoinTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) {
      setCloudStatus('Enter a team code to join.');
      return;
    }
    onUpdateCloud({
      ...teamCloud,
      joined: true,
      teamCode: code,
      teamName: `Team ${code}`,
    });
    setCloudStatus(`Connected to ${code} (local preview).`);
    setJoinCode('');
  };

  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTeamName.trim();
    const pin = newTeamPin.trim();
    if (!name || !/^\d{6}$/.test(pin)) {
      setCloudStatus('Enter a team name and a 6-digit manager PIN.');
      return;
    }
    const generatedCode = `${name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'TEAM'}-${Math.floor(1000 + Math.random() * 9000)}`;
    onUpdateCloud({
      ...teamCloud,
      joined: true,
      teamName: name,
      teamCode: generatedCode,
    });
    setCloudStatus(`Created ${name} (${generatedCode}).`);
    setNewTeamName('');
    setNewTeamPin('');
  };

  return (
    <section className="card wide-card">
      <div className="section-header-row">
        <div>
          <h2 className="card-title">Attendance Register</h2>
          <p className="card-subtitle" style={{ marginBottom: 0 }}>
            {viewMode === 'local'
              ? `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} on this device`
              : teamCloud.joined
                ? `${teamCloud.teamName} (${teamCloud.teamCode})`
                : 'Connect a shared team register'}
          </p>
        </div>

        <div className="segmented-tabs" style={{ minWidth: 230 }}>
          <button
            type="button"
            className={`seg-tab ${viewMode === 'local' ? 'active' : ''}`}
            onClick={() => setViewMode('local')}
          >
            Local ({records.length})
          </button>
          <button
            type="button"
            className={`seg-tab ${viewMode === 'cloud' ? 'active' : ''}`}
            onClick={() => setViewMode('cloud')}
          >
            Shared Team
          </button>
        </div>
      </div>

      {viewMode === 'local' ? (
        <>
          <div className="filter-bar">
            <input
              type="search"
              className="text-input search-input"
              placeholder="Search employee ID, name, or site..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              className="text-input select-input"
              aria-label="Filter by section"
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
            >
              {sections.map((sec) => (
                <option key={sec} value={sec}>
                  {sec === 'ALL' ? 'All Sections' : sec}
                </option>
              ))}
            </select>
            <button type="button" className="btn-secondary btn-compact" onClick={onResetDemo}>
              Reset
            </button>
            <button type="button" className="btn-primary btn-compact" onClick={exportCsv}>
              <DownloadIcon size={14} />
              <span>Export CSV</span>
            </button>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">No attendance records match your search.</div>
          ) : (
            <div className="row-list">
              {filtered.map((item) => (
                <div key={item.id} className="register-row">
                  <div className="register-row-main">
                    {item.photoDataUrl ? (
                      <button
                        type="button"
                        className="thumb-button"
                        onClick={() => setPreviewRecord(item)}
                        title="View stamped photo"
                      >
                        <img
                          src={item.photoDataUrl}
                          alt={`${item.employeeName} stamp`}
                          className="register-thumb"
                        />
                      </button>
                    ) : (
                      <div className="register-thumb-placeholder">
                        <span>{item.employeeId}</span>
                      </div>
                    )}

                    <div style={{ minWidth: 0 }}>
                      <div className="reg-title-line">
                        <span style={{ fontWeight: 700 }}>
                          {item.employeeId} · {item.employeeName}
                        </span>
                        <span className="reg-action-pill">{item.action}</span>
                      </div>
                      <div className="reg-meta-line">
                        {item.teamSection} · {item.timestamp}
                      </div>
                      <div className="reg-loc-line">
                        <PinIcon size={12} />
                        <span>{item.locationLabel}</span>
                      </div>
                    </div>
                  </div>

                  <div className="register-row-actions">
                    <span className={statusBadgeClass(item.status)}>{item.status}</span>
                    <button
                      type="button"
                      className="btn-secondary btn-compact icon-only-btn"
                      onClick={() => onDeleteRecord(item.id)}
                      aria-label={`Delete record ${item.id}`}
                      title="Remove entry"
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="cloud-panel">
          {!teamCloud.joined ? (
            <div className="cloud-two-col">
              <form onSubmit={handleJoinTeam} className="setting-box">
                <h3 className="card-title" style={{ fontSize: '0.96rem' }}>
                  Join a Team
                </h3>
                <p className="card-subtitle" style={{ marginBottom: 10 }}>
                  Enter your team code so attendance photos sync to one shared register.
                </p>
                <div className="inline-action-row">
                  <input
                    type="text"
                    className="text-input"
                    placeholder="e.g. ENDW-4821"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                  />
                  <button type="submit" className="btn-primary btn-compact">
                    Join
                  </button>
                </div>
              </form>

              <form onSubmit={handleCreateTeam} className="setting-box">
                <h3 className="card-title" style={{ fontSize: '0.96rem' }}>
                  Start a Team (Manager)
                </h3>
                <p className="card-subtitle" style={{ marginBottom: 10 }}>
                  Create a team code and 6-digit PIN to open the shared register.
                </p>
                <div className="compact-inputs">
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Team name (e.g. Site Crew Hyderabad)"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                  />
                  <div className="inline-action-row">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      className="text-input"
                      placeholder="6-digit Manager PIN"
                      value={newTeamPin}
                      onChange={(e) => setNewTeamPin(e.target.value)}
                    />
                    <button type="submit" className="btn-secondary btn-compact">
                      Create
                    </button>
                  </div>
                </div>
              </form>
            </div>
          ) : (
            <div className="compact-inputs">
              <div className="register-row">
                <div className="register-row-main">
                  <span className="staff-avatar">
                    <CloudIcon size={16} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 700 }}>{teamCloud.teamName}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Team Code: <strong style={{ color: 'var(--accent-gold)' }}>{teamCloud.teamCode}</strong>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => {
                    onUpdateCloud({ ...teamCloud, joined: false, teamCode: '', teamName: '' });
                    setCloudUnlocked(false);
                  }}
                >
                  Leave Team
                </button>
              </div>

              <div className="cloud-two-col">
                <div className="setting-box">
                  <label className="field-label">
                    Sending to Team
                    <select
                      className="text-input"
                      value={teamCloud.sendMode}
                      onChange={(e) =>
                        onUpdateCloud({
                          ...teamCloud,
                          sendMode: e.target.value as TeamSendMode,
                        })
                      }
                    >
                      <option value="ask">Ask me after each photo</option>
                      <option value="auto">Send automatically</option>
                      <option value="hold">Only when I tap Send now</option>
                    </select>
                  </label>
                  <label className="setting-toggle-row" style={{ marginTop: 8 }}>
                    <span>
                      <strong>Send proof photos (~150 KB)</strong>
                    </span>
                    <input
                      type="checkbox"
                      checked={teamCloud.sendSmallPhotos}
                      onChange={(e) =>
                        onUpdateCloud({ ...teamCloud, sendSmallPhotos: e.target.checked })
                      }
                    />
                  </label>
                </div>

                <div className="setting-box">
                  <label className="field-label">
                    Manager Register Access
                    <div className="inline-action-row">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        className="text-input"
                        placeholder="6-digit PIN"
                        value={managerPin}
                        onChange={(e) => setManagerPin(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-primary btn-compact"
                        onClick={() => {
                          if (/^\d{6}$/.test(managerPin.trim())) {
                            setCloudUnlocked(true);
                            setCloudStatus('Manager register unlocked (preview).');
                          } else {
                            setCloudStatus('Enter a valid 6-digit PIN.');
                          }
                        }}
                      >
                        Open
                      </button>
                    </div>
                  </label>
                  {cloudUnlocked && (
                    <span className="inline-hint" style={{ color: '#7CE3B5' }}>
                      Showing {records.length} synced preview rows for {teamCloud.teamCode}.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
          {cloudStatus && <p className="inline-hint" style={{ marginTop: 10 }}>{cloudStatus}</p>}
        </div>
      )}

      {previewRecord && previewRecord.photoDataUrl && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Stamped photo preview"
          onClick={() => setPreviewRecord(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header-row" style={{ marginBottom: 12 }}>
              <div>
                <h3 className="card-title">
                  {previewRecord.employeeId} · {previewRecord.employeeName}
                </h3>
                <p className="card-subtitle" style={{ marginBottom: 0 }}>
                  {previewRecord.action} · {previewRecord.status} · {previewRecord.timestamp}
                </p>
              </div>
              <div className="mode-pill-group">
                <button
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={() => downloadPhoto(previewRecord)}
                >
                  <DownloadIcon size={14} />
                  <span>Save JPG</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => setPreviewRecord(null)}
                >
                  Close
                </button>
              </div>
            </div>
            <img
              src={previewRecord.photoDataUrl}
              alt="Full stamped photo"
              className="stamped-preview-img"
            />
          </div>
        </div>
      )}
    </section>
  );
};
