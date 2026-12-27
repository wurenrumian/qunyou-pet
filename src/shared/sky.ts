/**
 * Offline sky, sun and moon maths for the settings scene (T-0034).
 *
 * Pure functions only: no DOM, no Node, no network. The panel resolves the
 * device IANA time zone plus an approximate offline location, feeds `Date`
 * instants and renders the resulting state. All solar maths follows the NOAA /
 * Meeus low-precision equations, accurate to roughly ±2 minutes for sunrise
 * and sunset outside the polar circles; polar day / polar night are reported
 * explicitly as `polar` with null sunrise / sunset.
 */

export type SkyKind = 'dawn' | 'day' | 'dusk' | 'night';

export type MoonPhaseKey =
  | 'new'
  | 'waxing-crescent'
  | 'first-quarter'
  | 'waxing-gibbous'
  | 'full'
  | 'waning-gibbous'
  | 'last-quarter'
  | 'waning-crescent';

export interface SkyLocation {
  latitude: number;
  longitude: number;
}

export type SkyLocationSource = 'explicit' | 'timezone' | 'meridian';

export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface SolarDay {
  /** Local calendar date in the requested time zone, YYYY-MM-DD. */
  localDate: string;
  sunrise: Date | null;
  sunset: Date | null;
  solarNoon: Date;
  /** `day` = midnight sun, `night` = polar night, null = normal rise/set. */
  polar: 'day' | 'night' | null;
}

export interface MoonInfo {
  /** Synodic phase in [0, 1): 0 = new moon, 0.5 = full moon. */
  phase: number;
  /** Days since the last new moon. */
  ageDays: number;
  /** Illuminated fraction in [0, 1]. */
  illumination: number;
  waxing: boolean;
  key: MoonPhaseKey;
  label: string;
}

export interface SkyOptions {
  /** IANA time zone, e.g. "Asia/Shanghai". Falls back to the host zone. */
  timeZone?: string;
  /** Explicit coordinates for tests / deterministic callers. */
  latitude?: number;
  longitude?: number;
}

export interface SkyState {
  now: Date;
  kind: SkyKind;
  sunAltitude: number;
  sunrise: Date | null;
  sunset: Date | null;
  solarNoon: Date;
  polar: 'day' | 'night' | null;
  /** Next boundary where the scene state or readout can change (always > now). */
  nextChange: Date;
  moon: MoonInfo;
  location: SkyLocation;
  locationSource: SkyLocationSource;
  timeZone: string | undefined;
  /** 0..1 from sunrise to sunset when the sun is up, otherwise null. */
  dayProgress: number | null;
  /** 0..1 from evening sunset to next morning sunrise (0.5 when unknown/polar). */
  nightProgress: number;
}

interface Ymd {
  year: number;
  month: number;
  day: number;
}

const RAD = Math.PI / 180;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const J2000_JD = 2_451_545.0;
const SYNODIC_MONTH_DAYS = 29.530588853;
/** 2000-01-06 18:14 UTC new moon (Meeus). */
const NEW_MOON_EPOCH_JD = 2_451_550.09765;
/** Civil twilight window used for the dawn / dusk scene states. */
export const TWILIGHT_MINUTES = 45;
/** Standard refraction at the horizon (sunrise/sunset definition). */
const SUNRISE_ZENITH_DEG = 90.833;

export const SKY_KIND_LABELS: Record<SkyKind, string> = {
  dawn: '黎明',
  day: '白天',
  dusk: '黄昏',
  night: '夜晚',
};

const MOON_PHASES: readonly { key: MoonPhaseKey; label: string }[] = [
  { key: 'new', label: '新月' },
  { key: 'waxing-crescent', label: '娥眉月' },
  { key: 'first-quarter', label: '上弦月' },
  { key: 'waxing-gibbous', label: '盈凸月' },
  { key: 'full', label: '满月' },
  { key: 'waning-gibbous', label: '亏凸月' },
  { key: 'last-quarter', label: '下弦月' },
  { key: 'waning-crescent', label: '残月' },
];

/**
 * Common IANA zones mapped to a representative city. This is the offline
 * "approximate coordinates" source: sunrise/sunset are computed for the city
 * near the zone's clock meridian, not for the owner's exact address.
 */
