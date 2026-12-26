/**
 * BaZi (八字) computation using lunar-javascript library.
 *
 * Pure function that converts a solar date/time into the Four Pillars
 * (年柱、月柱、日柱、时柱) with Five-Element (五行) statistics.
 * A null hour yields three pillars: year, month, and day are taken at
 * local noon, and the hour pillar is omitted.
 */

import { Solar } from "lunar-javascript";
import { STEM_ELEMENT } from "./stem-elements.js";

// --- Branch → Element mapping (地支五行, 本气) ---
const BRANCH_ELEMENT: Record<string, keyof BaziResult["elements"]> = {
  "子": "water", "丑": "earth",
  "寅": "wood", "卯": "wood",
  "辰": "earth", "巳": "fire",
  "午": "fire", "未": "earth",
  "申": "metal", "酉": "metal",
  "戌": "earth", "亥": "water",
};

export interface BaziResult {
  year: { stem: string; branch: string };
  month: { stem: string; branch: string };
  day: { stem: string; branch: string };
  /** Null when the birth hour was not provided. */
  hour: { stem: string; branch: string } | null;
  elements: {
    wood: number;
    fire: number;
    earth: number;
    metal: number;
    water: number;
  };
  dayMaster: string;
}

export interface BaziInput {
  year: number;
  month: number;  // 1-12
  day: number;
  /** 0–23, or null when the birth hour is unknown. */
  hour: number | null;
  minute?: number;
  second?: number;
}

/** Chart and report callers that always have a clock hour. */
export type KnownBaziInput = Omit<BaziInput, "hour"> & { hour: number };

export interface BaziChartPillar {
  stem: string;
  branch: string;
  ganZhi: string;
  stemTenGod: string;
  hiddenStems: string[];
  hiddenTenGods: string[];
  naYin: string;
}

export interface BaziChart {
  year: BaziChartPillar;
  month: BaziChartPillar;
  day: BaziChartPillar;
  /** Null when the birth hour is unknown. Year, month, and day still come from local noon. */
  hour: BaziChartPillar | null;
  dayMaster: string;
  dayMasterElement: "wood" | "fire" | "earth" | "metal" | "water";
  taiYuan: string;
  mingGong: string;
  daYun: null | {
    gender: "male" | "female";
    startYears: number;
    startMonths: number;
    startDays: number;
    cycles: Array<{ ganZhi: string; startYear: number; startAge: number }>;
  };
  /**
   * Birth moment compared with the 中气 of the pillar month.
   * Exactly at or after that moment is "after_zhongqi".
   * Missing when the JieQi table has no term within the month.
   */
  monthPhase?: "before_zhongqi" | "after_zhongqi";
  /** Set only when true solar time was applied. Absent means the civil clock. */
  timeBasis?: "true_solar";
}

export function elementsForPillars(
  pillars: Array<{ stem: string; branch: string } | null>,
): BaziResult["elements"] {
  const elements = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const pillar of pillars) {
    if (!pillar) continue;
    const stem = STEM_ELEMENT[pillar.stem];
    const branch = BRANCH_ELEMENT[pillar.branch];
    if (stem) elements[stem] += 1;
    if (branch) elements[branch] += 1;
  }
  return elements;
}

// ============================================================
// Flow pillars (流年 / 流月 / 流日)
// ============================================================

const CIVIL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Noon on a civil date. */
function eightCharAtNoon(year: number, month: number, day: number) {
  return Solar.fromYmdHms(year, month, day, 12, 0, 0).getLunar().getEightChar();
}

