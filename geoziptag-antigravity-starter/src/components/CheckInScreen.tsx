import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppPreferences,
  AttendanceRecord,
  CheckAction,
  EmployeeProfile,
  ShiftStatus,
  StampStyle,
} from '../types';
import {
  computeShiftStatus,
  esriSatelliteTileUrl,
  formatCoordinates,
  parseCoordinates,
  renderStampedPhoto,
} from '../utils/stampRenderer';
import {
  CameraIcon,
  CheckIcon,
  CrosshairIcon,
  DownloadIcon,
  FlipIcon,
  PinIcon,
  QrIcon,
  UploadIcon,
  UsersIcon,
} from './Icons';

interface CheckInScreenProps {
  roster: EmployeeProfile[];
  sections: string[];
  preferences: AppPreferences;
  latestRecord?: AttendanceRecord;
  onRecordCreated: (records: AttendanceRecord[]) => void;
}

type StatusMode = 'AUTO' | 'ON TIME' | 'LATE' | 'EARLY';

const STYLE_OPTIONS: { id: StampStyle; label: string }[] = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'group', label: 'Group' },
  { id: 'weekoff', label: 'Week Off' },
  { id: 'qr', label: 'QR' },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export const CheckInScreen: React.FC<CheckInScreenProps> = ({
  roster,
  sections,
  preferences,
  latestRecord,
  onRecordCreated,
}) => {
  const [stampStyle, setStampStyle] = useState<StampStyle>('attendance');
  const [action, setAction] = useState<Exclude<CheckAction, 'WEEK OFF'>>('LOG IN');
  const [statusMode, setStatusMode] = useState<StatusMode>('AUTO');
  const [sectionFilter, setSectionFilter] = useState<string>('ALL');
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    roster[1] ? [roster[1].id] : roster[0] ? [roster[0].id] : []
  );
  const [locationLabel, setLocationLabel] = useState('Kukatpally, Hyderabad, Telangana');
  const [coordinates, setCoordinates] = useState('17.490000° N, 78.410000° E');
  const [stampNote, setStampNote] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraNotice, setCameraNotice] = useState<string>('');
  const [weekOffImageUrl, setWeekOffImageUrl] = useState<string>('');

  const [staffSheetOpen, setStaffSheetOpen] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const mapTileRef = useRef<HTMLImageElement | null>(null);

  const filterSections = useMemo(
    () => ['ALL', ...Array.from(new Set([...sections, ...roster.map((e) => e.teamSection)]))],
    [sections, roster]
  );

  const visibleRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return roster.filter((emp) => {
      if (sectionFilter !== 'ALL' && emp.teamSection !== sectionFilter) return false;
      if (q && !`${emp.id} ${emp.name} ${emp.teamSection}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [roster, sectionFilter, rosterSearch]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => roster.some((e) => e.id === id));
      if (valid.length > 0) return stampStyle === 'group' ? valid : [valid[0]];
      return roster[0] ? [roster[0].id] : [];
    });
  }, [roster, stampStyle]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(''), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraNotice('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraNotice('Live camera unavailable in this browser; using sample scene.');
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraNotice('Camera permission unavailable; using sample scene.');
      setCameraActive(false);
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) void startCamera(next);
  };

  const handleUseLiveGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser.');
      return;
    }
    setGpsStatus('Getting GPS fix...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoordinates(formatCoordinates(pos.coords.latitude, pos.coords.longitude));
        setGpsStatus(`Live GPS (±${Math.round(pos.coords.accuracy)}m)`);
      },
      (err) => {
        setGpsStatus(`GPS unavailable: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleWeekOffFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setWeekOffImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleEmployee = (id: string) => {
    if (stampStyle !== 'group') {
      setSelectedIds([id]);
      setStaffSheetOpen(false);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 20
          ? [...prev, id]
          : prev
    );
  };

  const activeRoster = useMemo(
    () => roster.filter((emp) => selectedIds.includes(emp.id)),
    [roster, selectedIds]
  );

  const isAttendanceStyle =
    stampStyle === 'attendance' || stampStyle === 'group' || stampStyle === 'weekoff';
  const effectiveAction: CheckAction = stampStyle === 'weekoff' ? 'WEEK OFF' : action;
  const previewStatus: ShiftStatus = useMemo(() => {
    if (effectiveAction === 'WEEK OFF') return 'WEEK OFF';
    if (statusMode !== 'AUTO') return statusMode;
    return activeRoster[0] ? computeShiftStatus(activeRoster[0], effectiveAction) : 'ON TIME';
  }, [effectiveAction, statusMode, activeRoster]);

  const sampleBackdropSrc =
    stampStyle === 'group'
      ? '/assets/demo-team.jpg'
      : stampStyle === 'weekoff'
        ? weekOffImageUrl || '/assets/demo-anita.jpg'
        : '/assets/demo-ravi.jpg';

  const satelliteTileUrl = useMemo(() => {
    if (stampStyle === 'weekoff' || stampStyle === 'qr') return '';
    const parsed = parseCoordinates(coordinates) ?? { lat: 17.49, lon: 78.41 };
    return esriSatelliteTileUrl(parsed.lat, parsed.lon, 17);
  }, [coordinates, stampStyle]);

  const handleCaptureStamp = () => {
    if (isAttendanceStyle && activeRoster.length === 0) return;

    const now = new Date();
    const nowFormatted = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const timestamp = `${nowFormatted} IST`;

    const resolveStatus = (emp: EmployeeProfile): ShiftStatus => {
      if (effectiveAction === 'WEEK OFF') return 'WEEK OFF';
      if (statusMode === 'AUTO') return computeShiftStatus(emp, effectiveAction, now);
      return statusMode;
    };

    const targetEmployees = activeRoster.length > 0 ? activeRoster : roster.slice(0, 1);
    const primaryStatus = resolveStatus(targetEmployees[0]);

    let sourceElement: HTMLVideoElement | HTMLImageElement | null = null;
    if (cameraActive && videoRef.current && videoRef.current.readyState >= 2) {
      sourceElement = videoRef.current;
    } else if (previewImgRef.current && previewImgRef.current.complete) {
      sourceElement = previewImgRef.current;
    }

    const stampedDataUrl = renderStampedPhoto({
      sourceElement,
      mapTileElement: mapTileRef.current,
      employees: targetEmployees,
      action: effectiveAction,
      status: primaryStatus,
      timestamp,
      locationLabel,
      coordinates,
      stampStyle,
      stampPosition: preferences.stampPosition,
      photoRatio: preferences.photoRatio,
      note: stampNote.trim() || undefined,
    });

    const created: AttendanceRecord[] = targetEmployees.map((emp, index) => ({
      id: `rec-${Date.now()}-${index}`,
      employeeId: emp.id,
      employeeName: emp.name,
      teamSection: emp.teamSection,
      action: effectiveAction,
      status: resolveStatus(emp),
      timestamp,
      isoTimestamp: now.toISOString(),
      locationLabel:
        effectiveAction === 'WEEK OFF' ? 'Week Off (Location Hidden)' : locationLabel,
      coordinates: effectiveAction === 'WEEK OFF' ? '—' : coordinates,
      photoNote:
        stampNote.trim() ||
        (stampStyle === 'group'
          ? `Group photo (${targetEmployees.length} tagged)`
          : stampStyle === 'weekoff'
            ? 'Week Off entry'
            : stampStyle === 'qr'
              ? 'QR Location stamp'
              : stampStyle === 'satellite'
                ? 'Satellite location stamp'
                : 'Attendance photo stamp'),
      photoDataUrl: stampedDataUrl,
      peopleInPhoto: targetEmployees.length,
      stampStyle,
    }));

    onRecordCreated(created);
    setPreviewPhotoUrl(stampedDataUrl);
    setToastMessage(
      stampStyle === 'satellite' || stampStyle === 'qr'
        ? `Stamped ${stampStyle === 'qr' ? 'QR Location' : 'Satellite'} photo`
        : `Stamped ${effectiveAction} for ${
            targetEmployees.length === 1
              ? targetEmployees[0].name
              : `${targetEmployees.length} staff`
          }`
    );
  };

  const downloadPhoto = (url: string) => {
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `geoziptag-stamp-${Date.now()}.jpg`;
    link.click();
  };

  const liveClockLabel = new Date().toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lastThumbUrl = latestRecord?.photoDataUrl || previewPhotoUrl;

  const staffSummary =
    activeRoster.length === 0
      ? 'Select staff'
      : activeRoster.length === 1
        ? `${activeRoster[0].id} · ${activeRoster[0].name}`
        : `${activeRoster.length} staff selected`;

  const ratioClass =
    preferences.photoRatio === '16:9'
      ? 'ratio-16-9'
      : preferences.photoRatio === '1:1'
        ? 'ratio-1-1'
        : 'ratio-4-3';

  return (
    <div className="camera-stage-wrap">
      {/* Focused Camera Viewfinder */}
      <div className={`viewfinder-frame ${ratioClass}`}>
        <video
          ref={videoRef}
          playsInline
          muted
          className={`viewfinder-media ${cameraActive ? 'visible' : 'hidden'}`}
        />
        {!cameraActive && (
          <img
            ref={previewImgRef}
            src={sampleBackdropSrc}
            alt="Camera viewfinder"
            className="viewfinder-media visible"
          />
        )}
        <div className="viewfinder-vignette" />

        {preferences.showGrid && (
          <div className="rule-of-thirds" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        )}

        {/* Live Stamp Overlay inside Viewfinder */}
        <div
          className={`vf-stamp-preview ${
            preferences.stampPosition === 'top' ? 'pos-top' : 'pos-bottom'
          }`}
        >
          <div className="vf-stamp-radar" aria-hidden="true">
            {stampStyle === 'qr' ? (
              <QrIcon size={22} />
            ) : stampStyle === 'weekoff' ? (
              <PinIcon size={20} />
            ) : (
              <>
                {satelliteTileUrl && (
                  <img
                    ref={mapTileRef}
                    src={satelliteTileUrl}
                    crossOrigin="anonymous"
                    alt=""
                    className="vf-map-tile-img"
                  />
                )}
                <span className="vf-map-pin-center">
                  <PinIcon size={18} />
                </span>
              </>
            )}
          </div>
          <div className="vf-stamp-body">
            <div className="vf-stamp-badges">
              {stampStyle === 'satellite' || stampStyle === 'qr' ? (
                <span className="vf-action-tag">
                  {stampStyle === 'qr' ? 'QR LOCATION' : 'SATELLITE'}
                </span>
              ) : (
                <>
                  <span className="vf-action-tag">{effectiveAction}</span>
                  <span className="vf-status-tag">{previewStatus}</span>
                </>
              )}
              <span className="vf-time-tag">{liveClockLabel} IST</span>
            </div>
            <div className="vf-stamp-location">
              {stampStyle === 'weekoff' ? 'Week Off · GPS Hidden' : locationLabel}
            </div>
            <div className="vf-stamp-coords">
              {stampStyle === 'weekoff' ? 'Privacy mode' : coordinates}
            </div>
            <div className="vf-stamp-person">
              {stampStyle === 'satellite' || stampStyle === 'qr'
                ? stampNote.trim() || 'Tap Location to add note'
                : staffSummary}
            </div>
          </div>
        </div>
      </div>

      {/* Two Clean Context Triggers */}
      <div className="context-bar">
        {isAttendanceStyle && (
          <button
            type="button"
            className="context-pill"
            onClick={() => setStaffSheetOpen(true)}
          >
            <UsersIcon size={16} />
            <span className="context-pill-text">
              <strong>{staffSummary}</strong>
              <small>
                {effectiveAction} · {previewStatus}
              </small>
            </span>
            <span className="context-edit">Change</span>
          </button>
        )}

        {stampStyle !== 'weekoff' && (
          <button
            type="button"
            className="context-pill"
            onClick={() => setLocationSheetOpen(true)}
          >
            <PinIcon size={16} />
            <span className="context-pill-text">
              <strong>{locationLabel}</strong>
              <small>{stampNote.trim() || coordinates}</small>
            </span>
            <span className="context-edit">Edit</span>
          </button>
        )}
      </div>

      {/* 5 Stamp Styles + Shutter Bar */}
      <div className="camera-deck-controls">
        <div className="mode-text-strip" role="tablist" aria-label="Stamp style">
          {STYLE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={stampStyle === opt.id}
              className={`mode-text-btn ${stampStyle === opt.id ? 'active' : ''}`}
              onClick={() => {
                setStampStyle(opt.id);
                if (opt.id !== 'group') {
                  setSelectedIds((prev) =>
                    prev.length > 0 ? [prev[0]] : roster[0] ? [roster[0].id] : []
                  );
                }
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="shutter-controls">
          <div className="shutter-side">
            {lastThumbUrl ? (
              <button
                type="button"
                className="thumb-preview-btn"
                onClick={() => setPreviewPhotoUrl(lastThumbUrl)}
                title="View last stamped photo"
              >
                <img src={lastThumbUrl} alt="Last stamped photo" />
              </button>
            ) : (
              <div className="thumb-empty" aria-hidden="true" />
            )}
          </div>

          <button
            type="button"
            className="shutter-button"
            disabled={isAttendanceStyle && selectedIds.length === 0}
            onClick={handleCaptureStamp}
            aria-label="Capture and stamp photo"
            title="Capture & Stamp"
          >
            <span className="shutter-inner" />
          </button>

          <div className="shutter-side right">
            {stampStyle === 'weekoff' ? (
              <label className="circle-tool-btn" title="Upload Week Off Photo">
                <UploadIcon size={18} />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleWeekOffFile}
                  style={{ display: 'none' }}
                />
              </label>
            ) : (
              <>
                <button
                  type="button"
                  className={`circle-tool-btn ${cameraActive ? 'active' : ''}`}
                  onClick={() => (cameraActive ? stopCamera() : void startCamera())}
                  title={cameraActive ? 'Stop live camera' : 'Start live camera'}
                >
                  <CameraIcon size={18} />
                </button>
                {cameraActive && (
                  <button
                    type="button"
                    className="circle-tool-btn"
                    onClick={handleFlipCamera}
                    title="Flip camera"
                  >
                    <FlipIcon size={18} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {toastMessage && <div className="capture-toast">{toastMessage}</div>}
        {cameraNotice && <p className="subtle-note">{cameraNotice}</p>}
      </div>

      {/* Staff & Action Sheet */}
      {staffSheetOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Select staff and status"
          onClick={() => setStaffSheetOpen(false)}
        >
          <div className="modal-card sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header-row">
              <div>
                <h3 className="card-title">
                  {stampStyle === 'group' ? 'Tag Group (Max 20)' : 'Select Employee'}
                </h3>
                <p className="card-subtitle" style={{ marginBottom: 0 }}>
                  Choose who is in the photo and their log action.
                </p>
              </div>
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={() => setStaffSheetOpen(false)}
              >
                Done
              </button>
            </div>

            {stampStyle !== 'weekoff' && (
              <div className="sheet-controls-stack">
                <div className="segmented-tabs full" role="group" aria-label="Check action">
                  {(['LOG IN', 'LOG OUT'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`seg-tab ${action === item ? 'active' : ''}`}
                      onClick={() => setAction(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>

                <div className="chip-scroll-row">
                  {(['AUTO', 'ON TIME', 'LATE', 'EARLY'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`chip-btn ${statusMode === item ? 'active' : ''}`}
                      onClick={() => setStatusMode(item)}
                    >
                      {item === 'AUTO' ? 'Auto Shift' : item}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              type="search"
              className="text-input"
              placeholder="Search name or ID..."
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              style={{ marginBottom: 10 }}
            />

            <div className="chip-scroll-row" style={{ marginBottom: 10 }}>
              {filterSections.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`chip-btn ${sectionFilter === sec ? 'active' : ''}`}
                  onClick={() => setSectionFilter(sec)}
                >
                  {sec}
                </button>
              ))}
              {stampStyle === 'group' && (
                <button
                  type="button"
                  className="gps-link-btn"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => setSelectedIds(visibleRoster.slice(0, 20).map((e) => e.id))}
                >
                  Select all ({Math.min(visibleRoster.length, 20)})
                </button>
              )}
            </div>

            <div className="staff-list">
              {visibleRoster.map((emp) => {
                const isSelected = selectedIds.includes(emp.id);
                return (
                  <button
                    key={emp.id}
                    type="button"
                    className={`staff-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleEmployee(emp.id)}
                  >
                    <span className="staff-avatar">{getInitials(emp.name)}</span>
                    <span className="staff-meta">
                      <span className="staff-name">
                        {emp.id} · {emp.name}
                      </span>
                      <span className="staff-sub">
                        {emp.teamSection} · {emp.shiftLabel}
                      </span>
                    </span>
                    <span className={`staff-check ${isSelected ? 'checked' : ''}`}>
                      {isSelected && <CheckIcon size={12} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Location, GPS & Note Sheet */}
      {locationSheetOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit location and GPS"
          onClick={() => setLocationSheetOpen(false)}
        >
          <div className="modal-card sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header-row">
              <div>
                <h3 className="card-title">Location, Pin &amp; Note</h3>
                <p className="card-subtitle" style={{ marginBottom: 0 }}>
                  Customize the address, GPS pin, and optional stamp note.
                </p>
              </div>
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={() => setLocationSheetOpen(false)}
              >
                Done
              </button>
            </div>

            <div className="compact-inputs">
              <label className="field-label">
                Place / Site Name
                <input
                  type="text"
                  className="text-input"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                />
              </label>
              <label className="field-label">
                GPS Coordinates
                <input
                  type="text"
                  className="text-input mono-input"
                  value={coordinates}
                  onChange={(e) => setCoordinates(e.target.value)}
                />
              </label>
              <label className="field-label">
                Optional Stamp Note
                <input
                  type="text"
                  className="text-input"
                  placeholder="e.g. Foundation inspection, Block B"
                  maxLength={80}
                  value={stampNote}
                  onChange={(e) => setStampNote(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleUseLiveGps}
              >
                <CrosshairIcon size={15} />
                <span>Use My Live GPS</span>
              </button>
              {gpsStatus && <span className="inline-hint">{gpsStatus}</span>}
            </div>
          </div>
        </div>
      )}

      {/* Stamped Photo Preview Modal */}
      {previewPhotoUrl && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Stamped photo preview"
          onClick={() => setPreviewPhotoUrl('')}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header-row" style={{ marginBottom: 12 }}>
              <div>
                <h3 className="card-title">Stamped Photo</h3>
                <p className="card-subtitle" style={{ marginBottom: 0 }}>
                  {stampStyle.toUpperCase()} · {locationLabel}
                </p>
              </div>
              <div className="mode-pill-group">
                <button
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={() => downloadPhoto(previewPhotoUrl)}
                >
                  <DownloadIcon size={14} />
                  <span>Save JPG</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={() => setPreviewPhotoUrl('')}
                >
                  Close
                </button>
              </div>
            </div>
            <img
              src={previewPhotoUrl}
              alt="Stamped GeoZiptag photo"
              className="stamped-preview-img"
            />
          </div>
        </div>
      )}
    </div>
  );
};
