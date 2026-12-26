import assert from "node:assert/strict";
import test from "node:test";

import { twelveStage } from "../src/index.js";

test("twelveStage follows yang forward and yin backward from changsheng", () => {
  assert.equal(twelveStage("丙", "午"), "帝旺");
  assert.equal(twelveStage("丙", "巳"), "临官");
  assert.equal(twelveStage("甲", "亥"), "长生");
  assert.equal(twelveStage("乙", "午"), "长生");
  assert.equal(twelveStage("癸", "卯"), "长生");
  assert.equal(twelveStage("庚", "申"), "临官");
  assert.equal(twelveStage("戊", "寅"), "长生");
  assert.equal(twelveStage("辛", "子"), "长生");
  assert.equal(twelveStage("?", "午"), null);
});
