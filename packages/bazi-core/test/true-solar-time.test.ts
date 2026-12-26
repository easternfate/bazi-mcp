import assert from "node:assert/strict";
import test from "node:test";

import { Solar } from "lunar-javascript";

import { calculateChart, computeBazi } from "../src/index.js";
import {
  computeTrueSolarTime,
  equationOfTimeMinutes,
  formatCivilClock,
  ianaWallOffsetMinutes,
  jieqiBeijingClock,
  longitudeCorrectionMinutes,
  standardMeridianDegrees,
  trueSolarTimeFromOffsets,
  wallClockToUtcMs,
  type CivilClock,
} from "../src/true-solar-time.js";

// Reference coordinates for the cities used below.
const REFERENCE_PLACES = {
  beijing: { longitude: 116.4074, timeZone: "Asia/Shanghai" },
  shanghai: { longitude: 121.4737, timeZone: "Asia/Shanghai" },
  urumqi: { longitude: 87.6168, timeZone: "Asia/Urumqi" },
  lhasa: { longitude: 91.1721, timeZone: "Asia/Shanghai" },
  tokyo: { longitude: 139.6503, timeZone: "Asia/Tokyo" },
  seoul: { longitude: 126.978, timeZone: "Asia/Seoul" },
} as const;
const BEIJING = REFERENCE_PLACES.beijing;
const URUMQI = REFERENCE_PLACES.urumqi;
function cityById(id: string) {
  return (REFERENCE_PLACES as Record<string, { longitude: number; timeZone: string }>)[id] ?? null;
}

const BEIJING_CLOCK = { year: 2001, month: 4, day: 15, hour: 23, minute: 12, second: 0 };

const TOKYO = cityById("tokyo");
const SEOUL = cityById("seoul");

