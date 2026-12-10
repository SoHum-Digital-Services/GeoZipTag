import React, { useState } from 'react';
import { AttendanceRecord } from '../types';
import { PrinterIcon, UploadIcon } from './Icons';

interface ReportsScreenProps {
  latestRecord?: AttendanceRecord;
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({ latestRecord }) => {
  const [reportType, setReportType] = useState<'single' | 'comparison'>('single');
  const [company, setCompany] = useState('SoHum Digital Services');
  const [project, setProject] = useState('Site Inspection & Attendance');
  const [location, setLocation] = useState(
    latestRecord?.locationLabel || 'Kukatpally, Hyderabad, Telangana'
  );
  const [notes, setNotes] = useState(
    'Verified on-site progress and team attendance stamp.'
  );
  const [logoUrl, setLogoUrl] = useState<string>('/assets/app-icon.png');
  const [primaryPhotoUrl, setPrimaryPhotoUrl] = useState<string>(
    latestRecord?.photoDataUrl || '/assets/demo-ravi.jpg'
  );
  const [beforePhotoUrl, setBeforePhotoUrl] = useState<string>('/assets/demo-ravi.jpg');
  const [afterPhotoUrl, setAfterPhotoUrl] = useState<string>(
    latestRecord?.photoDataUrl || '/assets/demo-team.jpg'
  );

  const readFileInto = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setter(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="reports-layout">
      <section className="card">
        <div className="section-header-row">
          <div>
            <h2 className="card-title">Photo Report</h2>
            <p className="card-subtitle" style={{ marginBottom: 0 }}>
              Generate a clean single-photo or before-and-after PDF report.
            </p>
          </div>
          <button
            type="button"
            className="btn-primary btn-compact"
            onClick={() => window.print()}
          >
            <PrinterIcon size={14} />
            <span>Print / PDF</span>
          </button>
        </div>

        <div className="segmented-tabs" style={{ marginBottom: 14 }}>
          <button
            type="button"
            className={`seg-tab ${reportType === 'single' ? 'active' : ''}`}
            onClick={() => setReportType('single')}
          >
            Single Photo
          </button>
          <button
            type="button"
            className={`seg-tab ${reportType === 'comparison' ? 'active' : ''}`}
            onClick={() => setReportType('comparison')}
          >
            Before &amp; After
          </button>
        </div>

        <div className="compact-inputs">
          <div className="roster-two-col">
            <label className="field-label">
              Company Name
              <input
                type="text"
                className="text-input"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
              />
            </label>
            <label className="field-label">
              Project Title
              <input
                type="text"
                className="text-input"
                value={project}
                onChange={(e) => setProject(e.target.value)}
              />
            </label>
          </div>

          <label className="field-label">
            Site Location
            <input
              type="text"
              className="text-input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </label>

          <label className="field-label">
            Inspection Notes
            <textarea
              className="text-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          <div className="report-upload-row">
            <label className="btn-secondary btn-compact">
              <UploadIcon size={14} />
              <span>Company Logo</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => readFileInto(e, setLogoUrl)}
                style={{ display: 'none' }}
              />
            </label>

            {reportType === 'single' ? (
              <label className="btn-secondary btn-compact">
                <UploadIcon size={14} />
                <span>Choose Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => readFileInto(e, setPrimaryPhotoUrl)}
                  style={{ display: 'none' }}
                />
              </label>
            ) : (
              <>
                <label className="btn-secondary btn-compact">
                  <UploadIcon size={14} />
                  <span>Before Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => readFileInto(e, setBeforePhotoUrl)}
                    style={{ display: 'none' }}
                  />
                </label>
                <label className="btn-secondary btn-compact">
                  <UploadIcon size={14} />
                  <span>After Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => readFileInto(e, setAfterPhotoUrl)}
                    style={{ display: 'none' }}
                  />
                </label>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Live Printable Report Sheet */}
      <section className="report-sheet" aria-label="Report preview">
        <header className="report-sheet-head">
          <div className="report-sheet-brand">
            {logoUrl && <img src={logoUrl} alt="Company logo" className="report-logo" />}
            <div>
              <h3>{company || 'Company Name'}</h3>
              <p>{project || 'Project Report'}</p>
            </div>
          </div>
          <span className="report-date">
            {new Date().toLocaleDateString('en-IN', { dateStyle: 'medium' })}
          </span>
        </header>

        <div className="report-meta-strip">
          <strong>Location:</strong> {location || '—'}
        </div>

        {reportType === 'single' ? (
          <div className="report-single-frame">
            <img src={primaryPhotoUrl} alt="Report primary photo" />
          </div>
        ) : (
          <div className="report-compare-grid">
            <figure>
              <img src={beforePhotoUrl} alt="Before photo" />
              <figcaption>BEFORE</figcaption>
            </figure>
            <figure>
              <img src={afterPhotoUrl} alt="After photo" />
              <figcaption>AFTER</figcaption>
            </figure>
          </div>
        )}

        <div className="report-notes-box">
          <strong>Notes</strong>
          <p>{notes || 'No notes provided.'}</p>
        </div>

        <footer className="report-sheet-foot">
          Generated with GeoZiptag · Photo &amp; GPS Verification
        </footer>
      </section>
    </div>
  );
};
