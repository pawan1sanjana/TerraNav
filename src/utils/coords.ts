/**
 * Coordinate conversion utilities for field mapping operations
 * Supports DD, DMS, UTM, and MGRS formats
 */

// ─── DD ↔ DMS ───

export function ddToDms(lat: number, lng: number): { lat: string; lng: string } {
  const latD = Math.floor(Math.abs(lat));
  const latM = Math.floor((Math.abs(lat) - latD) * 60);
  const latS = ((Math.abs(lat) - latD - latM / 60) * 3600).toFixed(2);
  const lngD = Math.floor(Math.abs(lng));
  const lngM = Math.floor((Math.abs(lng) - lngD) * 60);
  const lngS = ((Math.abs(lng) - lngD - lngM / 60) * 3600).toFixed(2);
  return {
    lat: `${latD}°${latM}'${latS}"${lat >= 0 ? 'N' : 'S'}`,
    lng: `${lngD}°${lngM}'${lngS}"${lng >= 0 ? 'E' : 'W'}`,
  };
}

// ─── DD ↔ UTM ───

export function ddToUtm(lat: number, lng: number): { zone: string; easting: string; northing: string; hemisphere: string } {
  const zoneNum = Math.floor((lng + 180) / 6) + 1;
  const zoneLetter = getUtmLetter(lat);
  const isNorth = lat >= 0;

  const k0 = 0.9996;
  const a = 6378137.0;
  const e2 = 0.00669438;
  const ep2 = e2 / (1 - e2);

  const lon0 = (zoneNum - 1) * 6 - 180 + 3;
  const lon0Rad = (lon0 * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;

  const N = a / Math.sqrt(1 - e2 * Math.sin(latRad) ** 2);
  const T = Math.tan(latRad) ** 2;
  const C = ep2 * Math.cos(latRad) ** 2;
  const A = Math.cos(latRad) * (lngRad - lon0Rad);

  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * latRad
    - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * latRad)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * latRad)
    - (35 * e2 ** 3 / 3072) * Math.sin(6 * latRad));

  let easting = k0 * N * (A + (1 - T + C) * A ** 3 / 6
    + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;

  let northing = k0 * (M + N * Math.tan(latRad) * (A ** 2 / 2
    + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
    + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720));

  if (!isNorth) northing += 10000000;

  return {
    zone: `${zoneNum}${zoneLetter}`,
    easting: easting.toFixed(1),
    northing: northing.toFixed(1),
    hemisphere: isNorth ? 'N' : 'S',
  };
}

function getUtmLetter(lat: number): string {
  const letters = 'CDEFGHJKLMNPQRSTUVWX';
  if (lat >= 72) return 'X';
  if (lat < -80) return 'C';
  const idx = Math.floor((lat + 80) / 8);
  return letters[Math.min(idx, letters.length - 1)];
}

// ─── UTM → MGRS ───

export function utmToMgrs(zone: string, easting: number, northing: number): string {
  const zoneNum = parseInt(zone);
  const colLetters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const rowLetters = 'ABCDEFGHJKLMNPQRSTUV';

  const colIdx = Math.floor(easting / 100000) % 24;
  const rowIdx = Math.floor(northing / 100000) % 20;

  const colLetter = colLetters[colIdx];
  const rowLetter = rowLetters[rowIdx];

  const e10k = Math.floor(easting % 100000);
  const n10k = Math.floor(northing % 100000);

  return `${zoneNum}${zone.slice(-1)} ${colLetter}${rowLetter} ${String(e10k).padStart(5, '0')} ${String(n10k).padStart(5, '0')}`;
}

export function ddToMgrs(lat: number, lng: number): string {
  const utm = ddToUtm(lat, lng);
  return utmToMgrs(utm.zone, parseFloat(utm.easting), parseFloat(utm.northing));
}

// ─── Format coordinate string ───

export function formatCoord(lat: number, lng: number, format: 'dd' | 'dms' | 'utm' | 'mgrs'): string {
  switch (format) {
    case 'dd':
      return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    case 'dms': {
      const dms = ddToDms(lat, lng);
      return `${dms.lat} ${dms.lng}`;
    }
    case 'utm': {
      const utm = ddToUtm(lat, lng);
      return `${utm.zone} ${utm.easting}E ${utm.northing}${utm.hemisphere}`;
    }
    case 'mgrs':
      return ddToMgrs(lat, lng);
    default:
      return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  }
}

