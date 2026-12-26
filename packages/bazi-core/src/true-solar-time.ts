/**
 * True solar time for BaZi pillars.
 *
 * This module is the only place that turns a civil clock into true solar
 * time. A domain review should be able to check the basis from this file
 * alone. Latitude is not used. Longitude is degrees east of Greenwich
 * (west longitudes are negative).
 *
 * Formula
 * -------
 * Wall-clock offset and historical daylight saving time come from IANA
 * via Intl (ICU). They are not a hardcoded China table.
 *
 * Standard offset of the birth year is the smaller of the zone offsets at
 * 15 January 12:00 and 15 July 12:00, wall time. Daylight saving increases
 * the UTC offset, so the smaller one is the standard offset. This is wrong
 * if a zone changed its standard offset between January and July of that
 * same year. Asia/Seoul 1954 is one such year: 15 January is UTC+9 and
 * 15 July is UTC+8.5, so the smaller July offset is not a daylight-saving
 * flag. The sample year is the year of the birth wall clock.
 *
 * Standard meridian (degrees east) = standardOffsetHours * 15.
 * UTC+8 → 120°E. UTC+6 → 90°E. UTC−5 → 75°W.
 *
 * Local standard time is the same UTC instant expressed at the standard
 * offset (daylight saving removed).
 *
 * Longitude correction (minutes) = (longitudeEast − standardMeridian) * 4.
 *
 * Equation of time is the NOAA simplified series (apparent solar time minus
 * mean solar time), in minutes, and it is added:
 *
 *   N = day of year of the local-standard civil time (1–366; 1 January is 1)
 *   H = hour + minute/60 + second/3600 at that same local-standard time
 *   γ = 2π/365 * (N − 1 + (H − 12) / 24)
 *   EoT = 229.18 * (0.000075 + 0.001868*cos(γ) − 0.032077*sin(γ)
 *                   − 0.014615*cos(2γ) − 0.040849*sin(2γ))
 *
 * The denominator stays 365 in leap years (NOAA's simple form). EoT is
 * evaluated at local standard time, not at the uncorrected wall clock when
 * the two differ.
 *
 * True solar time = local standard time + longitude correction + EoT.
 *
 * The combined minute offset is rounded to the nearest millisecond with
 * Math.round(deltaMinutes * 60000). Calendar fields are then read with
 * Date.UTC as a calendar, not as a timezone. Whole seconds are kept; the
 * leftover milliseconds are dropped rather than rounded up to the next
 * second, so a value such as 22:57:30.678 is passed to the pillar library
 * as 22:57:30. Do not round to the nearest minute: 22:59:47 is still 亥,
 * and rounding it to 23:00 would make it 子.
 *
 * Assumptions
 * -----------
 * - A missing longitude, a non-finite longitude, or an IANA name Intl
 *   rejects means no correction. Callers keep the civil clock.
 * - An unknown birth hour is not corrected here. Callers must not pass the
 *   invented local noon. Correcting that noon can cross a solar term.
 * - Spring-forward gaps and fall-back overlaps follow ICU's reading of the
 *   wall time. The wall clock is converted by iterating the Intl offset
 *   (up to four passes). An hour of 24 from hourCycle h23 is treated as
 *   00:00 on the next calendar day.
 * - jieqiBeijingClock is the birth instant labeled as 北京时间: UT plus a
 *   fixed 8 hours, the same offset lunar-javascript adds when it prints
 *   节气. That clock is not true solar time, and it is not the civil
 *   Asia/Shanghai offset during daylight saving. Year and month pillars
 *   use it. True solar time from this module decides the hour pillar and
 *   the day boundary only. The day boundary stays at 00:00.
 */

export type CivilClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export type TrueSolarResult = {
  trueSolar: CivilClock;
  localStandard: CivilClock;
  equationOfTimeMinutes: number;
  longitudeCorrectionMinutes: number;
  dstOffsetMinutes: number;
  standardOffsetMinutes: number;
  wallOffsetMinutes: number;
  standardMeridianDegrees: number;
};

const NOAA_B0 = 0.000075;
const NOAA_B1 = 0.001868;
const NOAA_B2 = 0.032077;
const NOAA_B3 = 0.014615;
const NOAA_B4 = 0.040849;
const NOAA_FACTOR = 229.18;

export function isValidIanaTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (typeof timeZone !== "string") return false;
  const trimmed = timeZone.trim();
  if (!trimmed) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function finiteLongitude(value: unknown): number | null {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(numeric) || numeric < -180 || numeric > 180) return null;
  return numeric;
}

/** Degrees east. standardOffsetMinutes is minutes east of UTC. */
export function standardMeridianDegrees(standardOffsetMinutes: number): number {
  return (standardOffsetMinutes / 60) * 15;
}

