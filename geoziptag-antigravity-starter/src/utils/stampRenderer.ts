import {
  CheckAction,
  EmployeeProfile,
  PhotoRatio,
  ShiftStatus,
  StampPosition,
  StampStyle,
} from '../types';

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

export function esriSatelliteTileUrl(lat: number, lon: number, zoom = 17): string {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n);
  return `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/32246/${zoom}/${y}/${x}`;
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

  const istParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const hourPart = Number(istParts.find((p) => p.type === 'hour')?.value ?? now.getHours());
  const minPart = Number(istParts.find((p) => p.type === 'minute')?.value ?? now.getMinutes());
  const currentMinutes = hourPart * 60 + minPart;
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

export interface StampRenderInput {
  sourceElement: HTMLVideoElement | HTMLImageElement | null;
  mapTileElement?: HTMLImageElement | null;
  employees: EmployeeProfile[];
  action: CheckAction;
  status: ShiftStatus;
  timestamp: string;
  locationLabel: string;
  coordinates: string;
  stampStyle?: StampStyle;
  stampPosition?: StampPosition;
  photoRatio?: PhotoRatio;
  note?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFallbackBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0D266B');
  grad.addColorStop(0.55, '#173A94');
  grad.addColorStop(1, '#081847');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawQrTile(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, seedText: string) {
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, x, y, size, size, 10);
  ctx.fill();

  const pad = 10;
  const cells = 11;
  const cell = (size - pad * 2) / cells;
  ctx.fillStyle = '#071642';

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (r === 1 && c === 1) {
          ctx.fillRect(x + pad + (c0 + c) * cell, y + pad + (r0 + r) * cell, cell, cell);
        } else {
          ctx.fillRect(x + pad + (c0 + c) * cell, y + pad + (r0 + r) * cell, cell * 0.92, cell * 0.92);
        }
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, cells - 3);
  drawFinder(cells - 3, 0);

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inFinder =
        (r < 4 && c < 4) ||
        (r < 4 && c >= cells - 4) ||
        (r >= cells - 4 && c < 4);
      if (inFinder) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      if ((hash >>> 3) % 2 === 0) {
        ctx.fillRect(x + pad + c * cell, y + pad + r * cell, cell * 0.85, cell * 0.85);
      }
    }
  }
}

function drawMapTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  mapTile?: HTMLImageElement | null
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 12);
  ctx.clip();
  if (mapTile && mapTile.complete && mapTile.naturalWidth > 0) {
    ctx.drawImage(mapTile, x, y, size, size);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x, y + size - 15, size, 15);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '600 9px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('© Esri', x + size / 2, y + size - 4);
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = '#0D266B';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.moveTo(x + 12, y + size * 0.32);
    ctx.lineTo(x + size - 10, y + size * 0.48);
    ctx.moveTo(x + size * 0.35, y + 10);
    ctx.lineTo(x + size * 0.56, y + size - 10);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(244, 180, 0, 0.55)';
  ctx.lineWidth = 1.2;
  drawRoundedRect(ctx, x, y, size, size, 12);
  ctx.stroke();

  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.fillStyle = '#F4B400';
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy - 2);
  ctx.lineTo(cx + 8, cy - 2);
  ctx.lineTo(cx, cy + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#071642';
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 3.6, 0, Math.PI * 2);
  ctx.fill();
}

