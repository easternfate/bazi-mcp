import type { BaziResult } from "./compute.js";

// --- Stem → Element mapping (天干五行) ---
export const STEM_ELEMENT: Record<string, keyof BaziResult["elements"]> = {
  "甲": "wood", "乙": "wood",
  "丙": "fire", "丁": "fire",
  "戊": "earth", "己": "earth",
  "庚": "metal", "辛": "metal",
  "壬": "water", "癸": "water",
};