/** Minutes. Positive when the place is east of the meridian. */
export function longitudeCorrectionMinutes(
  longitudeEast: number,
  standardMeridianEast: number,
): number {
  return (longitudeEast - standardMeridianEast) * 4;
}

function isRealDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

function dayOfYear(year: number, month: number, day: number): number {
  const start = Date.UTC(year, 0, 1);
  const current = Date.UTC(year, month - 1, day);
  return Math.round((current - start) / 86_400_000) + 1;
}

/** NOAA simplified equation of time, minutes. Apparent minus mean. */
export function equationOfTimeMinutes(clock: CivilClock): number {
  const day = dayOfYear(clock.year, clock.month, clock.day);
  const fractionalHour = clock.hour + clock.minute / 60 + clock.second / 3600;
  const gamma = ((2 * Math.PI) / 365) * (day - 1 + (fractionalHour - 12) / 24);
  return (
    NOAA_FACTOR *
    (NOAA_B0 +
      NOAA_B1 * Math.cos(gamma) -
      NOAA_B2 * Math.sin(gamma) -
      NOAA_B3 * Math.cos(2 * gamma) -
      NOAA_B4 * Math.sin(2 * gamma))
  );
}

function clockFromUtcMs(ms: number): CivilClock {
  const date = new Date(ms);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
  };
}

function formatParts(timeZone: string, utcMs: number): CivilClock | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(new Date(utcMs));
    const read = (type: string) => parts.find((part) => part.type === type)?.value;
    const year = Number(read("year"));
    const month = Number(read("month"));
    const day = Number(read("day"));
    let hour = Number(read("hour"));
    const minute = Number(read("minute"));
    const second = Number(read("second"));
    if (![year, month, day, hour, minute, second].every(Number.isFinite)) return null;
    if (hour === 24) {
      const next = new Date(Date.UTC(year, month - 1, day, 0, minute, second) + 86_400_000);
      return {
        year: next.getUTCFullYear(),
        month: next.getUTCMonth() + 1,
        day: next.getUTCDate(),
        hour: 0,
        minute,
        second,
      };
    }
    return { year, month, day, hour, minute, second };
  } catch {
    return null;
  }
}

function offsetMinutesAtUtc(timeZone: string, utcMs: number): number | null {
  const wall = formatParts(timeZone, utcMs);
  if (!wall) return null;
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  return Math.round((asUtc - utcMs) / 60_000);
}

/** UTC milliseconds of a wall clock. Gaps and overlaps follow ICU. */
export function wallClockToUtcMs(timeZone: string, clock: CivilClock): number | null {
  if (!isValidIanaTimeZone(timeZone)) return null;
  let utc = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second);
  for (let pass = 0; pass < 4; pass += 1) {
    const offset = offsetMinutesAtUtc(timeZone, utc);
    if (offset == null) return null;
    const next = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second) - offset * 60_000;
    if (next === utc) return utc;
    utc = next;
  }
  return utc;
}

/** Minutes east of UTC for a wall clock in an IANA zone. Null when the zone is invalid. */
export function ianaWallOffsetMinutes(timeZone: string, clock: CivilClock): number | null {
  const utc = wallClockToUtcMs(timeZone, clock);
  if (utc == null) return null;
  return offsetMinutesAtUtc(timeZone, utc);
}

/**
 * Fixed UTC+8. lunar-javascript's 节气 Julian days are labeled 北京时间 by
 * adding one third of a day (8 hours) to universal time.
 */
export const JIEQI_BEIJING_OFFSET_MINUTES = 8 * 60;

/** Birth instant as the 北京时间 clock compared with 节气. Null when the zone is invalid. */
export function jieqiBeijingClock(timeZone: string, clock: CivilClock): CivilClock | null {
  const utc = wallClockToUtcMs(timeZone, clock);
  if (utc == null) return null;
  return clockFromUtcMs(utc + JIEQI_BEIJING_OFFSET_MINUTES * 60_000);
}

/** Smaller of the 15 Jan and 15 Jul noon offsets in the birth year. */
export function standardOffsetMinutes(timeZone: string, year: number): number | null {
  const noon = { hour: 12, minute: 0, second: 0 };
  const january = ianaWallOffsetMinutes(timeZone, { year, month: 1, day: 15, ...noon });
  const july = ianaWallOffsetMinutes(timeZone, { year, month: 7, day: 15, ...noon });
  if (january == null || july == null) return null;
  return Math.min(january, july);
}

function validClock(clock: CivilClock): boolean {
  if (!isRealDate(clock.year, clock.month, clock.day)) return false;
  return (
    Number.isInteger(clock.hour) &&
    Number.isInteger(clock.minute) &&
    Number.isInteger(clock.second) &&
    clock.hour >= 0 &&
    clock.hour <= 23 &&
    clock.minute >= 0 &&
    clock.minute <= 59 &&
    clock.second >= 0 &&
    clock.second <= 59
  );
}