const TIMEZONE_LOCATIONS: Readonly<Record<string, readonly [number, number]>> = {
  'Asia/Shanghai': [31.23, 121.47],
  'Asia/Chongqing': [29.56, 106.55],
  'Asia/Harbin': [45.8, 126.53],
  'Asia/Urumqi': [43.83, 87.62],
  'Asia/Hong_Kong': [22.32, 114.17],
  'Asia/Macau': [22.2, 113.55],
  'Asia/Taipei': [25.03, 121.56],
  'Asia/Tokyo': [35.68, 139.69],
  'Asia/Seoul': [37.57, 126.98],
  'Asia/Singapore': [1.35, 103.82],
  'Asia/Bangkok': [13.75, 100.5],
  'Asia/Kolkata': [28.61, 77.21],
  'Asia/Calcutta': [28.61, 77.21],
  'Asia/Dubai': [25.2, 55.27],
  'Asia/Jerusalem': [31.77, 35.21],
  'Asia/Jakarta': [-6.21, 106.85],
  'Asia/Manila': [14.6, 120.98],
  'Asia/Ho_Chi_Minh': [10.82, 106.63],
  'Europe/London': [51.51, -0.13],
  'Europe/Dublin': [53.35, -6.26],
  'Europe/Paris': [48.86, 2.35],
  'Europe/Berlin': [52.52, 13.4],
  'Europe/Madrid': [40.42, -3.7],
  'Europe/Rome': [41.9, 12.5],
  'Europe/Amsterdam': [52.37, 4.9],
  'Europe/Stockholm': [59.33, 18.07],
  'Europe/Warsaw': [52.23, 21.01],
  'Europe/Moscow': [55.75, 37.62],
  'Europe/Kyiv': [50.45, 30.52],
  'Europe/Istanbul': [41.01, 28.98],
  'America/New_York': [40.71, -74.01],
  'America/Chicago': [41.88, -87.63],
  'America/Denver': [39.74, -104.99],
  'America/Phoenix': [33.45, -112.07],
  'America/Los_Angeles': [34.05, -118.24],
  'America/Anchorage': [61.22, -149.9],
  'America/Toronto': [43.65, -79.38],
  'America/Vancouver': [49.28, -123.12],
  'America/Mexico_City': [19.43, -99.13],
  'America/Sao_Paulo': [-23.55, -46.63],
  'America/Argentina/Buenos_Aires': [-34.6, -58.38],
  'Australia/Sydney': [-33.87, 151.21],
  'Australia/Melbourne': [-37.81, 144.96],
  'Australia/Brisbane': [-27.47, 153.03],
  'Australia/Perth': [-31.95, 115.86],
  'Pacific/Auckland': [-36.85, 174.76],
  'Pacific/Honolulu': [21.31, -157.86],
  'Africa/Cairo': [30.04, 31.24],
  'Africa/Johannesburg': [-26.2, 28.05],
  'Africa/Lagos': [6.52, 3.38],
  'Africa/Nairobi': [-1.29, 36.82],
};

const formatterCache = new Map<string, Intl.DateTimeFormat | null>();

function resolveZone(timeZone: string | undefined): string | undefined {
  if (!timeZone) return undefined;
  if (formatterCache.has(timeZone)) return formatterCache.get(timeZone) ? timeZone : undefined;
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    formatter = null;
  }
  formatterCache.set(timeZone, formatter);
  return formatter ? timeZone : undefined;
}

/** IANA time zone reported by the host runtime, if any. */
export function hostTimeZone(): string | undefined {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return resolveZone(zone);
  } catch {
    return undefined;
  }
}

function zoneFormatter(timeZone: string | undefined): Intl.DateTimeFormat | null {
  if (!timeZone) return null;
  const cached = formatterCache.get(timeZone);
  if (cached !== undefined) return cached;
  resolveZone(timeZone);
  return formatterCache.get(timeZone) ?? null;
}

function readParts(formatter: Intl.DateTimeFormat, date: Date): LocalDateParts {
  const values: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

/** Local wall-clock parts of an instant in the given IANA zone (or host zone). */
export function localDateParts(date: Date, timeZone?: string): LocalDateParts {
  const zone = resolveZone(timeZone);
  const formatter = zone ? zoneFormatter(zone) : null;
  if (formatter) return readParts(formatter, date);
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

/**
 * Offset of the zone's local clock from UTC at `date`, in minutes east of UTC
 * (Asia/Shanghai → +480). Includes daylight saving when active.
 */
export function timeZoneOffsetMinutes(timeZone: string | undefined, date: Date): number {
  const zone = resolveZone(timeZone);
  const formatter = zone ? zoneFormatter(zone) : null;
  if (!formatter) return -date.getTimezoneOffset();
  const p = readParts(formatter, date);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const actual = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((wallAsUtc - actual) / MS_PER_MINUTE);
}

/** Convert a wall-clock time in the zone to the corresponding UTC instant. */
export function zonedWallTimeToDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone?: string,
): Date {
  const zone = resolveZone(timeZone);
  if (!zone) return new Date(year, month - 1, day, hour, minute, 0, 0);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let offset = timeZoneOffsetMinutes(zone, new Date(wallAsUtc));
  let instant = wallAsUtc - offset * MS_PER_MINUTE;
  const refined = timeZoneOffsetMinutes(zone, new Date(instant));
  if (refined !== offset) {
    offset = refined;
    instant = wallAsUtc - offset * MS_PER_MINUTE;
  }
  return new Date(instant);
}

function ymdAddDays(date: Ymd, days: number): Ymd {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days, 12, 0, 0));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

