import assert from 'node:assert/strict';
import test from 'node:test';
import {
  luckInteractions,
  natalInteractions,
  yearInteractions,
  type Interaction,
  getYearGanZhi,
  luckCycleForYear,
  calculateChart,
  type BaziChart,
} from '../src/index.js';

const MALE_1990 = {
  birthDate: '1990-05-15',
  birthTime: '08:30',
  gender: 'male',
} as const;

function multiset(chars: string): string {
  return [...chars].sort().join('');
}

function hasKind(items: Interaction[], kind: string, chars: string): Interaction | undefined {
  const key = multiset(chars);
  return items.find((item) => item.kind === kind && multiset(item.chars) === key);
}

function allowedFor(chart: BaziChart, year: number): Interaction[] {
  const ganZhi = getYearGanZhi(year);
  const luck = luckCycleForYear(chart, year)?.ganZhi ?? null;
  return [
    ...natalInteractions(chart),
    ...(luck ? luckInteractions(chart, luck) : []),
    ...yearInteractions(chart, ganZhi, luck),
  ];
}

function pillar(ganZhi: string) {
  return {
    stem: ganZhi[0] ?? '',
    branch: ganZhi[1] ?? '',
    ganZhi,
    stemTenGod: '',
    hiddenStems: [] as string[],
    hiddenTenGods: [] as string[],
    naYin: '',
  };
}

function chartFrom(pillars: { year: string; month: string; day: string; hour: string }): BaziChart {
  return {
    year: pillar(pillars.year),
    month: pillar(pillars.month),
    day: pillar(pillars.day),
    hour: pillar(pillars.hour),
    dayMaster: pillars.day[0] ?? '',
    dayMasterElement: 'metal',
    taiYuan: '',
    mingGong: '',
    daYun: null,
  };
}

test('natal chart of the 1990 fixture has 辰辰自刑 and no 伏吟', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);
  const natal = natalInteractions(chart);
  const selfPunishment = hasKind(natal, '自刑', '辰辰');
  assert.ok(selfPunishment);
  assert.equal(selfPunishment.label, '辰辰自刑（日支辰/时支辰）');
  assert.deepEqual(selfPunishment.positions, ['日支', '时支']);
  assert.equal(natal.some((item) => item.kind === '伏吟'), false);
});

test('known year interactions for the 1990 male fixture', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);

  const year = (value: number) => {
    const ganZhi = getYearGanZhi(value);
    const luck = luckCycleForYear(chart, value)?.ganZhi ?? null;
    return yearInteractions(chart, ganZhi, luck);
  };

  const he2025 = hasKind(year(2025), '五合', '乙庚');
  assert.ok(he2025);
  assert.equal(he2025.label, '乙庚合（流年干乙·年干庚/日干庚/时干庚）');
  assert.ok(he2025.positions.includes('流年干'));
  assert.ok(he2025.positions.includes('日干'));

  for (const value of [2018, 2030]) {
    const clash = hasKind(year(value), '六冲', '辰戌');
    assert.ok(clash, String(value));
    assert.equal(clash.label, '辰戌冲（流年支戌·日支辰/时支辰）');
  }

  for (const value of [2019, 2031]) {
    const clash = hasKind(year(value), '六冲', '巳亥');
    assert.ok(clash, String(value));
    assert.ok(clash.positions.includes('流年支'));
    assert.ok(clash.positions.includes('月支'));
  }

  const maoYou = hasKind(year(2035), '六冲', '卯酉');
  assert.ok(maoYou);
  assert.equal(maoYou.label, '卯酉冲（流年支卯·大运支酉）');

  const sanHe2033 = hasKind(year(2033), '三合', '巳酉丑');
  assert.ok(sanHe2033);
  assert.equal(sanHe2033.label, '巳酉丑三合（流年支丑·大运支酉·月支巳）');
  assert.deepEqual(sanHe2033.positions, ['流年支', '大运支', '月支']);

  const hai2023 = hasKind(year(2023), '六害', '卯辰');
  assert.ok(hai2023);
  assert.ok(hai2023.positions.includes('流年支'));
  assert.ok(hai2023.positions.includes('日支'));

  const sanHe2020 = hasKind(year(2020), '三合', '申子辰');
  assert.ok(sanHe2020);
  assert.equal(sanHe2020.label, '申子辰三合（流年支子·大运支申·日支辰/时支辰）');
  assert.ok(sanHe2020.positions.includes('流年支'));
  assert.ok(sanHe2020.positions.includes('大运支'));
  assert.ok(sanHe2020.positions.includes('日支'));

  const he2016 = hasKind(year(2016), '六合', '巳申');
  assert.ok(he2016);
  assert.equal(he2016.label, '巳申合（流年支申·月支巳）');

  const ban2032 = hasKind(year(2032), '半合', '子辰');
  assert.ok(ban2032);
  assert.ok(ban2032.positions.includes('流年支'));
  assert.ok(ban2032.positions.includes('日支'));
});

