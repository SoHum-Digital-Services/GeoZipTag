import React, { useState } from 'react';
import { EmployeeProfile, ShiftRule } from '../types';
import { TrashIcon } from './Icons';

interface RosterScreenProps {
  roster: EmployeeProfile[];
  shifts: ShiftRule[];
  sections: string[];
  onAddEmployee: (employee: EmployeeProfile) => void;
  onDeleteEmployee: (id: string) => void;
  onResetRoster: () => void;
  onAddShift: (shift: ShiftRule) => void;
  onDeleteShift: (id: string) => void;
  onAddSection: (name: string) => void;
  onDeleteSection: (name: string) => void;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export const RosterScreen: React.FC<RosterScreenProps> = ({
  roster,
  shifts,
  sections,
  onAddEmployee,
  onDeleteEmployee,
  onResetRoster,
  onAddShift,
  onDeleteShift,
  onAddSection,
  onDeleteSection,
}) => {
  const [subTab, setSubTab] = useState<'employees' | 'shifts'>('employees');
  const [addOpen, setAddOpen] = useState(false);

  // Employee form
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [teamSection, setTeamSection] = useState(sections[0] || 'Field Team');
  const [selectedShiftId, setSelectedShiftId] = useState(shifts[0]?.id || '');
  const [weekOffDays, setWeekOffDays] = useState<number[]>([0]);
  const [error, setError] = useState('');

  // Shift form
  const [shiftName, setShiftName] = useState('');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [shiftDays, setShiftDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [newSection, setNewSection] = useState('');

  const toggleDay = (list: number[], setList: (next: number[]) => void, day: number) => {
    setList(list.includes(day) ? list.filter((d) => d !== day) : [...list, day].sort());
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanId = id.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanId || !cleanName) {
      setError('Employee ID and Name are required.');
      return;
    }
    if (roster.some((emp) => emp.id.toUpperCase() === cleanId)) {
      setError(`Employee ID "${cleanId}" already exists.`);
      return;
    }

    const chosenShift = shifts.find((s) => s.id === selectedShiftId) ?? shifts[0];
    const start = chosenShift?.start ?? '09:00';
    const end = chosenShift?.end ?? '17:00';
    const label = `${chosenShift?.name ?? 'General'} (${start}–${end})`;

    onAddEmployee({
      id: cleanId,
      name: cleanName,
      teamSection: teamSection || 'Field Team',
      shiftId: chosenShift?.id,
      shiftLabel: label,
      shiftStart: start,
      shiftEnd: end,
      weekOffDays,
    });

    setId('');
    setName('');
    setAddOpen(false);
  };

  const handleAddShift = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = shiftName.trim();
    if (!clean) return;
    onAddShift({
      id: `shift-${Date.now()}`,
      name: clean,
      start: shiftStart,
      end: shiftEnd,
      days: shiftDays.length > 0 ? shiftDays : [1, 2, 3, 4, 5],
    });
    setShiftName('');
  };

