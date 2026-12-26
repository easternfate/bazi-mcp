/**
 * Stem and branch interactions among the four natal pillars, one luck pillar
 * (大运), and one year pillar (流年). Pure string logic: no lunar-javascript.
 *
 * Positions are 年干/月干/日干/时干/年支/月支/日支/时支/大运干/大运支/流年干/流年支.
 *
 * 天干五合: 甲己、乙庚、丙辛、丁壬、戊癸.
 * 天干相冲: 甲庚、乙辛、丙壬、丁癸.
 *
 * 地支六合: 子丑、寅亥、卯戌、辰酉、巳申、午未.
 * 三合 (all three branches present): 申子辰、亥卯未、寅午戌、巳酉丑.
 * 半合 is only a pair that contains the 旺 branch (子、午、卯、酉) and its 生 or 墓
 * partner: 申子、子辰、亥卯、卯未、寅午、午戌、巳酉、酉丑.
 * 申辰、亥未、寅戌、巳丑 are not 半合. A listed 半合 pair is kept even when the
 * full 三合 is also present.
 * 三会 (all three): 寅卯辰、巳午未、申酉戌、亥子丑.
 *
 * 六冲: 子午、丑未、寅申、卯酉、辰戌、巳亥.
 * 相刑: 寅巳、巳申、寅申、丑戌、戌未、丑未、子卯.
 * 自刑: 辰辰、午午、酉酉、亥亥 (that branch occurs at least twice).
 * 六害: 子未、丑午、寅巳、卯辰、申亥、酉戌.
 * 相破: 子酉、午卯、辰丑、戌未、寅亥、巳申.
 *
 * 伏吟: a new pillar (大运, or 流年) has the same ganzhi as a natal pillar, or
 * 流年 has the same ganzhi as the current 大运. Natal pillars are not 伏吟
 * with each other.
 * 天克地冲（反吟）: for the same pillar pair, the stems 相冲 and the branches
 * 六冲. 反吟 is a synonym label of 天克地冲, not a separate kind.
 * 天比地冲: same stem, branches 六冲. Same scope as 天克地冲 (岁/运 vs 原局
 * pillars and 岁 vs 运; natal-natal pairs only on the 原局 line).
 *
 * natalInteractions reads the four natal pillars.
 * luckInteractions compares 大运 with the natal chart; every item touches 大运.
 * yearInteractions compares 流年 with the natal chart and that year's 大运;
 * every item touches 流年. A 三合 or 三会 may use 流年, 大运, and natal
 * branches together.
 * The same kind and canonical chars are merged into one item by default.
 * Exact mode keeps each occurrence and applies scope before any merging.
 */

import type { BaziChart } from "./compute.js";

export type Interaction = {
  kind: string;
  chars: string;
  label: string;
  positions: string[];
};

const KIND_ORDER = [
  "五合",
  "六合",
  "三合",
  "半合",
  "三会",
  "相冲",
  "六冲",
  "相刑",
  "自刑",
  "六害",
  "相破",
  "伏吟",
  "天克地冲",
  "天比地冲",
] as const;

const LABEL_SUFFIX: Record<string, string> = {
  五合: "合",
  六合: "合",
  三合: "三合",
  半合: "半合",
  三会: "三会",
  相冲: "冲",
  六冲: "冲",
  相刑: "刑",
  自刑: "自刑",
  六害: "害",
  相破: "破",
  伏吟: "伏吟",
  天克地冲: "天克地冲（反吟）",
  天比地冲: "天比地冲",
};

type PillarName = "年" | "月" | "日" | "时" | "大运" | "流年";

type Slot = {
  pillar: PillarName;
  ganZhi: string;
  stem: string;
  branch: string;
  stemPos: string;
  branchPos: string;
};

type Scope = "natal" | "luck" | "year";

type Draft = {
  kind: string;
  chars: string;
  groups: Map<string, string[]>;
};

function pairMap(pairs: readonly string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of pairs) {
    map.set(pair, pair);
    map.set(pair[1] + pair[0], pair);
  }
  return map;
}

const STEM_HE = pairMap(["甲己", "乙庚", "丙辛", "丁壬", "戊癸"]);
const STEM_CHONG = pairMap(["甲庚", "乙辛", "丙壬", "丁癸"]);
const BRANCH_HE = pairMap(["子丑", "寅亥", "卯戌", "辰酉", "巳申", "午未"]);
const BRANCH_CHONG = pairMap(["子午", "丑未", "寅申", "卯酉", "辰戌", "巳亥"]);
const BRANCH_XING = pairMap(["寅巳", "巳申", "寅申", "丑戌", "戌未", "丑未", "子卯"]);
const BRANCH_HAI = pairMap(["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"]);
const BRANCH_PO = pairMap(["子酉", "午卯", "辰丑", "戌未", "寅亥", "巳申"]);
const BAN_HE = pairMap(["申子", "子辰", "亥卯", "卯未", "寅午", "午戌", "巳酉", "酉丑"]);