export function renderStampedPhoto(input: StampRenderInput): string {
  const ratio = input.photoRatio ?? '4:3';
  const width = 960;
  const height = ratio === '16:9' ? 540 : ratio === '1:1' ? 960 : 720;
  const style = input.stampStyle ?? 'attendance';
  const position = input.stampPosition ?? 'bottom';

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Photo source
  if (input.sourceElement) {
    const srcW =
      input.sourceElement instanceof HTMLVideoElement
        ? input.sourceElement.videoWidth
        : input.sourceElement.naturalWidth;
    const srcH =
      input.sourceElement instanceof HTMLVideoElement
        ? input.sourceElement.videoHeight
        : input.sourceElement.naturalHeight;

    if (srcW > 0 && srcH > 0) {
      const scale = Math.max(width / srcW, height / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      ctx.drawImage(
        input.sourceElement,
        (width - drawW) / 2,
        (height - drawH) / 2,
        drawW,
        drawH
      );
    } else {
      drawFallbackBackdrop(ctx, width, height);
    }
  } else {
    drawFallbackBackdrop(ctx, width, height);
  }

  // 2. Main card dimensions
  const isGroup = style === 'group' || input.employees.length > 1;
  const groupRows = isGroup ? Math.ceil(Math.min(input.employees.length, 20) / 2) : 0;
  const groupBoxHeight = isGroup ? 34 + groupRows * 22 : 0;
  const cardHeight = 166;
  const totalHeight = cardHeight + (groupBoxHeight ? groupBoxHeight + 10 : 0);
  const cardX = 24;
  const cardW = width - 48;
  const cardY = position === 'top' ? 24 : height - totalHeight - 24;

  ctx.fillStyle = 'rgba(7, 22, 66, 0.91)';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardHeight, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 180, 0, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left tile (QR for 'qr', Map for others)
  const tileSize = cardHeight - 28;
  const tileX = cardX + 14;
  const tileY = cardY + 14;
  if (style === 'qr') {
    drawQrTile(ctx, tileX, tileY, tileSize, `${input.locationLabel}-${input.coordinates}`);
  } else {
    drawMapTile(ctx, tileX, tileY, tileSize, input.mapTileElement);
  }

  const textX = tileX + tileSize + 18;
  const textMaxW = cardX + cardW - textX - 18;

  // Brand tag top-right
  ctx.fillStyle = '#F4B400';
  ctx.font = '800 13px Inter, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('GeoZiptag', cardX + cardW - 18, cardY + 34);
  ctx.textAlign = 'left';

  if (style === 'satellite' || style === 'qr') {
    ctx.fillStyle = '#F4B400';
    drawRoundedRect(ctx, textX, cardY + 18, 122, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#071642';
    ctx.font = '800 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(style === 'qr' ? 'QR LOCATION' : 'SATELLITE', textX + 61, cardY + 35);
    ctx.textAlign = 'left';
  } else {
    const badgeBg =
      input.status === 'ON TIME'
        ? '#1F8A5B'
        : input.status === 'LATE'
          ? '#C97A16'
          : input.status === 'EARLY'
            ? '#2B6CB0'
            : '#6D28D9';

    ctx.fillStyle = '#F4B400';
    drawRoundedRect(ctx, textX, cardY + 18, 102, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#071642';
    ctx.font = '800 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(input.action, textX + 51, cardY + 35);

    ctx.fillStyle = badgeBg;
    drawRoundedRect(ctx, textX + 110, cardY + 18, 108, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(input.status, textX + 164, cardY + 35);
    ctx.textAlign = 'left';
  }

  // Location & Coordinates
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  const locText =
    style === 'weekoff'
      ? 'Week Off Entry (GPS Hidden)'
      : input.locationLabel || 'Location not specified';
  ctx.fillText(locText.slice(0, 52), textX, cardY + 74, textMaxW);

  ctx.fillStyle = '#F4B400';
  ctx.font = '600 13.5px Inter, system-ui, sans-serif';
  const coordText =
    style === 'weekoff'
      ? 'Week Off mode — coordinates hidden'
      : input.coordinates || 'No GPS coordinates';
  ctx.fillText(coordText, textX, cardY + 99, textMaxW);

  // Timestamp + Employee/Note line
  ctx.fillStyle = '#B8C4E0';
  ctx.font = '500 13px Inter, system-ui, sans-serif';
  const empSummary =
    style === 'satellite' || style === 'qr'
      ? input.note
        ? `Note: ${input.note}`
        : input.timestamp
      : isGroup
        ? `${input.employees.length} Staff Tagged · ${input.timestamp}`
        : `${input.employees[0]?.id ?? ''} · ${input.employees[0]?.name ?? ''} · ${input.timestamp}`;
  ctx.fillText(empSummary, textX, cardY + 126, textMaxW);

  if (input.note && style !== 'satellite' && style !== 'qr') {
    ctx.fillStyle = '#93A3C7';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(`Note: ${input.note}`, textX, cardY + 146, textMaxW);
  } else if (style === 'satellite' || style === 'qr') {
    ctx.fillStyle = '#93A3C7';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(
      style === 'qr' ? `Scan QR to open coordinates · ${input.timestamp}` : `${input.timestamp}`,
      textX,
      cardY + 146,
      textMaxW
    );
  }

  // 3. Group No / ID / Name Box underneath card (matching GeoZipTag Group style)
  if (isGroup && input.employees.length > 0) {
    const boxY = cardY + cardHeight + 10;
    ctx.fillStyle = 'rgba(7, 22, 66, 0.91)';
    drawRoundedRect(ctx, cardX, boxY, cardW, groupBoxHeight, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 180, 0, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#F4B400';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    const colW = (cardW - 36) / 2;
    ctx.fillText('No · ID · Name', cardX + 16, boxY + 20);
    if (input.employees.length > 1) {
      ctx.fillText('No · ID · Name', cardX + 20 + colW, boxY + 20);
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    const list = input.employees.slice(0, 20);
    list.forEach((emp, i) => {
      const col = i < groupRows ? 0 : 1;
      const row = i < groupRows ? i : i - groupRows;
      const x = cardX + 16 + col * (colW + 4);
      const y = boxY + 42 + row * 22;
      ctx.fillText(`${i + 1}. ${emp.id} — ${emp.name}`, x, y, colW - 8);
    });
  }

  return canvas.toDataURL('image/jpeg', 0.9);
}