/** lunar-javascript prints 节气 as 北京时间, eight hours ahead of UTC. */
function jieqiUtcMs(name: string, near: CivilClock): number {
  const term = Solar.fromYmdHms(near.year, near.month, near.day, 12, 0, 0).getLunar().getJieQiTable()[name];
  assert.ok(term, name);
  return (
    Date.UTC(term.getYear(), term.getMonth() - 1, term.getDay(), term.getHour(), term.getMinute(), term.getSecond()) -
    8 * 60 * 60 * 1000
  );
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Year and month must follow the IANA instant. `misreadMonth` is computeBazi
 * on the same wall digits, which is what happens if that wall is treated as UTC+8.
 */
function assertJieqiMonth(input: {
  cityId: string;
  zone: string;
  term: string;
  wall: CivilClock;
  birthUtc: string;
  termUtc: string;
  deltaMinutes: number;
  offsetMinutes: number;
  beijingClock: string;
  year: string;
  month: string;
  misreadMonth: string;
}) {
  const city = cityById(input.cityId);
  assert.ok(city);
  assert.equal(city.timeZone, input.zone);
  const birthUtc = wallClockToUtcMs(city.timeZone, input.wall);
  assert.ok(birthUtc != null);
  assert.equal(new Date(birthUtc).toISOString(), input.birthUtc);
  const termUtc = jieqiUtcMs(input.term, input.wall);
  assert.equal(new Date(termUtc).toISOString(), input.termUtc);
  assert.equal(birthUtc - termUtc, input.deltaMinutes * 60_000);
  assert.ok(Math.abs(input.deltaMinutes) >= 30 && Math.abs(input.deltaMinutes) <= 50);
  assert.equal(ianaWallOffsetMinutes(city.timeZone, input.wall), input.offsetMinutes);
  const beijing = jieqiBeijingClock(city.timeZone, input.wall);
  assert.ok(beijing);
  assert.equal(formatCivilClock(beijing), input.beijingClock);

  const misread = computeBazi(input.wall);
  assert.equal(`${misread.month.stem}${misread.month.branch}`, input.misreadMonth);

  const pro = calculateChart({
    birthDate: `${input.wall.year}-${pad2(input.wall.month)}-${pad2(input.wall.day)}`,
    birthTime: `${pad2(input.wall.hour)}:${pad2(input.wall.minute)}:${pad2(input.wall.second)}`,
    gender: "male",
    timezone: city.timeZone,
    longitude: city.longitude,
  });
  assert.equal(pro?.year.ganZhi, input.year);
  assert.equal(pro?.month.ganZhi, input.month);
  assert.equal(pro?.timeBasis, "true_solar");
}

test("equation of time matches the NOAA simplified series and is not a constant", () => {
  const november = equationOfTimeMinutes({ year: 2010, month: 11, day: 3, hour: 12, minute: 0, second: 0 });
  const february = equationOfTimeMinutes({ year: 2010, month: 2, day: 11, hour: 12, minute: 0, second: 0 });
  const march = equationOfTimeMinutes({ year: 2010, month: 3, day: 5, hour: 10, minute: 30, second: 0 });
  assert.ok(Math.abs(november - 16.365260290910168) < 1e-9);
  assert.ok(Math.abs(february - -14.199747682771244) < 1e-9);
  assert.notEqual(november, february);
  assert.notEqual(march, november);
  assert.ok(Math.abs(november) < 16.5);
  assert.ok(Math.abs(february) < 16.5);
  assert.ok(Math.abs(march) < 16.5);
});

test("longitude correction is four minutes per degree from the standard meridian", () => {
  assert.equal(standardMeridianDegrees(480), 120);
  assert.equal(standardMeridianDegrees(360), 90);
  assert.ok(Math.abs(longitudeCorrectionMinutes(BEIJING.longitude, 120) - -14.3704) < 1e-9);
  assert.ok(Math.abs(longitudeCorrectionMinutes(URUMQI.longitude, 90) - -9.5328) < 1e-9);
  assert.equal(BEIJING.timeZone, "Asia/Shanghai");
  assert.equal(URUMQI.timeZone, "Asia/Urumqi");
});

test("China daylight saving 1986-1991 comes from IANA and can change the hour branch", () => {
  const noon = { minute: 0, second: 0, hour: 12 };
  assert.equal(ianaWallOffsetMinutes("Asia/Shanghai", { year: 1986, month: 5, day: 3, ...noon }), 480);
  assert.equal(
    ianaWallOffsetMinutes("Asia/Shanghai", { year: 1986, month: 5, day: 4, hour: 3, minute: 0, second: 0 }),
    540,
  );
  assert.equal(ianaWallOffsetMinutes("Asia/Shanghai", { year: 1988, month: 1, day: 15, ...noon }), 480);
  assert.equal(ianaWallOffsetMinutes("Asia/Shanghai", { year: 1991, month: 4, day: 14, ...noon }), 540);
  assert.equal(ianaWallOffsetMinutes("Asia/Shanghai", { year: 1991, month: 9, day: 15, ...noon }), 480);
  assert.equal(ianaWallOffsetMinutes("Asia/Shanghai", { year: 1992, month: 7, day: 15, ...noon }), 480);

  const during = computeTrueSolarTime({
    year: 1988,
    month: 7,
    day: 15,
    hour: 0,
    minute: 20,
    second: 0,
    longitude: BEIJING.longitude,
    timeZone: "Asia/Shanghai",
  });
  assert.ok(during);
  assert.equal(during.wallOffsetMinutes, 540);
  assert.equal(during.standardOffsetMinutes, 480);
  assert.equal(during.dstOffsetMinutes, 60);
  assert.equal(formatCivilClock(during.trueSolar), "1988-07-14 22:59:47");
  assert.equal(computeBazi({ ...during.trueSolar }).hour?.branch, "亥");

  const ignored = trueSolarTimeFromOffsets({
    clock: { year: 1988, month: 7, day: 15, hour: 0, minute: 20, second: 0 },
    longitudeEast: BEIJING.longitude,
    wallOffsetMinutes: 480,
    standardOffsetMinutes: 480,
  });
  assert.equal(ignored.dstOffsetMinutes, 0);
  assert.equal(formatCivilClock(ignored.trueSolar), "1988-07-14 23:59:47");
  assert.equal(computeBazi({ ...ignored.trueSolar }).hour?.branch, "子");

  const after = computeTrueSolarTime({
    year: 1992,
    month: 7,
    day: 15,
    hour: 12,
    minute: 0,
    second: 0,
    longitude: BEIJING.longitude,
    timeZone: "Asia/Shanghai",
  });
  assert.equal(after?.dstOffsetMinutes, 0);
  assert.equal(after?.standardOffsetMinutes, 480);
});

test("Japan and Korea historical daylight saving is removed before longitude and the equation of time", () => {
  assert.ok(TOKYO && SEOUL);
  const noon = { hour: 12, minute: 0, second: 0 };
  assert.equal(ianaWallOffsetMinutes("Asia/Tokyo", { year: 1948, month: 1, day: 15, ...noon }), 540);
  assert.equal(ianaWallOffsetMinutes("Asia/Tokyo", { year: 1948, month: 7, day: 15, ...noon }), 600);
  assert.equal(ianaWallOffsetMinutes("Asia/Tokyo", { year: 1951, month: 7, day: 15, ...noon }), 600);
  assert.equal(ianaWallOffsetMinutes("Asia/Tokyo", { year: 1952, month: 7, day: 15, ...noon }), 540);

  const tokyo = computeTrueSolarTime({
    year: 1949,
    month: 7,
    day: 15,
    hour: 1,
    minute: 10,
    second: 0,
    longitude: TOKYO.longitude,
    timeZone: TOKYO.timeZone,
  });
  assert.ok(tokyo);
  assert.equal(tokyo.wallOffsetMinutes, 600);
  assert.equal(tokyo.standardOffsetMinutes, 540);
  assert.equal(tokyo.dstOffsetMinutes, 60);
  assert.equal(tokyo.standardMeridianDegrees, 135);
  assert.equal(formatCivilClock(tokyo.localStandard), "1949-07-15 00:10:00");
  assert.ok(tokyo.longitudeCorrectionMinutes > 0);
  assert.equal(formatCivilClock(tokyo.trueSolar), "1949-07-15 00:22:52");
  assert.equal(computeBazi(tokyo.trueSolar).hour?.branch, "子");

  const tokyoIgnored = trueSolarTimeFromOffsets({
    clock: { year: 1949, month: 7, day: 15, hour: 1, minute: 10, second: 0 },
    longitudeEast: TOKYO.longitude,
    wallOffsetMinutes: 540,
    standardOffsetMinutes: 540,
  });
  assert.equal(tokyoIgnored.dstOffsetMinutes, 0);
  assert.equal(formatCivilClock(tokyoIgnored.trueSolar), "1949-07-15 01:22:52");
  assert.equal(computeBazi(tokyoIgnored.trueSolar).hour?.branch, "丑");

  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1948, month: 7, day: 15, ...noon }), 600);
  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1987, month: 1, day: 15, ...noon }), 540);
  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1987, month: 7, day: 15, ...noon }), 600);
  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1988, month: 7, day: 15, ...noon }), 600);
  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1989, month: 7, day: 15, ...noon }), 540);
  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1960, month: 1, day: 15, ...noon }), 510);
  assert.equal(ianaWallOffsetMinutes("Asia/Seoul", { year: 1960, month: 7, day: 15, ...noon }), 570);

  const seoul = computeTrueSolarTime({
    year: 1987,
    month: 7,
    day: 15,
    hour: 0,
    minute: 20,
    second: 0,
    longitude: SEOUL.longitude,
    timeZone: SEOUL.timeZone,
  });
  assert.ok(seoul);
  assert.equal(seoul.dstOffsetMinutes, 60);
  assert.equal(seoul.standardOffsetMinutes, 540);
  assert.equal(formatCivilClock(seoul.localStandard), "1987-07-14 23:20:00");
  assert.ok(seoul.longitudeCorrectionMinutes < 0);
  assert.equal(formatCivilClock(seoul.trueSolar), "1987-07-14 22:42:11");
  assert.equal(computeBazi(seoul.trueSolar).hour?.branch, "亥");

  const seoulIgnored = trueSolarTimeFromOffsets({
    clock: { year: 1987, month: 7, day: 15, hour: 0, minute: 20, second: 0 },
    longitudeEast: SEOUL.longitude,
    wallOffsetMinutes: 540,
    standardOffsetMinutes: 540,
  });
  assert.equal(formatCivilClock(seoulIgnored.trueSolar), "1987-07-14 23:42:11");
  assert.equal(computeBazi(seoulIgnored.trueSolar).hour?.branch, "子");

  const seoul1960 = computeTrueSolarTime({
    year: 1960,
    month: 6,
    day: 15,
    hour: 12,
    minute: 0,
    second: 0,
    longitude: SEOUL.longitude,
    timeZone: SEOUL.timeZone,
  });
  assert.equal(seoul1960?.wallOffsetMinutes, 570);
  assert.equal(seoul1960?.standardOffsetMinutes, 510);
  assert.equal(seoul1960?.dstOffsetMinutes, 60);
  assert.equal(seoul1960?.standardMeridianDegrees, 127.5);
});

