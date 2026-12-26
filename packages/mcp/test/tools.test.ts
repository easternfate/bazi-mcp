import assert from "node:assert/strict";
import test from "node:test";

import { DISCLAIMERS, ENGINE, LOCALES } from "../src/envelope.js";
import {
  calculateBaziChartTool,
  calculateTrueSolarTimeTool,
  detectBranchInteractionsTool,
  getAnnualPillarsTool,
  getLuckPillarsTool,
  TOOL_DEFINITIONS,
} from "../src/tools.js";

const MALE_1990 = { birth_date: "1990-05-15", birth_time: "08:30", gender: "male" } as const;

type Outcome = { ok: true; result: unknown } | { ok: false; error: string };

function ok<R extends Outcome>(outcome: R): Extract<R, { ok: true }>["result"] {
  if (!outcome.ok) throw new Error(outcome.error);
  return outcome.result as Extract<R, { ok: true }>["result"];
}

test("calculate_bazi_chart returns the four pillars and the envelope", () => {
  const result = ok(calculateBaziChartTool(MALE_1990));
  const { pillars } = result.data;
  assert.deepEqual(
    [pillars.year.ganZhi, pillars.month.ganZhi, pillars.day.ganZhi, pillars.hour?.ganZhi],
    ["庚午", "辛巳", "庚辰", "庚辰"],
  );
  assert.equal(result.data.dayMaster, "庚");
  assert.equal(result.data.dayMasterElement, "metal");
  assert.equal(result.data.timeBasis, "civil_clock");
  const counts = Object.values(result.data.elementCounts).reduce((sum, n) => sum + n, 0);
  assert.equal(counts, 8);
  assert.equal(
    result.links.free_reading,
    "https://easternfate.com/free-reading?utm_source=mcp&utm_medium=calculate_bazi_chart&utm_campaign=bazi_mcp",
  );
  assert.equal(result.disclaimer, DISCLAIMERS.en);
  assert.deepEqual(result.attribution, { brand: "Eastern Fate", url: "https://easternfate.com", engine: ENGINE });
});

test("unknown hour gives three pillars, no 命宫, and six element characters", () => {
  const result = ok(calculateBaziChartTool({ birth_date: "1990-05-15", birth_time: null }));
  assert.equal(result.data.pillars.hour, null);
  assert.equal(result.data.mingGong, null);
  assert.equal(result.data.hourKnown, false);
  assert.equal(result.data.timeBasis, "unknown_hour");
  const counts = Object.values(result.data.elementCounts).reduce((sum, n) => sum + n, 0);
  assert.equal(counts, 6);
});

test("longitude and IANA zone switch the chart to true solar time", () => {
  const result = ok(
    calculateBaziChartTool({ ...MALE_1990, timezone: "Asia/Urumqi", longitude: 87.6168 }),
  );
  assert.equal(result.data.timeBasis, "true_solar");
});

test("locale picks the page prefix and the disclaimer language", () => {
  for (const locale of LOCALES) {
    const result = ok(calculateBaziChartTool({ ...MALE_1990, locale }));
    const prefix = locale === "en" ? "" : `/${locale}`;
    assert.ok(result.links.free_reading.startsWith(`https://easternfate.com${prefix}/free-reading?`));
    assert.equal(result.disclaimer, DISCLAIMERS[locale]);
  }
  const fallback = ok(calculateBaziChartTool({ ...MALE_1990, locale: "fr" }));
  assert.equal(fallback.disclaimer, DISCLAIMERS.en);
});

test("invalid birth input is an error, not a chart", () => {
  assert.equal(calculateBaziChartTool({ birth_date: "1990-13-40", birth_time: "08:30" }).ok, false);
  assert.equal(calculateBaziChartTool({ birth_date: "1990-05-15", birth_time: "25:99" }).ok, false);
  assert.equal(calculateBaziChartTool({ birth_date: "1850-05-15", birth_time: "08:30" }).ok, false);
});

test("get_luck_pillars needs gender and reports the pillar for a year", () => {
  assert.equal(getLuckPillarsTool({ birth_date: "1990-05-15", birth_time: "08:30" }).ok, false);
  const result = ok(getLuckPillarsTool({ ...MALE_1990, year: 2035 }));
  assert.equal(result.data.gender, "male");
  assert.ok(result.data.cycles.length >= 8);
  assert.equal(result.data.cycleForYear?.ganZhi, "乙酉");
  assert.ok(result.links.free_reading.includes("utm_medium=get_luck_pillars"));
});