test('奇门 negatives do not invent combinations for the 1990 male fixture', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);
  const heKinds = new Set(['五合', '六合', '三合', '半合', '三会']);

  const y2032 = allowedFor(chart, 2032);
  assert.equal(hasKind(y2032, '三合', '申子辰'), undefined);
  assert.ok(hasKind(y2032, '半合', '子辰'));

  const y2017 = allowedFor(chart, 2017);
  assert.equal(
    y2017.some((item) => heKinds.has(item.kind) && item.chars.includes('丁')),
    false,
  );

  const y2023 = allowedFor(chart, 2023);
  assert.equal(
    y2023.some((item) => heKinds.has(item.kind) && item.chars.includes('癸')),
    false,
  );

  const y2034 = allowedFor(chart, 2034);
  assert.equal(y2034.some((item) => multiset(item.chars) === multiset('寅酉')), false);

  const y2016 = allowedFor(chart, 2016);
  assert.equal(y2016.some((item) => multiset(item.chars) === multiset('丙癸')), false);

  const y2029 = allowedFor(chart, 2029);
  assert.equal(y2029.some((item) => item.kind === '伏吟'), false);

  const y2031 = allowedFor(chart, 2031);
  assert.equal(
    y2031.some((item) => heKinds.has(item.kind) && multiset(item.chars) === multiset('乙辛')),
    false,
  );
  assert.ok(hasKind(y2031, '相冲', '乙辛'));
});

test('every luck item touches 大运 and every year item touches 流年', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);
  assert.ok(chart.daYun);
  for (const cycle of chart.daYun.cycles) {
    const items = luckInteractions(chart, cycle.ganZhi);
    for (const item of items) {
      assert.ok(item.positions.some((pos) => pos.startsWith('大运')));
    }
  }
  for (const year of [2016, 2020, 2025, 2032, 2035, 2050]) {
    const ganZhi = getYearGanZhi(year);
    const luckGanZhi: string | null = luckCycleForYear(chart, year)?.ganZhi ?? null;
    const items = yearInteractions(chart, ganZhi, luckGanZhi);
    for (const item of items) {
      assert.ok(item.positions.some((pos) => pos.startsWith('流年')));
    }
  }
});

test('2035 乙卯 with 大运 乙酉 is 天比地冲, and 反吟 stays on 天克地冲', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);
  const items = yearInteractions(chart, '乙卯', '乙酉');
  const tianBi = hasKind(items, '天比地冲', '乙卯乙酉');
  assert.ok(tianBi);
  assert.equal(tianBi.chars, '乙卯乙酉');
  assert.equal(tianBi.label.includes('天比地冲'), true);
  assert.equal(hasKind(items, '天克地冲', '乙卯乙酉'), undefined);

  const allowed = allowedFor(chart, 2035);
});

