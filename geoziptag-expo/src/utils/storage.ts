import AsyncStorage from '@react-native-async-storage/async-storage';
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

const KEYS = {
  records: 'geoziptag_expo_records_v1',
  roster: 'geoziptag_expo_roster_v1',
  shifts: 'geoziptag_expo_shifts_v1',
  sections: 'geoziptag_expo_sections_v1',
  prefs: 'geoziptag_expo_prefs_v1',
  cloud: 'geoziptag_expo_cloud_v1',
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  stampPosition: 'bottom',
  photoRatio: '4:3',
  mapLayer: 'satellite',
  mapZoom: 17,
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

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

export async function loadAllState() {
  const [records, roster, shifts, sections, preferences, teamCloud] = await Promise.all([
    readJson<AttendanceRecord[]>(KEYS.records, INITIAL_RECORDS),
    readJson<EmployeeProfile[]>(KEYS.roster, TEAM_ROSTER),
    readJson<ShiftRule[]>(KEYS.shifts, DEFAULT_SHIFTS),
    readJson<string[]>(KEYS.sections, DEFAULT_SECTIONS),
    readJson<AppPreferences>(KEYS.prefs, DEFAULT_PREFERENCES),
    readJson<TeamCloudState>(KEYS.cloud, DEFAULT_TEAM_CLOUD),
  ]);
  return {
    records: Array.isArray(records) ? records : INITIAL_RECORDS,
    roster: Array.isArray(roster) && roster.length > 0 ? roster : TEAM_ROSTER,
    shifts: Array.isArray(shifts) && shifts.length > 0 ? shifts : DEFAULT_SHIFTS,
    sections: Array.isArray(sections) && sections.length > 0 ? sections : DEFAULT_SECTIONS,
    preferences: { ...DEFAULT_PREFERENCES, ...preferences },
    teamCloud: { ...DEFAULT_TEAM_CLOUD, ...teamCloud },
  };
}

export const persistRecords = (v: AttendanceRecord[]) => writeJson(KEYS.records, v);
export const persistRoster = (v: EmployeeProfile[]) => writeJson(KEYS.roster, v);
export const persistShifts = (v: ShiftRule[]) => writeJson(KEYS.shifts, v);
export const persistSections = (v: string[]) => writeJson(KEYS.sections, v);
export const persistPreferences = (v: AppPreferences) => writeJson(KEYS.prefs, v);
export const persistTeamCloud = (v: TeamCloudState) => writeJson(KEYS.cloud, v);
