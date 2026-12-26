/**
 * 十二长生 of a stem sitting on a branch.
 *
 * 阳干顺行：甲长生亥，丙戊长生寅，庚长生巳，壬长生申。
 * 阴干逆行：乙长生午，丁己长生酉，辛长生子，癸长生卯。
 * Stages: 长生 沐浴 冠带 临官 帝旺 衰 病 死 墓 绝 胎 养.
 * 临官 is 禄. 阳干帝旺 is 羊刃. This helper returns the stage name
 * (临官, 帝旺), not the alias.
 *
 * Pure: no I/O. Callers must not log stems or birth data.
 */

const STAGES = [
  "长生",
  "沐浴",
  "冠带",
  "临官",
  "帝旺",
  "衰",
  "病",
  "死",
  "墓",
  "绝",
  "胎",
  "养",
] as const;

const BRANCH_INDEX: Record<string, number> = {
  子: 0,
  丑: 1,
  寅: 2,
  卯: 3,
  辰: 4,
  巳: 5,
  午: 6,
  未: 7,
  申: 8,
  酉: 9,
  戌: 10,
  亥: 11,
};

/** Changsheng branch, and whether the stem walks the branches forward. */
const CHANGSHENG: Record<string, { branch: string; forward: boolean }> = {
  甲: { branch: "亥", forward: true },
  乙: { branch: "午", forward: false },
  丙: { branch: "寅", forward: true },
  丁: { branch: "酉", forward: false },
  戊: { branch: "寅", forward: true },
  己: { branch: "酉", forward: false },
  庚: { branch: "巳", forward: true },
  辛: { branch: "子", forward: false },
  壬: { branch: "申", forward: true },
  癸: { branch: "卯", forward: false },
};

/** Stage of `stem` on `branch`, or null when either character is unknown. */
export function twelveStage(stem: string, branch: string): string | null {
  const start = CHANGSHENG[stem];
  const branchIndex = BRANCH_INDEX[branch];
  const startIndex = start ? BRANCH_INDEX[start.branch] : undefined;
  if (!start || branchIndex === undefined || startIndex === undefined) return null;
  const offset = start.forward
    ? (branchIndex - startIndex + 12) % 12
    : (startIndex - branchIndex + 12) % 12;
  return STAGES[offset] ?? null;
}