test('伏吟 matches the whole pillar and 天克地冲 needs both a stem clash and a branch clash', () => {
  const chart = calculateChart(MALE_1990);
  assert.ok(chart);
  const luck2050 = luckCycleForYear(chart, 2050)?.ganZhi ?? null;
  const fuYin = hasKind(yearInteractions(chart, getYearGanZhi(2050), luck2050), '伏吟', '庚午');
  assert.ok(fuYin);
  assert.deepEqual(fuYin.positions, ['流年干', '流年支', '年干', '年支']);

  const tianKe = hasKind(yearInteractions(chart, '甲子', null), '天克地冲', '甲子庚午');
  assert.ok(tianKe);
  assert.ok(tianKe.positions.includes('流年干'));
  assert.ok(tianKe.positions.includes('年支'));
  assert.ok(hasKind(yearInteractions(chart, '甲子', null), '相冲', '甲庚'));
  assert.ok(hasKind(yearInteractions(chart, '甲子', null), '六冲', '子午'));
});

test('半合 excludes the pairs that skip the 旺 branch', () => {
  const skipped = natalInteractions(
    chartFrom({ year: '庚申', month: '庚辰', day: '辛亥', hour: '辛未' }),
  );
  assert.equal(skipped.some((item) => item.kind === '半合'), false);
  assert.equal(skipped.some((item) => multiset(item.chars) === multiset('申辰')), false);
  assert.equal(skipped.some((item) => multiset(item.chars) === multiset('亥未')), false);

  const otherSkip = natalInteractions(
    chartFrom({ year: '庚寅', month: '庚戌', day: '辛巳', hour: '辛丑' }),
  );
  assert.equal(otherSkip.some((item) => item.kind === '半合'), false);
  assert.equal(otherSkip.some((item) => multiset(item.chars) === multiset('寅戌')), false);
  assert.equal(otherSkip.some((item) => multiset(item.chars) === multiset('巳丑')), false);

  const half = natalInteractions(
    chartFrom({ year: '庚子', month: '庚辰', day: '辛午', hour: '辛未' }),
  );
  assert.ok(hasKind(half, '半合', '子辰'));
  assert.equal(hasKind(half, '三合', '申子辰'), undefined);

  const full = natalInteractions(
    chartFrom({ year: '庚申', month: '壬子', day: '庚辰', hour: '辛巳' }),
  );
  assert.ok(hasKind(full, '三合', '申子辰'));
  assert.ok(hasKind(full, '半合', '子辰'));
  assert.ok(hasKind(full, '半合', '申子'));
});

test('exact annual harm keeps each natal Horse and excludes the luck pillar', () => {
  const chart = chartFrom({ year: '庚午', month: '壬午', day: '辛丑', hour: '乙未' });
  const exact = yearInteractions(chart, '己丑', '庚辰', { exact: true });
  assert.deepEqual(
    exact.filter(item => item.kind === '六害' && item.chars === '丑午').map(item => item.positions),
    [['流年支', '年支'], ['流年支', '月支']],
  );
  assert.deepEqual(
    hasKind(yearInteractions(chart, '己丑', '庚辰'), '六害', '丑午')?.positions,
    ['流年支', '年支', '月支', '日支'],
  );
});

test('exact full-pillar and triple relations include only occurrences in scope', () => {
  const chart = chartFrom({ year: '辛亥', month: '乙巳', day: '辛亥', hour: '辛卯' });
  const exact = yearInteractions(chart, '乙巳', '乙未', { exact: true });
  assert.deepEqual(exact.filter(item => item.kind === '天克地冲').map(item => item.positions), [
    ['流年干', '流年支', '年干', '年支'],
    ['流年干', '流年支', '日干', '日支'],
  ]);
  assert.deepEqual(exact.filter(item => item.kind === '伏吟').map(item => item.positions), [
    ['流年干', '流年支', '月干', '月支'],
  ]);
  const luck = luckInteractions(chart, '乙未', { exact: true });
  assert.deepEqual(luck.filter(item => item.kind === '三合').map(item => item.positions), [
    ['大运支', '年支', '时支'],
    ['大运支', '日支', '时支'],
  ]);
});