function parseCivilDate(value: string): { year: number; month: number; day: number } | null {
  if (typeof value !== "string") return null;
  const match = CIVIL_DATE_RE.exec(value.trim());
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

export interface FlowPillars {
  /** 流年干支 */
  year: string;
  /** 流月干支 */
  month: string;
  /** 流日干支 */
  day: string;
}

/**
 * 流年 / 流月 / 流日 at noon on a civil YYYY-MM-DD.
 * Year starts at 立春 and the month starts at the 节, via EightChar.
 * Noon stays off the 晚子时 day boundary. Returns null for a non-date.
 */
export function getFlowPillars(civilDate: string): FlowPillars | null {
  const parsed = parseCivilDate(civilDate);
  if (!parsed) return null;
  const ec = eightCharAtNoon(parsed.year, parsed.month, parsed.day);
  return {
    year: ec.getYear(),
    month: ec.getMonth(),
    day: ec.getDay(),
  };
}

// ============================================================
// Core computeBazi
// ============================================================

function solarFromInput(input: KnownBaziInput): Solar {
  const { year, month, day, hour, minute = 0, second = 0 } = input;
  return Solar.fromYmdHms(year, month, day, hour, minute, second);
}

/**
 * Known hours use the given clock time. An unknown hour uses local noon
 * so year, month, and day pillars stay off the 子时 and 节气 edges.
 */
function solarForBazi(input: BaziInput): Solar {
  if (input.hour == null) {
    return Solar.fromYmdHms(input.year, input.month, input.day, 12, 0, 0);
  }
  return solarFromInput({
    year: input.year,
    month: input.month,
    day: input.day,
    hour: input.hour,
    minute: input.minute,
    second: input.second,
  });
}

function getEightChar(input: BaziInput) {
  return solarForBazi(input).getLunar().getEightChar();
}

/** 中气 of each 节气 month. The month starts at the 节; this is the 气 inside it. */
const ZHONG_QI_BY_BRANCH: Record<string, string> = {
  寅: "雨水",
  卯: "春分",
  辰: "谷雨",
  巳: "小满",
  午: "夏至",
  未: "大暑",
  申: "处暑",
  酉: "秋分",
  戌: "霜降",
  亥: "小雪",
  子: "冬至",
  丑: "大寒",
};

/** Pinyin keys in the JieQi table are the other occurrence of the same term. */
const JIE_QI_ALIAS: Record<string, string> = {
  DA_XUE: "大雪",
  DONG_ZHI: "冬至",
  XIAO_HAN: "小寒",
  DA_HAN: "大寒",
  LI_CHUN: "立春",
  YU_SHUI: "雨水",
  JING_ZHE: "惊蛰",
};

/** Half a solar month, plus margin. A farther term belongs to another year. */
const ZHONG_QI_MAX_MINUTES = 20 * 24 * 60;

function jieQiName(key: string): string {
  return JIE_QI_ALIAS[key] ?? key;
}

/**
 * before_zhongqi when the birth Solar is strictly before the month's 中气.
 * At or after that moment is after_zhongqi. The table lists two years for
 * some terms; the nearest one inside the month is the 中气.
 */
function monthPhaseOf(birth: Solar, monthBranch: string): BaziChart["monthPhase"] {
  const name = ZHONG_QI_BY_BRANCH[monthBranch];
  if (!name) return undefined;
  const table = birth.getLunar().getJieQiTable();
  let best: Solar | null = null;
  let bestMinutes = Number.POSITIVE_INFINITY;
  for (const key of Object.keys(table)) {
    if (jieQiName(key) !== name) continue;
    const term = table[key];
    if (!term || typeof term.subtractMinute !== "function") continue;
    const minutes = Math.abs(birth.subtractMinute(term));
    if (minutes < bestMinutes) {
      bestMinutes = minutes;
      best = term;
    }
  }
  if (!best || bestMinutes > ZHONG_QI_MAX_MINUTES) return undefined;
  return birth.isBefore(best) ? "before_zhongqi" : "after_zhongqi";
}

/** 流年干支. June is always after 立春, so this is that civil year's pillar. */
export function getYearGanZhi(year: number): string {
  return Solar.fromYmdHms(year, 6, 1, 12, 0, 0).getLunar().getEightChar().getYear();
}

function toChartPillar(
  ganZhi: string,
  stem: string,
  branch: string,
  stemTenGod: string,
  hiddenStems: string[],
  hiddenTenGods: string[],
  naYin: string,
): BaziChartPillar {
  return {
    stem,
    branch,
    ganZhi,
    stemTenGod,
    hiddenStems: [...hiddenStems],
    hiddenTenGods: [...hiddenTenGods],
    naYin,
  };
}

/**
 * Gender used to cast 大运. Case and spaces are ignored.
 * male / m / man / 男 / 男性 and female / f / woman / 女 / 女性 map through.
 * Anything else, including a missing value, is null so no 大运 is cast.
 */
export function normalizeGender(raw: string | null | undefined): "male" | "female" | null {
  if (typeof raw !== "string") return null;
  const compact = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (
    compact === "male" ||
    compact === "m" ||
    compact === "man" ||
    compact === "男" ||
    compact === "男性"
  ) {
    return "male";
  }
  if (
    compact === "female" ||
    compact === "f" ||
    compact === "woman" ||
    compact === "女" ||
    compact === "女性"
  ) {
    return "female";
  }
  return null;
}

export function computeBaziChart(input: KnownBaziInput, gender?: string | null): BaziChart {
  const solar = solarFromInput(input);
  const ec = solar.getLunar().getEightChar();
  const dayMaster = ec.getDayGan();
  const normalizedGender = normalizeGender(gender);
  let daYun: BaziChart["daYun"] = null;

  if (normalizedGender) {
    const yun = ec.getYun(normalizedGender === "male" ? 1 : 0);
    // Twelve steps keep every real 10-year cycle (about a century). The
    // leading empty step, before 起运, is dropped.
    const cycles = yun
      .getDaYun(12)
      .filter((cycle) => cycle.getGanZhi() !== "")
      .map((cycle) => ({
        ganZhi: cycle.getGanZhi(),
        startYear: cycle.getStartYear(),
        startAge: cycle.getStartAge(),
      }));

    daYun = {
      gender: normalizedGender,
      startYears: yun.getStartYear(),
      startMonths: yun.getStartMonth(),
      startDays: yun.getStartDay(),
      cycles,
    };
  }

  return {
    year: toChartPillar(
      ec.getYear(),
      ec.getYearGan(),
      ec.getYearZhi(),
      ec.getYearShiShenGan(),
      ec.getYearHideGan(),
      ec.getYearShiShenZhi(),
      ec.getYearNaYin(),
    ),
    month: toChartPillar(
      ec.getMonth(),
      ec.getMonthGan(),
      ec.getMonthZhi(),
      ec.getMonthShiShenGan(),
      ec.getMonthHideGan(),
      ec.getMonthShiShenZhi(),
      ec.getMonthNaYin(),
    ),
    day: toChartPillar(
      ec.getDay(),
      ec.getDayGan(),
      ec.getDayZhi(),
      ec.getDayShiShenGan(),
      ec.getDayHideGan(),
      ec.getDayShiShenZhi(),
      ec.getDayNaYin(),
    ),
    hour: toChartPillar(
      ec.getTime(),
      ec.getTimeGan(),
      ec.getTimeZhi(),
      ec.getTimeShiShenGan(),
      ec.getTimeHideGan(),
      ec.getTimeShiShenZhi(),
      ec.getTimeNaYin(),
    ),
    dayMaster,
    dayMasterElement: STEM_ELEMENT[dayMaster],
    taiYuan: ec.getTaiYuan(),
    mingGong: ec.getMingGong(),
    daYun,
    monthPhase: monthPhaseOf(solar, ec.getMonthZhi()),
  };
}

/** Luck cycle in force for `year`: startYear <= year < startYear + 10. */
export function luckCycleForYear(
  chart: BaziChart,
  year: number,
): { ganZhi: string; startYear: number; startAge: number } | null {
  const cycles = chart.daYun?.cycles;
  if (!cycles) return null;
  return (
    cycles.find((cycle) => cycle.startYear <= year && year < cycle.startYear + 10) ?? null
  );
}

export function computeBazi(
  input: KnownBaziInput,
): BaziResult & { hour: { stem: string; branch: string } };
export function computeBazi(
  input: Omit<BaziInput, "hour"> & { hour: null },
): BaziResult & { hour: null };
export function computeBazi(input: BaziInput): BaziResult;
export function computeBazi(input: BaziInput): BaziResult {
  const ec = getEightChar(input);

  const year = { stem: ec.getYearGan(), branch: ec.getYearZhi() };
  const month = { stem: ec.getMonthGan(), branch: ec.getMonthZhi() };
  const day = { stem: ec.getDayGan(), branch: ec.getDayZhi() };
  const hour =
    input.hour == null
      ? null
      : { stem: ec.getTimeGan(), branch: ec.getTimeZhi() };

  // Known hour: 8 characters. Unknown hour: the 6 characters of 3 pillars.
  return {
    year,
    month,
    day,
    hour,
    elements: elementsForPillars([year, month, day, hour]),
    dayMaster: day.stem,
  };
}
