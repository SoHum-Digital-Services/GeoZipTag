export type CheckAction = 'LOG IN' | 'LOG OUT' | 'WEEK OFF';

export type ShiftStatus = 'ON TIME' | 'LATE' | 'EARLY' | 'WEEK OFF';

export type StampStyle = 'satellite' | 'attendance' | 'group' | 'weekoff' | 'qr';

export type PhotoRatio = '4:3' | '16:9' | '1:1';

export type StampPosition = 'bottom' | 'top';

export type MapLayerType = 'satellite' | 'street';

export type MapZoomLevel = 15 | 16 | 17;

export type TeamSendMode = 'ask' | 'auto' | 'hold';

export interface ShiftRule {
  id: string;
  name: string;
  start: string;
  end: string;
  days: number[];
}

export interface EmployeeProfile {
  id: string;
  name: string;
  teamSection: string;
  shiftId?: string;
  shiftLabel: string;
  shiftStart: string;
  shiftEnd: string;
  weekOffDays?: number[];
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  teamSection: string;
  action: CheckAction;
  status: ShiftStatus;
  timestamp: string;
  isoTimestamp: string;
  locationLabel: string;
  coordinates: string;
  photoNote: string;
  photoUri?: string;
  peopleInPhoto: number;
  stampStyle?: StampStyle;
}

export interface AppPreferences {
  stampPosition: StampPosition;
  photoRatio: PhotoRatio;
  mapLayer: MapLayerType;
  mapZoom: MapZoomLevel;
  showGrid: boolean;
  proCode: string;
}

export interface TeamCloudState {
  joined: boolean;
  teamName: string;
  teamCode: string;
  sendMode: TeamSendMode;
  sendSmallPhotos: boolean;
}
