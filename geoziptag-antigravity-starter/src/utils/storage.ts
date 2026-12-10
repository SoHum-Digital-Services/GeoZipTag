import {
  AppPreferences,
  AttendanceRecord,
  EmployeeProfile,
  ShiftRule,
  TeamCloudState,
} from '../types';
import {
  DEFAULT_SECTIONS,
  DEFAULT_SHIFTS,
  INITIAL_RECORDS,
  TEAM_ROSTER,
} from '../sampleData';

const RECORDS_KEY = 'geoziptag_starter_records_v1';
const ROSTER_KEY = 'geoziptag_starter_roster_v1';
const SHIFTS_KEY = 'geoziptag_starter_shifts_v1';
const SECTIONS_KEY = 'geoziptag_starter_sections_v1';
const PREFS_KEY = 'geoziptag_starter_prefs_v1';
const CLOUD_KEY = 'geoziptag_starter_cloud_v1';

export const DEFAULT_PREFERENCES: AppPreferences = {
  stampPosition: 'bottom',
  photoRatio: '4:3',
  showGrid: false,
  proCode: '',
};

export const DEFAULT_TEAM_CLOUD: TeamCloudState = {
  joined: false,
  teamName: '',
  teamCode: '',
  sendMode: 'ask',
  sendSmallPhotos: true,
};

function safeLoad<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSave<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export function loadRecords(): AttendanceRecord[] {
  const data = safeLoad<AttendanceRecord[]>(RECORDS_KEY, INITIAL_RECORDS);
  return Array.isArray(data) ? data : INITIAL_RECORDS;
}

export function saveRecords(records: AttendanceRecord[]): void {
  safeSave(RECORDS_KEY, records);
}

export function loadRoster(): EmployeeProfile[] {
  const data = safeLoad<EmployeeProfile[]>(ROSTER_KEY, TEAM_ROSTER);
  return Array.isArray(data) && data.length > 0 ? data : TEAM_ROSTER;
}

export function saveRoster(roster: EmployeeProfile[]): void {
  safeSave(ROSTER_KEY, roster);
}

export function loadShifts(): ShiftRule[] {
  const data = safeLoad<ShiftRule[]>(SHIFTS_KEY, DEFAULT_SHIFTS);
  return Array.isArray(data) && data.length > 0 ? data : DEFAULT_SHIFTS;
}

export function saveShifts(shifts: ShiftRule[]): void {
  safeSave(SHIFTS_KEY, shifts);
}

export function loadSections(): string[] {
  const data = safeLoad<string[]>(SECTIONS_KEY, DEFAULT_SECTIONS);
  return Array.isArray(data) && data.length > 0 ? data : DEFAULT_SECTIONS;
}

export function saveSections(sections: string[]): void {
  safeSave(SECTIONS_KEY, sections);
}

export function loadPreferences(): AppPreferences {
  const data = safeLoad<Partial<AppPreferences>>(PREFS_KEY, DEFAULT_PREFERENCES);
  return { ...DEFAULT_PREFERENCES, ...data };
}

export function savePreferences(prefs: AppPreferences): void {
  safeSave(PREFS_KEY, prefs);
}

export function loadTeamCloud(): TeamCloudState {
  const data = safeLoad<Partial<TeamCloudState>>(CLOUD_KEY, DEFAULT_TEAM_CLOUD);
  return { ...DEFAULT_TEAM_CLOUD, ...data };
}

export function saveTeamCloud(cloud: TeamCloudState): void {
  safeSave(CLOUD_KEY, cloud);
}
