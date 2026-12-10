import { CheckAction, EmployeeProfile, ShiftStatus } from '../types';

export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(6)}° ${latDir}, ${Math.abs(lng).toFixed(6)}° ${lngDir}`;
}

export function parseCoordinates(coords: string): { lat: number; lon: number } | null {
  const match = coords.match(
    /(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*,\s*(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?/i
  );
  if (!match) return null;
  let lat = parseFloat(match[1]);
  let lon = parseFloat(match[3]);
  if (match[2]?.toUpperCase() === 'S') lat = -Math.abs(lat);
  if (match[4]?.toUpperCase() === 'W') lon = -Math.abs(lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

const WAYBACK_BASE =
  'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/32246';
const STREET_BASE =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile';

export function esriSatelliteTileUrl(lat: number, lon: number, zoom = 15): string {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n);
  return `${WAYBACK_BASE}/${zoom}/${y}/${x}`;
}

export function esriCenteredGrid(
  lat: number,
  lon: number,
  boxSize = 76,
  tileSize = 112,
  zoom = 15,
  layer: 'satellite' | 'street' = 'satellite'
): {
  tiles: { key: string; url: string; colOffset: number; rowOffset: number }[];
  gridLeft: number;
  gridTop: number;
} {
  const n = Math.pow(2, zoom);
  const tileX = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const tileY = ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n;

  const cx = Math.floor(tileX);
  const cy = Math.floor(tileY);
  const fx = tileX - cx;
  const fy = tileY - cy;

  const col0 = fx < 0.5 ? cx - 1 : cx;
  const row0 = fy < 0.5 ? cy - 1 : cy;

  const px = (tileX - col0) * tileSize;
  const py = (tileY - row0) * tileSize;
  const baseUrl = layer === 'street' ? STREET_BASE : WAYBACK_BASE;

  const tiles: { key: string; url: string; colOffset: number; rowOffset: number }[] = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const col = (((col0 + c) % n) + n) % n;
      const row = Math.max(0, Math.min(n - 1, row0 + r));
      tiles.push({
        key: `${layer}-${zoom}-${row}-${col}`,
        url: `${baseUrl}/${zoom}/${row}/${col}`,
        colOffset: c,
        rowOffset: r,
      });
    }
  }

  return {
    tiles,
    gridLeft: boxSize / 2 - px,
    gridTop: boxSize / 2 - py,
  };
}

export function computeShiftStatus(
  emp: EmployeeProfile,
  action: CheckAction,
  now: Date = new Date()
): ShiftStatus {
  if (action === 'WEEK OFF') return 'WEEK OFF';

  const targetTime = action === 'LOG IN' ? emp.shiftStart : emp.shiftEnd;
  const [hoursStr, minsStr] = targetTime.split(':');
  const targetMinutes = Number(hoursStr) * 60 + Number(minsStr);

  // Convert to IST minutes cleanly without relying on Intl.formatToParts differences on Hermes
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const istDate = new Date(utcMs + 5.5 * 3600 * 1000);
  const currentMinutes = istDate.getHours() * 60 + istDate.getMinutes();
  const diff = currentMinutes - targetMinutes;

  if (action === 'LOG IN') {
    if (diff < -15) return 'EARLY';
    if (diff > 10) return 'LATE';
    return 'ON TIME';
  }

  if (diff < -10) return 'EARLY';
  if (diff > 30) return 'LATE';
  return 'ON TIME';
}

export function formatIstTimestamp(now: Date = new Date()): string {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utcMs + 5.5 * 3600 * 1000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = ist.getDate();
  const month = months[ist.getMonth()];
  const year = ist.getFullYear();
  let hours = ist.getHours();
  const mins = String(ist.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${month} ${year}, ${hours}:${mins} ${ampm} IST`;
}

export function formatIstClock(now: Date = new Date()): string {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utcMs + 5.5 * 3600 * 1000);
  let hours = ist.getHours();
  const mins = String(ist.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm} IST`;
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
