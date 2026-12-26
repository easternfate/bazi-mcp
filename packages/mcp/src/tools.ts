/**
 * Tool handlers. Pure functions over @easternfate/bazi-core: no network, no
 * file system, no MCP SDK. Each returns structural chart data only (stems,
 * branches, ten-god names, hidden stems, NaYin, counts, clock values) inside
 * the shared envelope. There is no interpretation text.
 */

import {
  calculateChart,
  computeTrueSolarTime,
  elementsForPillars,
  finiteLongitude,
  formatCivilClock,
  getFlowPillars,
  getYearGanZhi,
  isValidIanaTimeZone,
  jieqiBeijingClock,
  luckCycleForYear,
  luckInteractions,
  natalInteractions,
  normalizeGender,
  STEM_ELEMENT,
  yearInteractions,
  type BaziChart,
  type BaziChartPillar,
  type Interaction,
} from "@easternfate/bazi-core";

import { envelope, normalizeLocale, type Envelope } from "./envelope.js";

export const TOOL_NAMES = [
  "calculate_bazi_chart",
  "get_luck_pillars",
  "get_annual_pillars",
  "detect_branch_interactions",
  "calculate_true_solar_time",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const SCOPE_NOTE = "Returns structural chart data only. No interpretation or predictions.";
const PLACE_NOTE =
  "Give timezone (IANA) so solar terms are compared at the real birth instant; add longitude for true solar time. Without a timezone, solar terms are compared in Beijing time (UTC+8), so for births outside UTC+8 give the timezone. With an unknown hour, solar terms are compared at local noon in the given timezone (Beijing noon without one).";

export const TOOL_DEFINITIONS: Record<ToolName, { title: string; description: string }> = {
  calculate_bazi_chart: {
    title: "Calculate BaZi chart",
    description: `Four Pillars (八字) chart for a birth date and time: stems, branches, ten-god names, hidden stems, NaYin, Day Master, five-element counts, 胎元 and 命宫. With a longitude and IANA time zone, the day and hour pillars use true solar time. ${PLACE_NOTE} Computed locally. ${SCOPE_NOTE}`,
  },
  get_luck_pillars: {
    title: "Get luck pillars (大运)",
    description: `Luck pillars (大运) for a birth: start offset, each ten-year pillar with start year and start age, and the pillar in force for a given year. Gender is required. ${PLACE_NOTE} Computed locally. ${SCOPE_NOTE}`,
  },
  get_annual_pillars: {
    title: "Get annual pillars (流年/流月/流日)",
    description: `Year pillar for a calendar year, or year, month and day pillars for a civil date (taken at local noon; the year starts at 立春 and the month at the solar term). Computed locally. ${SCOPE_NOTE}`,
  },
  detect_branch_interactions: {
    title: "Detect stem and branch interactions",
    description: `Lists combinations, clashes, punishments, harms and breaks (合冲刑害破) among the natal pillars, and optionally with a luck pillar and a year pillar, as kind, characters and pillar positions. Kinds are names of relationships between characters, not judgments of good or bad. ${PLACE_NOTE} Computed locally. ${SCOPE_NOTE}`,
  },
  calculate_true_solar_time: {
    title: "Calculate true solar time",
    description: `Converts a civil clock to true solar time from an IANA time zone (historical daylight saving included) and a longitude. Returns the longitude correction, equation of time, daylight-saving offset and the 北京时间 clock used for solar terms. Computed locally. ${SCOPE_NOTE}`,
  },
};

export interface BirthInput {
  birth_date: string;
  birth_time?: string | null;
  gender?: string | null;
  timezone?: string | null;
  longitude?: number | null;
  locale?: string;
}

export type ToolResult<T> = { ok: true; result: Envelope<T> } | { ok: false; error: string };

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const BRANCH_ELEMENT: Record<string, string> = {
  子: "water", 丑: "earth", 寅: "wood", 卯: "wood", 辰: "earth", 巳: "fire",
  午: "fire", 未: "earth", 申: "metal", 酉: "metal", 戌: "earth", 亥: "water",
};
const JIA_ZI = new Set(Array.from({ length: 60 }, (_, i) => `${STEMS[i % 10]}${BRANCHES[i % 12]}`));

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function isGanZhi(value: unknown): value is string {
  return typeof value === "string" && JIA_ZI.has(value);
}

function yearInRange(year: unknown): year is number {
  return Number.isInteger(year) && (year as number) >= MIN_YEAR && (year as number) <= MAX_YEAR;
}

function birthYearInRange(birthDate: string): boolean {
  const year = Number(String(birthDate).slice(0, 4));
  return yearInRange(year);
}

/**
 * Birthplace fields. A timezone alone is fine (solar terms use the birth
 * instant, no longitude correction). A longitude without a timezone, or an
 * invalid zone, is an error, so a different chart is never returned silently.
 */
function placeError(input: BirthInput): string | null {
  const hasZone = input.timezone != null && input.timezone.trim() !== "";
  const hasLongitude = input.longitude != null;
  if (!hasZone && !hasLongitude) return null;
  if (!hasZone) {
    return "longitude needs a timezone (IANA zone, e.g. Asia/Shanghai) for true solar time.";
  }
  if (!isValidIanaTimeZone(input.timezone)) return "timezone must be an IANA zone, e.g. Asia/Shanghai.";
  if (!hasLongitude) return null;
  if (finiteLongitude(input.longitude) == null) {
    return "longitude must be a number between -180 and 180 (east positive).";
  }
  return null;
}

function chartFor(input: BirthInput): { chart: BaziChart } | { error: string } {
  if (!birthYearInRange(input.birth_date)) {
    return { error: `birth_date must be YYYY-MM-DD between ${MIN_YEAR} and ${MAX_YEAR}.` };
  }
  const place = placeError(input);
  if (place) return { error: place };
  const chart = calculateChart({
    birthDate: input.birth_date,
    birthTime: input.birth_time ?? null,
    gender: input.gender ?? null,
    timezone: input.timezone ?? null,
    longitude: input.longitude ?? null,
  });
  if (!chart) return { error: "Invalid birth_date (YYYY-MM-DD) or birth_time (HH:MM or HH:MM:SS)." };
  const hasPlace = input.timezone != null && input.timezone.trim() !== "" && input.longitude != null;
  if (input.birth_time != null && hasPlace && chart.timeBasis !== "true_solar") {
    return { error: "True solar time could not be applied to this birth clock in that timezone." };
  }
  return { chart };
}

function timeBasis(input: BirthInput, chart: BaziChart): "true_solar" | "civil_clock" | "unknown_hour" {
  if (input.birth_time == null) return "unknown_hour";
  return chart.timeBasis === "true_solar" ? "true_solar" : "civil_clock";
}

function pillarData(pillar: BaziChartPillar) {
  return {
    ganZhi: pillar.ganZhi,
    stem: pillar.stem,
    branch: pillar.branch,
    stemElement: STEM_ELEMENT[pillar.stem] ?? null,
    branchElement: BRANCH_ELEMENT[pillar.branch] ?? null,
    stemTenGod: pillar.stemTenGod,
    hiddenStems: pillar.hiddenStems,
    hiddenTenGods: pillar.hiddenTenGods,
    naYin: pillar.naYin,
  };
}

export function calculateBaziChartTool(input: BirthInput) {
  const locale = normalizeLocale(input.locale);
  const built = chartFor(input);
  if ("error" in built) return fail(built.error);
  const { chart } = built;
  const dm = chart.dayMaster;
  const data = {
    pillars: {
      year: pillarData(chart.year),
      month: pillarData(chart.month),
      day: pillarData(chart.day),
      hour: chart.hour ? pillarData(chart.hour) : null,
    },
    dayMaster: dm,
    dayMasterElement: chart.dayMasterElement,
    elementCounts: elementsForPillars([chart.year, chart.month, chart.day, chart.hour]),
    taiYuan: chart.taiYuan,
    mingGong: chart.mingGong || null,
    monthPhase: chart.monthPhase ?? null,
    hourKnown: chart.hour != null,
    timeBasis: timeBasis(input, chart),
  };
  return { ok: true as const, result: envelope("calculate_bazi_chart", locale, data) };
}

export function getLuckPillarsTool(input: BirthInput & { year?: number }) {
  const locale = normalizeLocale(input.locale);
  if (!normalizeGender(input.gender)) {
    return fail("gender is required for luck pillars: male or female.");
  }
  if (input.year != null && !yearInRange(input.year)) {
    return fail(`year must be an integer between ${MIN_YEAR} and ${MAX_YEAR}.`);
  }
  const built = chartFor(input);
  if ("error" in built) return fail(built.error);
  const { chart } = built;
  const daYun = chart.daYun;
  if (!daYun) return fail("gender is required for luck pillars: male or female.");
  const forYear = input.year ?? null;
  const data = {
    gender: daYun.gender,
    startOffset: { years: daYun.startYears, months: daYun.startMonths, days: daYun.startDays },
    cycles: daYun.cycles,
    forYear,
    cycleForYear: forYear == null ? null : luckCycleForYear(chart, forYear),
    hourKnown: chart.hour != null,
    timeBasis: timeBasis(input, chart),
  };
  return { ok: true as const, result: envelope("get_luck_pillars", locale, data) };
}

export function getAnnualPillarsTool(input: { year?: number; date?: string; locale?: string }) {
  const locale = normalizeLocale(input.locale);
  if (input.date != null) {
    if (!birthYearInRange(input.date)) {
      return fail(`date must be YYYY-MM-DD between ${MIN_YEAR} and ${MAX_YEAR}.`);
    }
    const flow = getFlowPillars(input.date);
    if (!flow) return fail("date must be a real civil date, YYYY-MM-DD.");
    return {
      ok: true as const,
      result: envelope("get_annual_pillars", locale, {
        date: input.date.trim(),
        yearPillar: flow.year,
        monthPillar: flow.month,
        dayPillar: flow.day,
      }),
    };
  }
  if (!yearInRange(input.year)) {
    return fail(`Provide date (YYYY-MM-DD) or year (integer ${MIN_YEAR}–${MAX_YEAR}).`);
  }
  return {
    ok: true as const,
    result: envelope("get_annual_pillars", locale, {
      year: input.year,
      yearPillar: getYearGanZhi(input.year),
    }),
  };
}

function interactionData(items: Interaction[]) {
  return items.map((item) => ({
    kind: item.kind,
    chars: item.chars,
    positions: item.positions,
    label: item.label,
  }));
}

export function detectBranchInteractionsTool(
  input: BirthInput & { year?: number; luck_pillar?: string },
) {
  const locale = normalizeLocale(input.locale);
  if (input.year != null && !yearInRange(input.year)) {
    return fail(`year must be an integer between ${MIN_YEAR} and ${MAX_YEAR}.`);
  }
  if (input.luck_pillar != null && !isGanZhi(input.luck_pillar)) {
    return fail("luck_pillar must be one of the sixty stem-branch pairs, e.g. 甲子.");
  }
  const built = chartFor(input);
  if ("error" in built) return fail(built.error);
  const { chart } = built;
  const yearPillar = input.year == null ? null : getYearGanZhi(input.year);
  const luckPillar =
    input.luck_pillar ?? (input.year == null ? null : luckCycleForYear(chart, input.year)?.ganZhi ?? null);
  const data = {
    natal: interactionData(natalInteractions(chart)),
    luckPillar,
    luck: luckPillar ? interactionData(luckInteractions(chart, luckPillar)) : [],
    year: input.year ?? null,
    yearPillar,
    annual: yearPillar ? interactionData(yearInteractions(chart, yearPillar, luckPillar)) : [],
    hourKnown: chart.hour != null,
    timeBasis: timeBasis(input, chart),
  };
  return { ok: true as const, result: envelope("detect_branch_interactions", locale, data) };
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function calculateTrueSolarTimeTool(input: {
  date: string;
  time: string;
  timezone: string;
  longitude: number;
  locale?: string;
}) {
  const locale = normalizeLocale(input.locale);
  const date = DATE_RE.exec(String(input.date ?? "").trim());
  const time = TIME_RE.exec(String(input.time ?? "").trim());
  if (!date || !time) return fail("date must be YYYY-MM-DD and time HH:MM or HH:MM:SS.");
  if (!yearInRange(Number(date[1]))) {
    return fail(`date must be between ${MIN_YEAR} and ${MAX_YEAR}.`);
  }
  const timeZone = String(input.timezone ?? "").trim();
  if (!isValidIanaTimeZone(timeZone)) return fail("timezone must be an IANA zone, e.g. Asia/Shanghai.");
  const longitude = finiteLongitude(input.longitude);
  if (longitude == null) return fail("longitude must be a number between -180 and 180 (east positive).");
  const civil = {
    year: Number(date[1]),
    month: Number(date[2]),
    day: Number(date[3]),
    hour: Number(time[1]),
    minute: Number(time[2]),
    second: time[3] === undefined ? 0 : Number(time[3]),
  };
  const solar = computeTrueSolarTime({ ...civil, longitude, timeZone });
  const jieqi = jieqiBeijingClock(timeZone, civil);
  if (!solar || !jieqi) return fail("date or time is not a real clock value.");
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const data = {
    civilClock: formatCivilClock(civil),
    timezone: timeZone,
    longitude,
    trueSolarTime: formatCivilClock(solar.trueSolar),
    localStandardTime: formatCivilClock(solar.localStandard),
    longitudeCorrectionMinutes: round(solar.longitudeCorrectionMinutes),
    equationOfTimeMinutes: round(solar.equationOfTimeMinutes),
    dstOffsetMinutes: solar.dstOffsetMinutes,
    standardOffsetMinutes: solar.standardOffsetMinutes,
    wallOffsetMinutes: solar.wallOffsetMinutes,
    standardMeridianDegrees: solar.standardMeridianDegrees,
    solarTermClockBeijing: formatCivilClock(jieqi),
  };
  return { ok: true as const, result: envelope("calculate_true_solar_time", locale, data) };
}