test("get_annual_pillars by year and by date", () => {
  assert.equal(ok(getAnnualPillarsTool({ year: 2026 })).data.yearPillar, "丙午");
  const byDate = ok(getAnnualPillarsTool({ date: "2026-12-22" })).data;
  assert.ok("monthPillar" in byDate && "dayPillar" in byDate);
  assert.deepEqual(
    [byDate.yearPillar, typeof byDate.monthPillar, typeof byDate.dayPillar],
    ["丙午", "string", "string"],
  );
  assert.equal(getAnnualPillarsTool({}).ok, false);
  assert.equal(getAnnualPillarsTool({ date: "2026-02-30" }).ok, false);
});

test("detect_branch_interactions lists natal, luck and annual items by position", () => {
  const result = ok(detectBranchInteractionsTool({ ...MALE_1990, year: 2035 }));
  assert.ok(result.data.natal.some((item) => item.kind === "自刑" && item.chars === "辰辰"));
  assert.equal(result.data.luckPillar, "乙酉");
  assert.equal(result.data.yearPillar, "乙卯");
  assert.ok(result.data.annual.every((item) => item.positions.some((pos) => pos.startsWith("流年"))));
  assert.ok(result.data.luck.every((item) => item.positions.some((pos) => pos.startsWith("大运"))));
  assert.equal(detectBranchInteractionsTool({ ...MALE_1990, luck_pillar: "甲丑" }).ok, false);
});

test("calculate_true_solar_time removes historical daylight saving", () => {
  const result = ok(
    calculateTrueSolarTimeTool({ date: "1988-07-15", time: "00:20", timezone: "Asia/Shanghai", longitude: 116.4074 }),
  );
  assert.equal(result.data.trueSolarTime, "1988-07-14 22:59:47");
  assert.equal(result.data.dstOffsetMinutes, 60);
  assert.equal(result.data.standardMeridianDegrees, 120);
  assert.equal(calculateTrueSolarTimeTool({ date: "1988-07-15", time: "00:20", timezone: "Mars/Base", longitude: 0 }).ok, false);
});

test("outputs never carry favorable-element, strength or score fields", () => {
  const outputs = [
    calculateBaziChartTool(MALE_1990),
    getLuckPillarsTool({ ...MALE_1990, year: 2030 }),
    detectBranchInteractionsTool({ ...MALE_1990, year: 2030 }),
  ].map((outcome: Outcome) => JSON.stringify(ok(outcome)));
  for (const text of outputs) {
    assert.doesNotMatch(text, /favorable|unfavorable|strength|score|lucky|喜用|忌神|身强|身弱|用神/i);
  }
});

test("the envelope links only the free reading and the two reference pages", () => {
  const result = ok(calculateBaziChartTool(MALE_1990));
  assert.deepEqual(Object.keys(result.links).sort(), ["five_elements_reference", "free_reading", "ten_gods_reference"]);
  assert.doesNotMatch(JSON.stringify(result), /twelveStage|methodology/);
});

test("the interactions tool says kinds are term labels, not judgments", () => {
  assert.match(TOOL_DEFINITIONS.detect_branch_interactions.description, /not judgments of good or bad/);
});

