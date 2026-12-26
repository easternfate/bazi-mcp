/**
 * Chart entry point: parse a civil birth date and time, apply true solar
 * time when a longitude and IANA zone are given, and fall back to a
 * three-pillar noon chart when the birth hour is unknown.
 *
 * Pure: no I/O. Returns null for unparsable input instead of throwing.
 */

import { computeBaziChart, type BaziChart } from "./compute.js";
import { baziChartFromClocks } from "./true-solar-pillars.js";
import {
  computeTrueSolarTime,
  finiteLongitude,
  isValidIanaTimeZone,
  jieqiBeijingClock,
} from "./true-solar-time.js";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

export interface ChartInput {
  /** Civil birth date, `YYYY-MM-DD`. */
  birthDate: string;
  /** Civil birth time, `HH:MM` or `HH:MM:SS`. `null` means the hour is unknown. */
  birthTime: string | null;
  /** `male` / `female` (also `m`, `f`, `男`, `女`). Needed for luck pillars (大运). */
  gender?: string | null;
  /** IANA zone of the birth wall clock, e.g. `Asia/Shanghai`. Alone, it places 节气 correctly; with `longitude`, it also enables true solar time. */
  timezone?: string | null;
  /** Degrees east of Greenwich (west is negative). With `timezone`, enables true solar time. */
  longitude?: number | null;
}

function parseBirthDate(value: string): { year: number; month: number; day: number } | null {
  if (typeof value !== "string") return null;
  const match = DATE_RE.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

function parseBirthTime(value: string): { hour: number; minute: number; second: number } | null {
  if (typeof value !== "string") return null;
  const match = TIME_RE.exec(value.trim());
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] === undefined ? 0 : Number(match[3]);
  if (hour > 23 || minute > 59 || second > 59) return null;

  return { hour, minute, second };
}

/**
 * Drop the hour pillar (and hour-dependent 命宫) from a noon chart.
 * 大运干支 stay, as a noon approximation.
 */
export function withoutHourPillar(chart: BaziChart): BaziChart {
  return {
    ...chart,
    hour: null,
    mingGong: "",
  };
}

/**
 * Four Pillars chart for a birth.
 *
 * - Unknown hour (`birthTime: null`): year, month, and day pillars at local
 *   noon, no hour pillar, no 命宫. With a valid `timezone`, 节气 are compared
 *   at noon in that zone (the birth instant); without one, noon is read as
 *   北京时间. `longitude` is not used.
 * - Longitude and a valid IANA zone: year and month pillars follow the birth
 *   instant against 节气 (北京时间 clock); day and hour pillars follow true
 *   solar time. `timeBasis` is `"true_solar"`.
 * - A valid IANA zone without a longitude: year and month pillars follow the
 *   birth instant against 节气, as above; day and hour pillars follow the
 *   civil clock with no longitude correction. No `timeBasis` (civil clock).
 * - Otherwise: the civil clock as given, and 节气 are compared on that clock
 *   read as 北京时间 (UTC+8). Births outside UTC+8 should pass `timezone`.
 *
 * The zone-only rule is specific to this package; the other paths match the
 * Eastern Fate site.
 */
export function calculateChart(input: ChartInput): BaziChart | null {
  try {
    const date = parseBirthDate(input.birthDate);
    if (!date) return null;

    // Only null is unknown. A blank string stays unparsable.
    if (input.birthTime == null) {
      // With a valid zone, 节气 are compared at local noon in that zone; the
      // day pillar stays on the civil date. Without one, noon is read as 北京时间.
      const noonZone = input.timezone?.trim() ?? "";
      if (isValidIanaTimeZone(noonZone)) {
        const noon = { year: date.year, month: date.month, day: date.day, hour: 12, minute: 0, second: 0 };
        const jieqi = jieqiBeijingClock(noonZone, noon);
        if (jieqi) return withoutHourPillar(baziChartFromClocks(jieqi, noon, input.gender));
      }
      return withoutHourPillar(
        computeBaziChart(
          {
            year: date.year,
            month: date.month,
            day: date.day,
            hour: 12,
            minute: 0,
          },
          input.gender,
        ),
      );
    }

    const time = parseBirthTime(input.birthTime);
    if (!time) return null;

    const longitude = finiteLongitude(input.longitude);
    const timeZone = input.timezone?.trim() ?? "";
    if (longitude != null && isValidIanaTimeZone(timeZone)) {
      const civil = {
        year: date.year,
        month: date.month,
        day: date.day,
        hour: time.hour,
        minute: time.minute,
        second: time.second,
      };
      const solar = computeTrueSolarTime({
        ...civil,
        longitude,
        timeZone,
      });
      const jieqi = jieqiBeijingClock(timeZone, civil);
      if (solar && jieqi) {
        return {
          ...baziChartFromClocks(jieqi, solar.trueSolar, input.gender),
          timeBasis: "true_solar",
        };
      }
    }

    if (longitude == null && isValidIanaTimeZone(timeZone)) {
      const civil = {
        year: date.year,
        month: date.month,
        day: date.day,
        hour: time.hour,
        minute: time.minute,
        second: time.second,
      };
      const jieqi = jieqiBeijingClock(timeZone, civil);
      if (jieqi) return baziChartFromClocks(jieqi, civil, input.gender);
    }

    return computeBaziChart(
      {
        year: date.year,
        month: date.month,
        day: date.day,
        hour: time.hour,
        minute: time.minute,
        second: time.second,
      },
      input.gender,
    );
  } catch {
    return null;
  }
}