const SAN_HE = ["申子辰", "亥卯未", "寅午戌", "巳酉丑"] as const;
const SAN_HUI = ["寅卯辰", "巳午未", "申酉戌", "亥子丑"] as const;
const SELF_XING = ["辰", "午", "酉", "亥"] as const;

const PILLAR_RANK: Record<PillarName, number> = {
  流年: 0,
  大运: 1,
  年: 2,
  月: 3,
  日: 4,
  时: 5,
};

function rankPos(pos: string): number {
  const pillar: PillarName = pos.startsWith("流年")
    ? "流年"
    : pos.startsWith("大运")
      ? "大运"
      : (pos[0] as PillarName);
  const pillarRank = PILLAR_RANK[pillar] ?? 9;
  return pillarRank * 2 + (pos.endsWith("支") ? 1 : 0);
}

function slot(pillar: PillarName, ganZhi: string, stem: string, branch: string): Slot {
  return {
    pillar,
    ganZhi,
    stem,
    branch,
    stemPos: `${pillar}干`,
    branchPos: `${pillar}支`,
  };
}

function natalSlots(chart: BaziChart): Slot[] {
  const slots = [
    slot("年", chart.year.ganZhi, chart.year.stem, chart.year.branch),
    slot("月", chart.month.ganZhi, chart.month.stem, chart.month.branch),
    slot("日", chart.day.ganZhi, chart.day.stem, chart.day.branch),
  ];
  if (chart.hour) {
    slots.push(slot("时", chart.hour.ganZhi, chart.hour.stem, chart.hour.branch));
  }
  return slots;
}

function extraSlot(pillar: "大运" | "流年", ganZhi: string | null): Slot | null {
  if (!ganZhi || [...ganZhi].length !== 2) return null;
  const chars = [...ganZhi];
  return slot(pillar, ganZhi, chars[0], chars[1]);
}

function addPositions(groups: Map<string, string[]>, char: string, pos: string) {
  const list = groups.get(char) ?? [];
  if (!list.includes(pos)) list.push(pos);
  groups.set(char, list);
}

function draftFromPairs(
  kind: string,
  chars: string,
  entries: Array<[string, string]>,
): Draft {
  const groups = new Map<string, string[]>();
  for (const [char, pos] of entries) addPositions(groups, char, pos);
  return { kind, chars, groups };
}

function mergeDraft(map: Map<string, Draft>, draft: Draft) {
  const key = `${draft.kind}\0${draft.chars}`;
  const existing = map.get(key);
  if (!existing) {
    const groups = new Map<string, string[]>();
    for (const [char, positions] of draft.groups) groups.set(char, [...positions]);
    map.set(key, { kind: draft.kind, chars: draft.chars, groups });
    return;
  }
  for (const [char, positions] of draft.groups) {
    for (const pos of positions) addPositions(existing.groups, char, pos);
  }
}

function stemRelations(a: string, b: string): Array<{ kind: string; chars: string }> {
  const found: Array<{ kind: string; chars: string }> = [];
  const he = STEM_HE.get(a + b);
  if (he) found.push({ kind: "五合", chars: he });
  const chong = STEM_CHONG.get(a + b);
  if (chong) found.push({ kind: "相冲", chars: chong });
  return found;
}

function branchRelations(a: string, b: string): Array<{ kind: string; chars: string }> {
  const found: Array<{ kind: string; chars: string }> = [];
  const add = (map: Map<string, string>, kind: string) => {
    const chars = map.get(a + b);
    if (chars) found.push({ kind, chars });
  };
  add(BRANCH_HE, "六合");
  add(BAN_HE, "半合");
  add(BRANCH_CHONG, "六冲");
  add(BRANCH_XING, "相刑");
  add(BRANCH_HAI, "六害");
  add(BRANCH_PO, "相破");
  return found;
}

type RecordDraft = (draft: Draft) => void;

function addTriples(slots: Slot[], combos: readonly string[], kind: string, record: RecordDraft) {
  for (const chars of combos) {
    const [first, second, third] = [...chars].map(branch => slots.filter(entry => entry.branch === branch));
    for (const a of first) {
      for (const b of second) {
        for (const c of third) {
          record(draftFromPairs(kind, chars, [a, b, c].map(entry => [entry.branch, entry.branchPos])));
        }
      }
    }
  }
}

function addSelfPunishment(slots: Slot[], record: RecordDraft) {
  for (const branch of SELF_XING) {
    const matches = slots.filter(entry => entry.branch === branch);
    for (let i = 0; i < matches.length; i++) {
      for (let j = i + 1; j < matches.length; j++) {
        record(draftFromPairs("自刑", branch + branch, [
          [branch, matches[i].branchPos], [branch, matches[j].branchPos],
        ]));
      }
    }
  }
}

function fullPillarDraft(kind: string, chars: string, first: Slot, second: Slot): Draft {
  return draftFromPairs(kind, chars, [
    [first.stem, first.stemPos], [first.branch, first.branchPos],
    [second.stem, second.stemPos], [second.branch, second.branchPos],
  ]);
}