test("a bad zone or a longitude without a zone is an error, not a civil-clock chart", () => {
  const longitudeOnly = { ...MALE_1990, longitude: 116.4 };
  const badZone = { ...MALE_1990, timezone: "Mars/Olympus", longitude: 116.4 };
  const badLongitude = { ...MALE_1990, timezone: "Asia/Shanghai", longitude: 200 };
  for (const input of [longitudeOnly, badZone, badLongitude]) {
    for (const outcome of [
      calculateBaziChartTool(input),
      getLuckPillarsTool({ ...input, year: 2030 }),
      detectBranchInteractionsTool({ ...input, year: 2030 }),
    ]) {
      assert.equal(outcome.ok, false, JSON.stringify(input));
    }
  }
  const badZoneError = calculateBaziChartTool(badZone);
  assert.ok(!badZoneError.ok && /IANA/.test(badZoneError.error));
  // Same message as calculate_true_solar_time for the same bad zone.
  const solar = calculateTrueSolarTimeTool({ date: "1990-05-15", time: "08:30", timezone: "Mars/Olympus", longitude: 116.4 });
  assert.ok(!solar.ok && !badZoneError.ok && solar.error === badZoneError.error);
  // Blank timezone with no longitude is the plain civil clock.
  assert.equal(ok(calculateBaziChartTool({ ...MALE_1990, timezone: " " })).data.timeBasis, "civil_clock");
  // An unknown hour with a valid place still charts from local noon.
  assert.equal(
    ok(calculateBaziChartTool({ birth_date: "1990-05-15", birth_time: null, timezone: "Asia/Shanghai", longitude: 116.4 })).data.timeBasis,
    "unknown_hour",
  );
});

function pillarsOf(result: ReturnType<typeof calculateBaziChartTool>) {
  const { pillars, timeBasis } = ok(result).data;
  return [pillars.year.ganZhi, pillars.month.ganZhi, pillars.day.ganZhi, pillars.hour?.ganZhi ?? null, timeBasis];
}

test("a timezone alone compares solar terms at the birth instant on the civil clock", () => {
  // New York 05:00 is 18:00 in Beijing, after 立春 (16:27). Without a zone the clock is read as Beijing time.
  const newYork = { birth_date: "2024-02-04", birth_time: "05:00", gender: "male" };
  const zoned = pillarsOf(calculateBaziChartTool({ ...newYork, timezone: "America/New_York" }));
  assert.deepEqual(zoned.slice(0, 2), ["甲辰", "丙寅"]);
  assert.equal(zoned[4], "civil_clock");
  assert.deepEqual(pillarsOf(calculateBaziChartTool(newYork)).slice(0, 2), ["癸卯", "乙丑"]);
  const luck = ok(getLuckPillarsTool({ ...newYork, timezone: "America/New_York" }));
  assert.equal(luck.data.timeBasis, "civil_clock");
  assert.ok(detectBranchInteractionsTool({ ...newYork, timezone: "America/New_York", year: 2030 }).ok);

  // Shanghai, 1990 daylight saving: day and hour stay on the civil clock, no longitude correction.
  assert.deepEqual(pillarsOf(calculateBaziChartTool({ ...MALE_1990, timezone: "Asia/Shanghai" })), [
    "庚午", "辛巳", "庚辰", "庚辰", "civil_clock",
  ]);

  // Unknown hour: a zone alone is accepted and the chart is the local-noon three pillars.
  assert.deepEqual(
    pillarsOf(calculateBaziChartTool({ birth_date: "1990-05-15", birth_time: null, timezone: "Asia/Shanghai" })),
    ["庚午", "辛巳", "庚辰", null, "unknown_hour"],
  );
  assert.equal(calculateBaziChartTool({ birth_date: "1990-05-15", birth_time: null, timezone: "Mars/Olympus" }).ok, false);

  // Unknown hour in New York on 立春 day: noon there is 01:00 next day in Beijing, after 立春.
  const nyNoon = { birth_date: "2024-02-04", birth_time: null, gender: "male" };
  assert.deepEqual(pillarsOf(calculateBaziChartTool({ ...nyNoon, timezone: "America/New_York" })), [
    "甲辰", "丙寅", "戊戌", null, "unknown_hour",
  ]);
  // Without a zone, noon is read as Beijing time, before 立春 (16:27).
  assert.deepEqual(pillarsOf(calculateBaziChartTool(nyNoon)).slice(0, 2), ["癸卯", "乙丑"]);
  // Longitude is not used for an unknown hour.
  assert.deepEqual(
    pillarsOf(calculateBaziChartTool({ ...nyNoon, timezone: "America/New_York", longitude: -74.006 })),
    pillarsOf(calculateBaziChartTool({ ...nyNoon, timezone: "America/New_York" })),
  );
});

test("chart tool descriptions say solar terms default to Beijing time", () => {
  for (const name of ["calculate_bazi_chart", "get_luck_pillars", "detect_branch_interactions"] as const) {
    assert.match(TOOL_DEFINITIONS[name].description, /Beijing time \(UTC\+8\)/);
  }
});