  const handleAddSection = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSection.trim();
    if (!clean) return;
    onAddSection(clean);
    setNewSection('');
  };

  return (
    <section className="card wide-card">
      <div className="section-header-row">
        <div>
          <h2 className="card-title">Team &amp; Shifts</h2>
          <p className="card-subtitle" style={{ marginBottom: 0 }}>
            {subTab === 'employees'
              ? `${roster.length} team ${roster.length === 1 ? 'member' : 'members'}`
              : `${shifts.length} shifts · ${sections.length} sections`}
          </p>
        </div>

        <div className="segmented-tabs" style={{ minWidth: 230 }}>
          <button
            type="button"
            className={`seg-tab ${subTab === 'employees' ? 'active' : ''}`}
            onClick={() => setSubTab('employees')}
          >
            Employees ({roster.length})
          </button>
          <button
            type="button"
            className={`seg-tab ${subTab === 'shifts' ? 'active' : ''}`}
            onClick={() => setSubTab('shifts')}
          >
            Shifts &amp; Sections
          </button>
        </div>
      </div>

      {subTab === 'employees' ? (
        <>
          <div className="mode-pill-group" style={{ justifyContent: 'flex-end', marginBottom: 12 }}>
            <button type="button" className="btn-secondary btn-compact" onClick={onResetRoster}>
              Reset
            </button>
            <button
              type="button"
              className="btn-primary btn-compact"
              onClick={() => setAddOpen(true)}
            >
              + Add Member
            </button>
          </div>

          <div className="row-list">
            {roster.map((emp) => (
              <div key={emp.id} className="register-row">
                <div className="register-row-main">
                  <span className="staff-avatar">{getInitials(emp.name)}</span>
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {emp.id} · {emp.name}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {emp.teamSection} · {emp.shiftLabel}
                      {emp.weekOffDays && emp.weekOffDays.length > 0
                        ? ` · Off: ${emp.weekOffDays.map((d) => DAY_LABELS[d]).join(', ')}`
                        : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-compact icon-only-btn"
                  disabled={roster.length <= 1}
                  onClick={() => onDeleteEmployee(emp.id)}
                  title={roster.length <= 1 ? 'Keep at least one employee' : 'Remove employee'}
                  aria-label={`Remove ${emp.name}`}
                >
                  <TrashIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="cloud-two-col">
          <div className="setting-box">
            <h3 className="card-title" style={{ fontSize: '0.96rem', marginBottom: 10 }}>
              Shifts
            </h3>
            <div className="row-list" style={{ marginBottom: 12 }}>
              {shifts.map((shift) => (
                <div key={shift.id} className="register-row">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{shift.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {shift.start}–{shift.end} · {shift.days.map((d) => DAY_LABELS[d]).join(', ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary btn-compact icon-only-btn"
                    disabled={shifts.length <= 1}
                    onClick={() => onDeleteShift(shift.id)}
                    aria-label={`Remove shift ${shift.name}`}
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddShift} className="compact-inputs">
              <input
                type="text"
                className="text-input"
                placeholder="New shift name (e.g. Night)"
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
              />
              <div className="roster-two-col">
                <input
                  type="time"
                  className="text-input"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  aria-label="Shift start time"
                />
                <input
                  type="time"
                  className="text-input"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  aria-label="Shift end time"
                />
              </div>
              <div className="chip-scroll-row">
                {DAY_LABELS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    className={`chip-btn ${shiftDays.includes(idx) ? 'active' : ''}`}
                    onClick={() => toggleDay(shiftDays, setShiftDays, idx)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button type="submit" className="btn-primary btn-compact">
                Add Shift
              </button>
            </form>
          </div>

          <div className="setting-box">
            <h3 className="card-title" style={{ fontSize: '0.96rem', marginBottom: 10 }}>
              Team Sections
            </h3>
            <div className="row-list" style={{ marginBottom: 12 }}>
              {sections.map((sec) => (
                <div key={sec} className="register-row">
                  <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{sec}</span>
                  <button
                    type="button"
                    className="btn-secondary btn-compact icon-only-btn"
                    disabled={sections.length <= 1}
                    onClick={() => onDeleteSection(sec)}
                    aria-label={`Remove section ${sec}`}
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddSection} className="inline-action-row">
              <input
                type="text"
                className="text-input"
                placeholder="New section (e.g. Outsourcing)"
                value={newSection}
                onChange={(e) => setNewSection(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-compact">
                Add
              </button>
            </form>
          </div>
        </div>
      )}

      {addOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Add team member"
          onClick={() => setAddOpen(false)}
        >
          <div className="modal-card sheet-card" onClick={(e) => e.stopPropagation()}>
            <div className="section-header-row">
              <div>
                <h3 className="card-title">Add Team Member</h3>
                <p className="card-subtitle" style={{ marginBottom: 0 }}>
                  Used for camera tagging and shift status.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-compact"
                onClick={() => setAddOpen(false)}
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="roster-form-stack">
              <div className="roster-two-col">
                <label className="field-label">
                  Employee ID
                  <input
                    type="text"
                    className="text-input"
                    placeholder="EMP007"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                  />
                </label>
                <label className="field-label">
                  Full Name
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Priya Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              </div>

              <div className="roster-two-col">
                <label className="field-label">
                  Team Section
                  <select
                    className="text-input"
                    value={teamSection}
                    onChange={(e) => setTeamSection(e.target.value)}
                  >
                    {sections.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field-label">
                  Shift
                  <select
                    className="text-input"
                    value={selectedShiftId}
                    onChange={(e) => setSelectedShiftId(e.target.value)}
                  >
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.start}–{s.end})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="field-label">
                <span>Week Off Days</span>
                <div className="chip-scroll-row">
                  {DAY_LABELS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      className={`chip-btn ${weekOffDays.includes(idx) ? 'active' : ''}`}
                      onClick={() => toggleDay(weekOffDays, setWeekOffDays, idx)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="stamp-box" style={{ borderColor: '#C97A16', marginTop: 0 }}>
                  {error}
                </div>
              )}

              <button type="submit" className="btn-primary primary-cta">
                Save Member
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