function addFuYin(slots: Slot[], scope: Scope, record: RecordDraft) {
  if (scope === "natal") return;
  const incoming = slots.find(entry => entry.pillar === (scope === "year" ? "流年" : "大运"));
  if (!incoming) return;
  for (const match of slots) {
    if (match !== incoming && match.ganZhi === incoming.ganZhi) {
      record(fullPillarDraft("伏吟", incoming.ganZhi, incoming, match));
    }
  }
}

function addSameStemBranchClash(slots: Slot[], record: RecordDraft) {
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.stem !== b.stem) continue;
      const branchChars = BRANCH_CHONG.get(a.branch + b.branch);
      if (!branchChars) continue;
      const first = a.branch === branchChars[0] ? a : b;
      const second = first === a ? b : a;
      record(fullPillarDraft("天比地冲", first.ganZhi + second.ganZhi, first, second));
    }
  }
}

function addTianKeDiChong(slots: Slot[], record: RecordDraft) {
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const stemChars = STEM_CHONG.get(a.stem + b.stem);
      const branchChars = BRANCH_CHONG.get(a.branch + b.branch);
      if (!stemChars || !branchChars) continue;
      const first = a.stem === stemChars[0] ? a : b;
      const second = first === a ? b : a;
      record(fullPillarDraft("天克地冲", first.ganZhi + second.ganZhi, first, second));
    }
  }
}

function involves(draft: Draft, prefix: string): boolean {
  for (const positions of draft.groups.values()) {
    if (positions.some((pos) => pos.startsWith(prefix))) return true;
  }
  return false;
}

function buildLabel(draft: Draft): string {
  const groups = [...draft.groups.entries()].map(([char, positions]) => ({
    char,
    positions: [...positions].sort((a, b) => rankPos(a) - rankPos(b) || a.localeCompare(b, "zh")),
  }));
  groups.sort((a, b) => {
    const byRank = rankPos(a.positions[0] ?? "") - rankPos(b.positions[0] ?? "");
    if (byRank !== 0) return byRank;
    return a.char.localeCompare(b.char, "zh");
  });
  const body = groups
    .map((group) => group.positions.map((pos) => `${pos}${group.char}`).join("/"))
    .join("·");
  return `${draft.chars}${LABEL_SUFFIX[draft.kind] ?? draft.kind}（${body}）`;
}

function toInteraction(draft: Draft): Interaction {
  const positions = [...new Set([...draft.groups.values()].flat())].sort(
    (a, b) => rankPos(a) - rankPos(b) || a.localeCompare(b, "zh"),
  );
  return {
    kind: draft.kind,
    chars: draft.chars,
    label: buildLabel(draft),
    positions,
  };
}

type InteractionOptions = { exact?: boolean };

function collect(slots: Slot[], scope: Scope, { exact = false }: InteractionOptions = {}): Interaction[] {
  const drafts = new Map<string, Draft>();
  const occurrences: Draft[] = [];
  const record: RecordDraft = draft => {
    if (exact) occurrences.push(draft);
    else mergeDraft(drafts, draft);
  };
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      for (const relation of stemRelations(a.stem, b.stem)) {
        record(
          draftFromPairs(relation.kind, relation.chars, [
            [a.stem, a.stemPos],
            [b.stem, b.stemPos],
          ]),
        );
      }
      for (const relation of branchRelations(a.branch, b.branch)) {
        record(
          draftFromPairs(relation.kind, relation.chars, [
            [a.branch, a.branchPos],
            [b.branch, b.branchPos],
          ]),
        );
      }
    }
  }
  addTriples(slots, SAN_HE, "三合", record);
  addTriples(slots, SAN_HUI, "三会", record);
  addSelfPunishment(slots, record);
  addFuYin(slots, scope, record);
  addTianKeDiChong(slots, record);
  addSameStemBranchClash(slots, record);

  let list = exact ? occurrences : [...drafts.values()];
  if (scope === "luck") list = list.filter((draft) => involves(draft, "大运"));
  if (scope === "year") list = list.filter((draft) => involves(draft, "流年"));

  return list
    .map(toInteraction)
    .sort((a, b) => {
      const byKind = KIND_ORDER.indexOf(a.kind as (typeof KIND_ORDER)[number])
        - KIND_ORDER.indexOf(b.kind as (typeof KIND_ORDER)[number]);
      if (byKind !== 0) return byKind;
      return a.chars.localeCompare(b.chars, "zh");
    });
}

export function natalInteractions(chart: BaziChart, options?: InteractionOptions): Interaction[] {
  return collect(natalSlots(chart), "natal", options);
}

export function luckInteractions(chart: BaziChart, luckGanZhi: string, options?: InteractionOptions): Interaction[] {
  const luck = extraSlot("大运", luckGanZhi);
  if (!luck) return [];
  return collect([...natalSlots(chart), luck], "luck", options);
}

export function yearInteractions(
  chart: BaziChart,
  yearGanZhi: string,
  luckGanZhi: string | null,
  options?: InteractionOptions,
): Interaction[] {
  const year = extraSlot("流年", yearGanZhi);
  if (!year) return [];
  const luck = extraSlot("大运", luckGanZhi);
  const slots = luck ? [...natalSlots(chart), luck, year] : [...natalSlots(chart), year];
  return collect(slots, "year", options);
}