/**
 * True solar time from offsets the caller already measured.
 * `wallOffsetMinutes` and `standardOffsetMinutes` are minutes east of UTC.
 * Tests use this to show the same clock with daylight saving removed.
 */
export function trueSolarTimeFromOffsets(input: {
  clock: CivilClock;
  longitudeEast: number;
  wallOffsetMinutes: number;
  standardOffsetMinutes: number;
}): TrueSolarResult {
  const wallUtc =
    Date.UTC(
      input.clock.year,
      input.clock.month - 1,
      input.clock.day,
      input.clock.hour,
      input.clock.minute,
      input.clock.second,
    ) -
    input.wallOffsetMinutes * 60_000;
  const localStandardMs = wallUtc + input.standardOffsetMinutes * 60_000;
  const localStandard = clockFromUtcMs(localStandardMs);
  const meridian = standardMeridianDegrees(input.standardOffsetMinutes);
  const longitudeCorrection = longitudeCorrectionMinutes(input.longitudeEast, meridian);
  const equation = equationOfTimeMinutes(localStandard);
  const trueSolarMs = localStandardMs + Math.round((longitudeCorrection + equation) * 60_000);
  return {
    trueSolar: clockFromUtcMs(trueSolarMs),
    localStandard,
    equationOfTimeMinutes: equation,
    longitudeCorrectionMinutes: longitudeCorrection,
    dstOffsetMinutes: input.wallOffsetMinutes - input.standardOffsetMinutes,
    standardOffsetMinutes: input.standardOffsetMinutes,
    wallOffsetMinutes: input.wallOffsetMinutes,
    standardMeridianDegrees: meridian,
  };
}

/** Null when the zone is invalid or the longitude is not a finite degree. */
export function computeTrueSolarTime(input: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute?: number;
  second?: number;
  longitude: number;
  timeZone: string;
}): TrueSolarResult | null {
  const clock: CivilClock = {
    year: input.year,
    month: input.month,
    day: input.day,
    hour: input.hour,
    minute: input.minute ?? 0,
    second: input.second ?? 0,
  };
  if (!validClock(clock)) return null;
  if (!Number.isFinite(input.longitude)) return null;
  const timeZone = input.timeZone.trim();
  if (!isValidIanaTimeZone(timeZone)) return null;
  const wallOffset = ianaWallOffsetMinutes(timeZone, clock);
  const standard = standardOffsetMinutes(timeZone, clock.year);
  if (wallOffset == null || standard == null) return null;
  return trueSolarTimeFromOffsets({
    clock,
    longitudeEast: input.longitude,
    wallOffsetMinutes: wallOffset,
    standardOffsetMinutes: standard,
  });
}

export function formatCivilClock(clock: CivilClock): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${clock.year}-${pad(clock.month)}-${pad(clock.day)} ${pad(clock.hour)}:${pad(clock.minute)}:${pad(clock.second)}`;
}

/**
 * Apply true solar time to a known hour.
 * A null hour is returned unchanged with corrected false. Noon is not invented here.
 * Missing longitude or an invalid zone also returns the civil clock.
 */
export function applyTrueSolarToClock(input: {
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute?: number;
  second?: number;
  longitude?: number | null;
  timeZone?: string | null;
}): {
  corrected: boolean;
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute: number;
  second: number;
} {
  const minute = input.minute ?? 0;
  const second = input.second ?? 0;
  if (input.hour == null) {
    return {
      corrected: false,
      year: input.year,
      month: input.month,
      day: input.day,
      hour: null,
      minute: 0,
      second: 0,
    };
  }
  const longitude = input.longitude;
  const timeZone = input.timeZone?.trim() ?? "";
  if (longitude == null || !Number.isFinite(longitude) || !isValidIanaTimeZone(timeZone)) {
    return {
      corrected: false,
      year: input.year,
      month: input.month,
      day: input.day,
      hour: input.hour,
      minute,
      second,
    };
  }
  const solar = computeTrueSolarTime({
    year: input.year,
    month: input.month,
    day: input.day,
    hour: input.hour,
    minute,
    second,
    longitude,
    timeZone,
  });
  if (!solar) {
    return {
      corrected: false,
      year: input.year,
      month: input.month,
      day: input.day,
      hour: input.hour,
      minute,
      second,
    };
  }
  return {
    corrected: true,
    year: solar.trueSolar.year,
    month: solar.trueSolar.month,
    day: solar.trueSolar.day,
    hour: solar.trueSolar.hour,
    minute: solar.trueSolar.minute,
    second: solar.trueSolar.second,
  };
}
