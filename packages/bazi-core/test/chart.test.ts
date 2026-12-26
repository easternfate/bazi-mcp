import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateChart, computeBazi, getYearGanZhi, luckCycleForYear } from '../src/index.js';
const MALE_1990 = {
  birthDate: '1990-05-15',
  birthTime: '08:30',
  gender: 'male',
} as const;

function hourOf(chart: { hour: { ganZhi: string } | null } | null | undefined): string {
  if (!chart?.hour) throw new Error('expected an hour pillar');
  return chart.hour.ganZhi;
}

test('1990-05-15 08:30 male matches the free-reading pillars', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);
  assert.equal(chart.year.ganZhi, '庚午');
  assert.equal(chart.month.ganZhi, '辛巳');
  assert.equal(chart.day.ganZhi, '庚辰');
  assert.equal(hourOf(chart), '庚辰');
  assert.equal(chart.dayMaster, '庚');
  assert.equal(chart.dayMasterElement, 'metal');
  assert.equal(chart.day.stemTenGod, '日主');
  assert.deepEqual(chart.day.hiddenStems, ['戊', '乙', '癸']);
  assert.equal(chart.taiYuan, '壬申');
  assert.equal(chart.mingGong, '甲申');
  assert.ok(chart.daYun);
  assert.equal(chart.daYun.gender, 'male');
  assert.equal(chart.daYun.startYears, 7);
  assert.equal(chart.daYun.startMonths, 3);
  assert.equal(chart.daYun.startDays, 20);
  assert.ok(chart.daYun.cycles.length >= 9);
  assert.deepEqual(
    chart.daYun.cycles.slice(0, 5).map(({ ganZhi, startYear, startAge }) => ({
      ganZhi,
      startYear,
      startAge,
    })),
    [
      { ganZhi: '壬午', startYear: 1997, startAge: 8 },
      { ganZhi: '癸未', startYear: 2007, startAge: 18 },
      { ganZhi: '甲申', startYear: 2017, startAge: 28 },
      { ganZhi: '乙酉', startYear: 2027, startAge: 38 },
      { ganZhi: '丙戌', startYear: 2037, startAge: 48 },
    ],
  );

  const free = computeBazi({ year: 1990, month: 5, day: 15, hour: 8, minute: 30 });
  assert.equal(free.year.stem + free.year.branch, chart.year.ganZhi);
  assert.equal(free.month.stem + free.month.branch, chart.month.ganZhi);
  assert.equal(free.day.stem + free.day.branch, chart.day.ganZhi);
  assert.equal(free.hour.stem + free.hour.branch, hourOf(chart));
  assert.equal(free.dayMaster, chart.dayMaster);

  const withSeconds = calculateChart({
    birthDate: '1990-05-15',
    birthTime: '08:30:00',
    gender: 'Male',
  });
  assert.ok(withSeconds);
  assert.ok(withSeconds.daYun);
  assert.equal(withSeconds.day.ganZhi, chart.day.ganZhi);
  assert.equal(hourOf(withSeconds), hourOf(chart));
  assert.equal(withSeconds.daYun.gender, 'male');
});

test('late zi hour keeps the same day pillar and early zi hour starts female luck in 1993', () => {
  const late = calculateChart({
    birthDate: '1990-05-15',
    birthTime: '23:30',
    gender: 'male',
  });
  assert.ok(late);
  assert.equal(late.day.ganZhi, '庚辰');
  assert.equal(hourOf(late), '戊子');

  const early = calculateChart({
    birthDate: '1990-05-15',
    birthTime: '00:30',
    gender: 'female',
  });
  assert.ok(early);
  assert.ok(early.daYun);
  assert.equal(early.day.ganZhi, '庚辰');
  assert.equal(hourOf(early), '丙子');
  assert.equal(early.daYun.cycles[0]?.ganZhi, '庚辰');
  assert.equal(early.daYun.cycles[0]?.startYear, 1993);
  assert.equal(early.daYun.cycles[0]?.startAge, 4);
});

test('uses the given wall-clock time with no timezone conversion', () => {
  // 1985-11-03 14:20 is America/New_York civil time. The chart reads those numbers as-is.
  const chart = calculateChart({
    birthDate: '1985-11-03',
    birthTime: '14:20',
    gender: 'female',
  });
  assert.ok(chart);
  assert.equal(chart.year.ganZhi, '乙丑');
  assert.equal(chart.month.ganZhi, '丙戌');
  assert.equal(chart.day.ganZhi, '丙午');
  assert.equal(hourOf(chart), '乙未');
  assert.equal(chart.dayMaster, '丙');
});

test('returns null for unparsable or out-of-range birth input', () => {
  assert.equal(
    calculateChart({ birthDate: '1990-13-40', birthTime: '08:30', gender: 'male' }),
    null,
  );
  assert.equal(
    calculateChart({ birthDate: '1990-05-15', birthTime: '25:99', gender: 'male' }),
    null,
  );
  assert.equal(
    calculateChart({ birthDate: '', birthTime: '', gender: 'male' }),
    null,
  );
  assert.equal(
    calculateChart({ birthDate: 'abc', birthTime: 'abc', gender: null }),
    null,
  );
});


test('a timezone without a longitude uses the birth instant for 节气 and the civil clock for day and hour', () => {
  const zoned = calculateChart({ birthDate: '2024-02-04', birthTime: '05:00', gender: 'male', timezone: 'America/New_York' });
  assert.ok(zoned);
  assert.equal(zoned.year.ganZhi, '甲辰');
  assert.equal(zoned.month.ganZhi, '丙寅');
  assert.equal(zoned.timeBasis, undefined);
  const civil = calculateChart({ birthDate: '2024-02-04', birthTime: '05:00', gender: 'male' });
  assert.equal(zoned.day.ganZhi, civil?.day.ganZhi);
  assert.equal(zoned.hour?.ganZhi, civil?.hour?.ganZhi);
  assert.equal(civil?.year.ganZhi, '癸卯');
  // An invalid zone alone keeps the civil clock; the MCP layer rejects it.
  assert.deepEqual(
    calculateChart({ birthDate: '2024-02-04', birthTime: '05:00', gender: 'male', timezone: 'Mars/Olympus' }),
    civil,
  );
});

test('unknown hour with a timezone compares 节气 at local noon there and keeps the civil date', () => {
  const zoned = calculateChart({ birthDate: '2024-02-04', birthTime: null, gender: 'female', timezone: 'America/New_York' });
  assert.ok(zoned);
  assert.deepEqual([zoned.year.ganZhi, zoned.month.ganZhi, zoned.day.ganZhi], ['甲辰', '丙寅', '戊戌']);
  assert.equal(zoned.hour, null);
  assert.equal(zoned.mingGong, '');
  assert.ok(zoned.daYun);
  const plain = calculateChart({ birthDate: '2024-02-04', birthTime: null, gender: 'female' });
  assert.deepEqual([plain?.year.ganZhi, plain?.month.ganZhi, plain?.day.ganZhi], ['癸卯', '乙丑', '戊戌']);
  // Shanghai noon is Beijing noon, so a zone there changes nothing.
  assert.deepEqual(
    calculateChart({ birthDate: '1990-05-15', birthTime: null, gender: 'male', timezone: 'Asia/Shanghai' }),
    calculateChart({ birthDate: '1990-05-15', birthTime: null, gender: 'male' }),
  );
});
