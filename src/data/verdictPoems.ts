import type { RealmId, SchoolId } from "../types";

const SCHOOL_OPENING: Record<SchoolId, string[]> = {
  sword: ["青锋一动云千叠，", "太白长吟穿雾霭，"],
  array: ["八卦沉盘星落纸，", "两仪静转定沧溟，"],
  thunder: ["紫霄未语云先裂，", "九天雷动照寒潭，"],
  fire: ["朱砂一点焚浊雾，", "红莲开处尽清烟，"],
};

const REALM_MIDDLE: Record<RealmId, string> = {
  qi: "初叩玄门风尚浅，",
  foundation: "道基初筑雨斜斜，",
  core: "金丹夜雨淬寒魄，",
  nascent: "心魔照影破虚妄，",
  ascension: "太古浊龙沉墨海，",
};

const OUTCOME_CLOSING: Record<"victory" | "defeat", string[]> = {
  victory: [
    "万剑朝宗入云深，",
    "金乌破晓天地明。",
  ],
  defeat: [
    "一息未绝且归山，",
    "再磨秋水待重来。",
  ],
};

export function generateVerdictPoem(
  outcome: "victory" | "defeat",
  realm: RealmId,
  school: SchoolId,
  seed: number
): string[] {
  const openings = SCHOOL_OPENING[school];
  const open = openings[Math.abs(seed) % openings.length];
  const mid = REALM_MIDDLE[realm];
  const close = OUTCOME_CLOSING[outcome];
  return [open, mid, close[0], close[1]];
}
