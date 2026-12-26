/**
 * Year and month pillars follow the absolute birth instant.
 * Hour pillar and the day boundary follow true solar time.
 *
 * The birth wall clock is converted to UTC, then labeled as 北京时间
 * (fixed UTC+8), and that clock is compared with the 节气 instants in
 * lunar-javascript. Longitude and the equation of time are not applied
 * to the year or the month. True solar time is passed to the existing
 * Solar.fromYmdHms path, which changes the day pillar at 00:00.
 */

import { LunarUtil } from "lunar-javascript";

import {
  computeBazi,
  computeBaziChart,
  elementsForPillars,
  type BaziChart,
  type BaziChartPillar,
  type BaziResult,
  type KnownBaziInput,
} from "./compute.js";
import type { CivilClock } from "./true-solar-time.js";

function shiShen(dayGan: string, gan: string): string {
  const value = LunarUtil.SHI_SHEN[`${dayGan}${gan}`];
  return typeof value === "string" ? value : "";
}

function retargetPillar(pillar: BaziChartPillar, dayGan: string): BaziChartPillar {
  return {
    ...pillar,
    stemTenGod: shiShen(dayGan, pillar.stem),
    hiddenTenGods: pillar.hiddenStems.map((stem) => shiShen(dayGan, stem)),
  };
}

/** Same formula as EightChar.getMingGong, with month and year from the 节气 clock and the hour from true solar time. */
export function mingGongFromPillars(yearStem: string, monthBranch: string, hourBranch: string): string {
  const monthZhiIndex = LunarUtil.index(monthBranch, LunarUtil.MONTH_ZHI, 0);
  const timeZhiIndex = LunarUtil.index(hourBranch, LunarUtil.MONTH_ZHI, 0);
  let offset = monthZhiIndex + timeZhiIndex;
  offset = (offset >= 14 ? 26 : 14) - offset;
  const yearIndex = LunarUtil.GAN.indexOf(yearStem) - 1;
  let ganIndex = (yearIndex + 1) * 2 + offset;
  while (ganIndex > 10) ganIndex -= 10;
  return `${LunarUtil.GAN[ganIndex] ?? ""}${LunarUtil.MONTH_ZHI[offset] ?? ""}`;
}

function knownFromClock(clock: CivilClock): KnownBaziInput {
  return {
    year: clock.year,
    month: clock.month,
    day: clock.day,
    hour: clock.hour,
    minute: clock.minute,
    second: clock.second,
  };
}

export function baziResultFromClocks(jieqi: CivilClock, hourDay: CivilClock): BaziResult {
  const yearMonth = computeBazi(knownFromClock(jieqi));
  const dayHour = computeBazi(knownFromClock(hourDay));
  const year = yearMonth.year;
  const month = yearMonth.month;
  const day = dayHour.day;
  const hour = dayHour.hour;
  return {
    year,
    month,
    day,
    hour,
    elements: elementsForPillars([year, month, day, hour]),
    dayMaster: day.stem,
  };
}

export function baziChartFromClocks(
  jieqi: CivilClock,
  hourDay: CivilClock,
  gender?: string | null,
): BaziChart {
  const yearMonth = computeBaziChart(knownFromClock(jieqi), gender);
  const dayHour = computeBaziChart(knownFromClock(hourDay), gender);
  const dayMaster = dayHour.dayMaster;
  const hour = dayHour.hour;
  return {
    ...dayHour,
    year: retargetPillar(yearMonth.year, dayMaster),
    month: retargetPillar(yearMonth.month, dayMaster),
    day: dayHour.day,
    hour,
    dayMaster,
    dayMasterElement: dayHour.dayMasterElement,
    taiYuan: yearMonth.taiYuan,
    mingGong: hour
      ? mingGongFromPillars(yearMonth.year.stem, yearMonth.month.branch, hour.branch)
      : yearMonth.mingGong,
    daYun: yearMonth.daYun,
    monthPhase: yearMonth.monthPhase,
  };
}