test("Tokyo compares the JST instant with 惊蛰, and a UTC+8 reading of the wall is a different month only before the term", () => {
  assert.ok(TOKYO);
  // UTC+9. Reading the wall as UTC+8 moves the compared instant one hour later,
  // so 40 minutes after 惊蛰 is 丁卯 either way. The flip is 40 minutes before.
  assertJieqiMonth({
    cityId: "tokyo",
    zone: "Asia/Tokyo",
    term: "惊蛰",
    wall: { year: 2024, month: 3, day: 5, hour: 12, minute: 2, second: 45 },
    birthUtc: "2024-03-05T03:02:45.000Z",
    termUtc: "2024-03-05T02:22:45.000Z",
    deltaMinutes: 40,
    offsetMinutes: 540,
    beijingClock: "2024-03-05 11:02:45",
    year: "甲辰",
    month: "丁卯",
    misreadMonth: "丁卯",
  });
  assertJieqiMonth({
    cityId: "tokyo",
    zone: "Asia/Tokyo",
    term: "惊蛰",
    wall: { year: 2024, month: 3, day: 5, hour: 10, minute: 42, second: 45 },
    birthUtc: "2024-03-05T01:42:45.000Z",
    termUtc: "2024-03-05T02:22:45.000Z",
    deltaMinutes: -40,
    offsetMinutes: 540,
    beijingClock: "2024-03-05 09:42:45",
    year: "甲辰",
    month: "丙寅",
    misreadMonth: "丁卯",
  });
});