function formatYmd(date: Ymd): string {
  return `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

/**
 * Offline approximate coordinates for a time zone.
 * Known zones use a representative city; unknown zones fall back to the
 * standard-time clock meridian (derived from the smaller Jan/Jul UTC offset)
 * at latitude 30°N. This keeps sunrise/sunset tied to the device time zone
 * without network requests, GPS permission or a location form.
 */
export function approximateLocation(
  timeZone: string | undefined,
  date: Date,
): SkyLocation & { source: 'timezone' | 'meridian' } {
  const zone = resolveZone(timeZone);
  if (zone) {
    const entry = TIMEZONE_LOCATIONS[zone];
    if (entry) {
      return { latitude: entry[0], longitude: entry[1], source: 'timezone' };
    }
    const parts = localDateParts(date, zone);
    const january = new Date(Date.UTC(parts.year, 0, 15, 12));
    const july = new Date(Date.UTC(parts.year, 6, 15, 12));
    const standardOffset = Math.min(
      timeZoneOffsetMinutes(zone, january),
      timeZoneOffsetMinutes(zone, july),
    );
    return {
      latitude: 30,
      longitude: Math.max(-180, Math.min(180, standardOffset / 4)),
      source: 'meridian',
    };
  }
  return { latitude: 30, longitude: 0, source: 'meridian' };
}

function julianDate(date: Date): number {
  return date.getTime() / MS_PER_DAY + 2440587.5;
}

function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

interface SolarPosition {
  declination: number;
  eqTime: number;
}

/** NOAA solar declination (degrees) and equation of time (minutes) at a Julian day. */
function solarPosition(jd: number): SolarPosition {
  const t = (jd - J2000_JD) / 36525;
  const meanLongitude = mod(280.46646 + t * (36000.76983 + 0.0003032 * t), 360);
  const meanAnomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const mRad = meanAnomaly * RAD;
  const center =
    Math.sin(mRad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * mRad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * mRad) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const apparentLongitude = meanLongitude + center - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const meanObliquity =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(omega * RAD);
  const declination =
    Math.asin(Math.sin(obliquity * RAD) * Math.sin(apparentLongitude * RAD)) / RAD;
  const y = Math.tan((obliquity * RAD) / 2) ** 2;
  const eqTime =
    (4 / RAD) *
    (y * Math.sin(2 * meanLongitude * RAD) -
      2 * eccentricity * Math.sin(mRad) +
      4 * eccentricity * y * Math.sin(mRad) * Math.cos(2 * meanLongitude * RAD) -
      0.5 * y * y * Math.sin(4 * meanLongitude * RAD) -
      1.25 * eccentricity * eccentricity * Math.sin(2 * mRad));
  return { declination, eqTime };
}

function utcMinutesOfDay(date: Date): number {
  return mod(date.getTime(), MS_PER_DAY) / MS_PER_MINUTE;
}

/** Solar altitude in degrees above the horizon at an instant (offline NOAA). */
export function sunAltitude(date: Date, latitude: number, longitude: number): number {
  const { declination, eqTime } = solarPosition(julianDate(date));
  const hourAngle = mod(
    (utcMinutesOfDay(date) + eqTime + 4 * longitude - 720) / 4 + 180,
    360,
  ) - 180;
  const latRad = latitude * RAD;
  const decRad = declination * RAD;
  const sinAltitude =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(hourAngle * RAD);
  return Math.asin(Math.max(-1, Math.min(1, sinAltitude))) / RAD;
}

function solarDayForYmd(
  ymd: Ymd,
  latitude: number,
  longitude: number,
  timeZone: string | undefined,
): SolarDay {
  // Refine solar noon iteratively from local 12:00; the nearest solar noon
  // is found by wrapping the true-solar-time difference into ±12 hours.
  let noon = zonedWallTimeToDate(ymd.year, ymd.month, ymd.day, 12, 0, timeZone);
  for (let pass = 0; pass < 3; pass += 1) {
    const { eqTime } = solarPosition(julianDate(noon));
    const trueSolarMinutes = utcMinutesOfDay(noon) + eqTime + 4 * longitude;
    const offsetMinutes = mod(trueSolarMinutes - 720 + 720, 1440) - 720;
    noon = new Date(noon.getTime() - offsetMinutes * MS_PER_MINUTE);
  }
  const { declination } = solarPosition(julianDate(noon));
  const latRad = latitude * RAD;
  const decRad = declination * RAD;
  const cosHourAngle =
    (Math.cos(SUNRISE_ZENITH_DEG * RAD) - Math.sin(latRad) * Math.sin(decRad)) /
    (Math.cos(latRad) * Math.cos(decRad));
  let sunrise: Date | null = null;
  let sunset: Date | null = null;
  let polar: 'day' | 'night' | null = null;
  if (cosHourAngle > 1) {
    polar = 'night';
  } else if (cosHourAngle < -1) {
    polar = 'day';
  } else {
    const hourAngle = Math.acos(cosHourAngle) / RAD;
    sunrise = new Date(noon.getTime() - hourAngle * 4 * MS_PER_MINUTE);
    sunset = new Date(noon.getTime() + hourAngle * 4 * MS_PER_MINUTE);
  }
  return {
    localDate: formatYmd(ymd),
    sunrise,
    sunset,
    solarNoon: noon,
    polar,
  };
}

/** Sunrise / sunset / solar noon for the local calendar day containing `date`. */
export function computeSolarDay(
  date: Date,
  latitude: number,
  longitude: number,
  timeZone?: string,
): SolarDay {
  const zone = resolveZone(timeZone);
  const parts = localDateParts(date, zone);
  return solarDayForYmd(
    { year: parts.year, month: parts.month, day: parts.day },
    Math.max(-90, Math.min(90, latitude)),
    longitude,
    zone,
  );
}

/** Offline synodic moon age, illumination, waxing state and named phase. */
export function computeMoonInfo(date: Date): MoonInfo {
  const ageDays = mod(julianDate(date) - NEW_MOON_EPOCH_JD, SYNODIC_MONTH_DAYS);
  const phase = ageDays / SYNODIC_MONTH_DAYS;
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const index = Math.round(phase * 8) % 8;
  const meta = MOON_PHASES[index];
  return {
    phase,
    ageDays,
    illumination,
    waxing: phase < 0.5,
    key: meta.key,
    label: meta.label,
  };
}

/**
 * SVG path for the illuminated part of a moon disc centred on (cx, cy).
 * Waxing phases are lit on the right, waning on the left; the terminator is
 * an elliptical arc whose semi-minor axis is `radius * |cos(2π·phase)|`.
 */
export function moonPhasePath(cx: number, cy: number, radius: number, phase: number): string {
  const normalized = mod(phase, 1);
  const k = Math.cos(2 * Math.PI * normalized);
  const rx = Math.max(0.01, Math.abs(k) * radius);
  const waxing = normalized < 0.5;
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  const top = `${cx.toFixed(2)} ${(cy - radius).toFixed(2)}`;
  const bottom = `${cx.toFixed(2)} ${(cy + radius).toFixed(2)}`;
  return (
    `M ${top} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${outerSweep} ${bottom} ` +
    `A ${rx.toFixed(2)} ${radius.toFixed(2)} 0 0 ${innerSweep} ${top} Z`
  );
}

/** "HH:mm" local wall-clock label for an instant in the zone, or null. */
export function formatLocalClock(date: Date | null, timeZone?: string): string | null {
  if (!date) return null;
  const parts = localDateParts(date, timeZone);
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function classifySky(nowMs: number, day: SolarDay, altitude: number, twilightMs: number): SkyKind {
  if (day.polar === 'day') return 'day';
  if (day.polar === 'night') {
    if (altitude >= -8) return nowMs < day.solarNoon.getTime() ? 'dawn' : 'dusk';
    return 'night';
  }
  if (!day.sunrise || !day.sunset) return altitude > 0 ? 'day' : 'night';
  const rise = day.sunrise.getTime();
  const set = day.sunset.getTime();
  if (nowMs >= rise - twilightMs && nowMs < rise) return 'dawn';
  if (nowMs >= rise && nowMs < set) return 'day';
  if (nowMs >= set && nowMs < set + twilightMs) return 'dusk';
  return 'night';
}

function collectBoundaries(day: SolarDay, twilightMs: number, out: number[]): void {
  if (!day.sunrise || !day.sunset) return;
  const rise = day.sunrise.getTime();
  const set = day.sunset.getTime();
  out.push(rise - twilightMs, rise, set, set + twilightMs);
}

/**
 * Complete scene state at an instant: sky phase, sun altitude, sunrise /
 * sunset for today, moon phase, scene progress and the next transition time.
 */
export function computeSkyState(now: Date, options: SkyOptions = {}): SkyState {
  const requestedZone = options.timeZone ?? hostTimeZone();
  const timeZone = resolveZone(requestedZone);
  const hasExplicit =
    typeof options.latitude === 'number' &&
    Number.isFinite(options.latitude) &&
    typeof options.longitude === 'number' &&
    Number.isFinite(options.longitude);
  let location: SkyLocation;
  let locationSource: SkyLocationSource;
  if (hasExplicit) {
    location = {
      latitude: Math.max(-90, Math.min(90, options.latitude as number)),
      longitude: Math.max(-180, Math.min(180, options.longitude as number)),
    };
    locationSource = 'explicit';
  } else {
    const approx = approximateLocation(timeZone, now);
    location = { latitude: approx.latitude, longitude: approx.longitude };
    locationSource = approx.source;
  }

  const parts = localDateParts(now, timeZone);
  const todayYmd: Ymd = { year: parts.year, month: parts.month, day: parts.day };
  const tomorrowYmd = ymdAddDays(todayYmd, 1);
  const today = solarDayForYmd(todayYmd, location.latitude, location.longitude, timeZone);
  const tomorrow = solarDayForYmd(tomorrowYmd, location.latitude, location.longitude, timeZone);
  const nowMs = now.getTime();
  const twilightMs = TWILIGHT_MINUTES * MS_PER_MINUTE;
  const altitude = sunAltitude(now, location.latitude, location.longitude);
  const kind = classifySky(nowMs, today, altitude, twilightMs);

  let dayProgress: number | null = null;
  if (kind === 'day' && today.sunrise && today.sunset) {
    const span = today.sunset.getTime() - today.sunrise.getTime();
    dayProgress = span > 0 ? clamp01((nowMs - today.sunrise.getTime()) / span) : 0.5;
  }

  let nightProgress = 0.5;
  const riseToday = today.sunrise?.getTime() ?? null;
  const setToday = today.sunset?.getTime() ?? null;
  if (riseToday !== null && nowMs < riseToday) {
    const yesterday = solarDayForYmd(ymdAddDays(todayYmd, -1), location.latitude, location.longitude, timeZone);
    const nightStart = yesterday.sunset?.getTime();
    if (nightStart !== undefined && nightStart !== null && riseToday > nightStart) {
      nightProgress = clamp01((nowMs - nightStart) / (riseToday - nightStart));
    }
  } else if (setToday !== null && nowMs >= setToday) {
    const nextRise = tomorrow.sunrise?.getTime();
    if (nextRise !== undefined && nextRise !== null && nextRise > setToday) {
      nightProgress = clamp01((nowMs - setToday) / (nextRise - setToday));
    }
  }

  const boundaries: number[] = [];
  collectBoundaries(today, twilightMs, boundaries);
  collectBoundaries(tomorrow, twilightMs, boundaries);
  const midnightTomorrow = zonedWallTimeToDate(
    tomorrowYmd.year,
    tomorrowYmd.month,
    tomorrowYmd.day,
    0,
    0,
    timeZone,
  ).getTime();
  boundaries.push(midnightTomorrow);
  let nextChangeMs = Number.POSITIVE_INFINITY;
  for (const candidate of boundaries) {
    if (candidate > nowMs + 250 && candidate < nextChangeMs) nextChangeMs = candidate;
  }
  if (!Number.isFinite(nextChangeMs)) nextChangeMs = nowMs + 60 * MS_PER_MINUTE;

  return {
    now,
    kind,
    sunAltitude: altitude,
    sunrise: today.sunrise,
    sunset: today.sunset,
    solarNoon: today.solarNoon,
    polar: today.polar,
    nextChange: new Date(nextChangeMs),
    moon: computeMoonInfo(now),
    location,
    locationSource,
    timeZone,
    dayProgress,
    nightProgress,
  };
}