// ─── Distance / Area utilities ───

export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function polygonAreaM2(points: [number, number][]): number {
  if (points.length < 3) return 0;
  // Shoelace formula on projected coordinates
  const R = 6371000;
  let area = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const lat1 = (points[i][0] * Math.PI) / 180;
    const lat2 = (points[j][0] * Math.PI) / 180;
    const dLng = ((points[j][1] - points[i][1]) * Math.PI) / 180;
    area += dLng * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  area = Math.abs((area * R * R) / 2);
  return area;
}

export function polylineLengthM(points: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistance(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }
  return total;
}

export function formatDistance(meters: number, unit: 'meters' | 'km' | 'feet' | 'miles'): string {
  switch (unit) {
    case 'km': return `${(meters / 1000).toFixed(3)} km`;
    case 'feet': return `${(meters * 3.28084).toFixed(1)} ft`;
    case 'miles': return `${(meters / 1609.34).toFixed(3)} mi`;
    default: return `${meters.toFixed(1)} m`;
  }
}

export function formatArea(sqMeters: number, unit: 'sqm' | 'hectares' | 'acres' | 'sqft'): string {
  switch (unit) {
    case 'hectares': return `${(sqMeters / 10000).toFixed(4)} ha`;
    case 'acres': return `${(sqMeters / 4046.86).toFixed(4)} ac`;
    case 'sqft': return `${(sqMeters * 10.7639).toFixed(1)} ft²`;
    default: return `${sqMeters.toFixed(1)} m²`;
  }
}

// ─── Bearing ───

export function bearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos((lat2 * Math.PI) / 180);
  const x =
    Math.cos((lat1 * Math.PI) / 180) * Math.sin((lat2 * Math.PI) / 180) -
    Math.sin((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// ─── Grid generation ───

export function generateGridPoints(
  center: [number, number],
  spacingM: number,
  rows: number,
  cols: number
): [number, number][] {
  const points: [number, number][] = [];
  const halfRows = Math.floor(rows / 2);
  const halfCols = Math.floor(cols / 2);

  for (let r = -halfRows; r <= halfRows; r++) {
    for (let c = -halfCols; c <= halfCols; c++) {
      const latOffset = (r * spacingM) / 111320;
      const lngOffset = (c * spacingM) / (111320 * Math.cos((center[0] * Math.PI) / 180));
      points.push([center[0] + latOffset, center[1] + lngOffset]);
    }
  }
  return points;
}

// ─── Sun position (approximate) ───

export function getSunPosition(lat: number, lng: number, date: Date = new Date()): {
  elevation: number;
  azimuth: number;
  sunrise: string;
  sunset: string;
} {
  const dayOfYear = Math.floor(
    (date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86400000
  );
  const declination = 23.45 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));
  const declRad = (declination * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;

  // Hour angle for sunrise/sunset
  const cosHA = -Math.tan(latRad) * Math.tan(declRad);
  const ha = Math.acos(Math.max(-1, Math.min(1, cosHA)));
  const haDeg = (ha * 180) / Math.PI;

  // Approximate sunrise/sunset in local solar time
  const solarNoon = 12 - lng / 15;
  const sunriseH = solarNoon - haDeg / 15;
  const sunsetH = solarNoon + haDeg / 15;

  const formatTime = (h: number): string => {
    const hours = Math.floor(h);
    const mins = Math.round((h - hours) * 60);
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  };

  // Current hour angle
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60;
  const localSolarHours = utcHours + lng / 15;
  const currentHA = ((localSolarHours - 12) * 15 * Math.PI) / 180;

  // Sun elevation
  const sinEl =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(currentHA);
  const elevation = (Math.asin(sinEl) * 180) / Math.PI;

  // Sun azimuth
  const cosAz =
    (Math.sin(declRad) - Math.sin(latRad) * sinEl) /
    (Math.cos(latRad) * Math.cos((elevation * Math.PI) / 180));
  let azimuth = (Math.acos(Math.max(-1, Math.min(1, cosAz))) * 180) / Math.PI;
  if (localSolarHours > 12) azimuth = 360 - azimuth;

  return {
    elevation: Math.round(elevation * 10) / 10,
    azimuth: Math.round(azimuth * 10) / 10,
    sunrise: formatTime(sunriseH),
    sunset: formatTime(sunsetH),
  };
}