test("Seoul compares the KST instant with 清明, and a UTC+8 reading flips the month only before the term", () => {
  assert.ok(SEOUL);
  assertJieqiMonth({
    cityId: "seoul",
    zone: "Asia/Seoul",
    term: "清明",
    wall: { year: 2024, month: 4, day: 4, hour: 16, minute: 42, second: 17 },
    birthUtc: "2024-04-04T07:42:17.000Z",
    termUtc: "2024-04-04T07:02:17.000Z",
    deltaMinutes: 40,
    offsetMinutes: 540,
    beijingClock: "2024-04-04 15:42:17",
    year: "甲辰",
    month: "戊辰",
    misreadMonth: "戊辰",
  });
  assertJieqiMonth({
    cityId: "seoul",
    zone: "Asia/Seoul",
    term: "清明",
    wall: { year: 2024, month: 4, day: 4, hour: 15, minute: 22, second: 17 },
    birthUtc: "2024-04-04T06:22:17.000Z",
    termUtc: "2024-04-04T07:02:17.000Z",
    deltaMinutes: -40,
    offsetMinutes: 540,
    beijingClock: "2024-04-04 14:22:17",
    year: "甲辰",
    month: "丁卯",
    misreadMonth: "戊辰",
  });
});

test("Shanghai daylight saving in 1988 is included when the birth instant is compared with 芒种", () => {
  assert.equal(cityById("shanghai")?.timeZone, "Asia/Shanghai");
  assertJieqiMonth({
    cityId: "shanghai",
    zone: "Asia/Shanghai",
    term: "芒种",
    wall: { year: 1988, month: 6, day: 5, hour: 20, minute: 54, second: 53 },
    birthUtc: "1988-06-05T11:54:53.000Z",
    termUtc: "1988-06-05T11:14:53.000Z",
    deltaMinutes: 40,
    offsetMinutes: 540,
    beijingClock: "1988-06-05 19:54:53",
    year: "戊辰",
    month: "戊午",
    misreadMonth: "戊午",
  });
  assertJieqiMonth({
    cityId: "shanghai",
    zone: "Asia/Shanghai",
    term: "芒种",
    wall: { year: 1988, month: 6, day: 5, hour: 19, minute: 34, second: 53 },
    birthUtc: "1988-06-05T10:34:53.000Z",
    termUtc: "1988-06-05T11:14:53.000Z",
    deltaMinutes: -40,
    offsetMinutes: 540,
    beijingClock: "1988-06-05 18:34:53",
    year: "戊辰",
    month: "丁巳",
    misreadMonth: "戊午",
  });
});

test("Urumqi uses Asia/Urumqi, so 40 minutes after 惊蛰 is 丁卯 and a UTC+8 reading is still 丙寅", () => {
  assert.equal(URUMQI.timeZone, "Asia/Urumqi");
  assertJieqiMonth({
    cityId: "urumqi",
    zone: "Asia/Urumqi",
    term: "惊蛰",
    wall: { year: 2024, month: 3, day: 5, hour: 9, minute: 2, second: 45 },
    birthUtc: "2024-03-05T03:02:45.000Z",
    termUtc: "2024-03-05T02:22:45.000Z",
    deltaMinutes: 40,
    offsetMinutes: 360,
    beijingClock: "2024-03-05 11:02:45",
    year: "甲辰",
    month: "丁卯",
    misreadMonth: "丙寅",
  });
});
