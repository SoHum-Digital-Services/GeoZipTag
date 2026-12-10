import React, { useEffect, useState } from 'react';
import {
  AppPreferences,
  AttendanceRecord,
  EmployeeProfile,
  ShiftRule,
  TeamCloudState,
} from './types';
import {
  DEFAULT_SECTIONS,
  DEFAULT_SHIFTS,
  INITIAL_RECORDS,
  TEAM_ROSTER,
} from './sampleData';
import { CheckInScreen } from './components/CheckInScreen';
import { RegisterScreen } from './components/RegisterScreen';
import { ReportsScreen } from './components/ReportsScreen';
import { RosterScreen } from './components/RosterScreen';
import { SettingsModal } from './components/SettingsModal';
import {
  loadPreferences,
  loadRecords,
  loadRoster,
  loadSections,
  loadShifts,
  loadTeamCloud,
  savePreferences,
  saveRecords,
  saveRoster,
  saveSections,
  saveShifts,
  saveTeamCloud,
} from './utils/storage';
import {
  CameraIcon,
  ListIcon,
  ReportIcon,
  SettingsIcon,
  UsersIcon,
} from './components/Icons';

type ActiveTab = 'checkin' | 'register' | 'reports' | 'roster';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('checkin');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [records, setRecords] = useState<AttendanceRecord[]>(() => loadRecords());
  const [roster, setRoster] = useState<EmployeeProfile[]>(() => loadRoster());
  const [shifts, setShifts] = useState<ShiftRule[]>(() => loadShifts());
  const [sections, setSections] = useState<string[]>(() => loadSections());
  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [teamCloud, setTeamCloud] = useState<TeamCloudState>(() => loadTeamCloud());

  useEffect(() => saveRecords(records), [records]);
  useEffect(() => saveRoster(roster), [roster]);
  useEffect(() => saveShifts(shifts), [shifts]);
  useEffect(() => saveSections(sections), [sections]);
  useEffect(() => savePreferences(preferences), [preferences]);
  useEffect(() => saveTeamCloud(teamCloud), [teamCloud]);

  const handleRecordCreated = (newRecords: AttendanceRecord[]) => {
    setRecords((prev) => [...newRecords, ...prev]);
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((item) => item.id !== id));
  };

  const handleResetDemo = () => setRecords(INITIAL_RECORDS);

  const handleAddEmployee = (emp: EmployeeProfile) => {
    setRoster((prev) => [...prev, emp]);
  };

  const handleDeleteEmployee = (id: string) => {
    setRoster((prev) => (prev.length > 1 ? prev.filter((emp) => emp.id !== id) : prev));
  };

  const handleResetRoster = () => {
    setRoster(TEAM_ROSTER);
    setShifts(DEFAULT_SHIFTS);
    setSections(DEFAULT_SECTIONS);
  };

  const handleAddShift = (shift: ShiftRule) => {
    setShifts((prev) => [...prev, shift]);
  };

  const handleDeleteShift = (id: string) => {
    setShifts((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== id) : prev));
  };

  const handleAddSection = (name: string) => {
    setSections((prev) => (prev.includes(name) ? prev : [...prev, name]));
  };

  const handleDeleteSection = (name: string) => {
    setSections((prev) => (prev.length > 1 ? prev.filter((s) => s !== name) : prev));
  };

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="brand-mark">
            <img
              src="/assets/app-icon.png"
              alt="GeoZiptag"
              className="brand-icon-img"
            />
            <span className="brand-title">GeoZiptag</span>
          </div>

          <div className="topbar-right">
            <nav className="segmented-nav" aria-label="Primary Views">
              <button
                type="button"
                className={`seg-nav-btn ${activeTab === 'checkin' ? 'active' : ''}`}
                onClick={() => setActiveTab('checkin')}
              >
                <CameraIcon size={15} />
                <span>Camera</span>
              </button>
              <button
                type="button"
                className={`seg-nav-btn ${activeTab === 'register' ? 'active' : ''}`}
                onClick={() => setActiveTab('register')}
              >
                <ListIcon size={15} />
                <span>Register</span>
                <span className="nav-badge">{records.length}</span>
              </button>
              <button
                type="button"
                className={`seg-nav-btn ${activeTab === 'reports' ? 'active' : ''}`}
                onClick={() => setActiveTab('reports')}
              >
                <ReportIcon size={15} />
                <span>Reports</span>
              </button>
              <button
                type="button"
                className={`seg-nav-btn ${activeTab === 'roster' ? 'active' : ''}`}
                onClick={() => setActiveTab('roster')}
              >
                <UsersIcon size={15} />
                <span>Team</span>
              </button>
            </nav>

            <button
              type="button"
              className="circle-tool-btn settings-gear-btn"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open Settings"
              title="Settings"
            >
              <SettingsIcon size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="content-grid">
        {activeTab === 'checkin' && (
          <CheckInScreen
            roster={roster}
            sections={sections}
            preferences={preferences}
            latestRecord={records[0]}
            onRecordCreated={handleRecordCreated}
          />
        )}
        {activeTab === 'register' && (
          <RegisterScreen
            records={records}
            teamCloud={teamCloud}
            onUpdateCloud={setTeamCloud}
            onDeleteRecord={handleDeleteRecord}
            onResetDemo={handleResetDemo}
          />
        )}
        {activeTab === 'reports' && <ReportsScreen latestRecord={records[0]} />}
        {activeTab === 'roster' && (
          <RosterScreen
            roster={roster}
            shifts={shifts}
            sections={sections}
            onAddEmployee={handleAddEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onResetRoster={handleResetRoster}
            onAddShift={handleAddShift}
            onDeleteShift={handleDeleteShift}
            onAddSection={handleAddSection}
            onDeleteSection={handleDeleteSection}
          />
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          preferences={preferences}
          onUpdate={setPreferences}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
};

export default App;
