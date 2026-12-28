import type { PaceMode, RealmDefinition, RealmId } from "../types";

export const ARENA_RADIUS = 140.0;
export const STANDARD_DURATION = 900; // 15:00
export const CONDENSED_DURATION = 450; // 07:30

export const REALMS: RealmDefinition[] = [
  {
    id: "qi",
    name: "炼气期",
    subNames: ["炼气初阶", "炼气中阶", "炼气高阶", "炼气圆满"],
    standardStart: 0,
    standardEnd: 180,
    skyTop: "#CFC7B6",
    skyHorizon: "#EAE4D7",
    groundTint: "#E5DEC9",
    groundAccent: "#A6A092",
    cloudColorA: "#DFD8C8",
    cloudColorB: "#BEB8AA",
    fogColor: "#DED7C6",
    fogDensity: 0.0068,
    weather: "breeze",
    ambientIntensity: 1.05,
    dirIntensity: 1.15,
  },
  {
    id: "foundation",
    name: "筑基期",
    subNames: ["筑基初阶", "筑基中阶", "筑基高阶", "筑基圆满"],
    standardStart: 180,
    standardEnd: 420,
    skyTop: "#9AA8AE",
    skyHorizon: "#C7D0D4",
    groundTint: "#C3CBCB",
    groundAccent: "#778588",
    cloudColorA: "#BCC6CA",
    cloudColorB: "#89989E",
    fogColor: "#B7C2C6",
    fogDensity: 0.0082,
    weather: "rain",
    ambientIntensity: 0.92,
    dirIntensity: 1.0,
  },
  {
    id: "core",
    name: "金丹期",
    subNames: ["金丹初阶", "金丹中阶", "金丹高阶", "金丹圆满"],
    standardStart: 420,
    standardEnd: 690,
    skyTop: "#141A20",
    skyHorizon: "#2A343B",
    groundTint: "#3E4A53",
    groundAccent: "#677983",
    cloudColorA: "#2D3942",
    cloudColorB: "#171E24",
    fogColor: "#232C33",
    fogDensity: 0.0094,
    weather: "night_rain",
    ambientIntensity: 0.72,
    dirIntensity: 0.85,
  },
  {
    id: "nascent",
    name: "元婴期",
    subNames: ["元婴初阶", "元婴中阶", "元婴高阶", "化神临劫"],
    standardStart: 690,
    standardEnd: 900,
    skyTop: "#111420",
    skyHorizon: "#2A2B3D",
    groundTint: "#40485A",
    groundAccent: "#927E58",
    cloudColorA: "#2B2F42",
    cloudColorB: "#131622",
    fogColor: "#1D212F",
    fogDensity: 0.0080,
    weather: "astral",
    ambientIntensity: 0.76,
    dirIntensity: 1.05,
  },
  {
    id: "ascension",
    name: "化神飞升",
    subNames: ["万剑朝宗"],
    standardStart: 900,
    standardEnd: 960,
    skyTop: "#544A39",
    skyHorizon: "#D8C5A0",
    groundTint: "#DFD1B2",
    groundAccent: "#C59B27",
    cloudColorA: "#E0D1B0",
    cloudColorB: "#A38D63",
    fogColor: "#CFBC94",
    fogDensity: 0.0052,
    weather: "golden",
    ambientIntensity: 1.2,
    dirIntensity: 1.45,
  },
];

export function getDurationScale(paceMode: PaceMode): number {
  return paceMode === "condensed" ? 0.5 : 1.0;
}

export function getTargetDuration(paceMode: PaceMode): number {
  return paceMode === "condensed" ? CONDENSED_DURATION : STANDARD_DURATION;
}

export function getRealmById(id: RealmId): RealmDefinition {
  return REALMS.find((r) => r.id === id) ?? REALMS[0];
}

export function getRealmAtTime(elapsed: number, paceMode: PaceMode, ascended = false): {
  realm: RealmDefinition;
  nextRealm: RealmDefinition;
  blend: number;
  subRealmName: string;
} {
  if (ascended) {
    const asc = REALMS[4];
    return { realm: asc, nextRealm: asc, blend: 0, subRealmName: asc.subNames[0] };
  }
  const normalized = elapsed / getDurationScale(paceMode);
  let idx = 0;
  for (let i = 0; i < 4; i++) {
    if (normalized >= REALMS[i].standardStart) idx = i;
  }
  const realm = REALMS[idx];
  const nextRealm = REALMS[Math.min(3, idx + 1)];
  const span = Math.max(1, realm.standardEnd - realm.standardStart);
  const localT = Math.max(0, Math.min(0.999, (normalized - realm.standardStart) / span));
  const blendStart = 0.72;
  const blend = localT > blendStart ? (localT - blendStart) / (1 - blendStart) : 0;
  const subIdx = Math.min(
    realm.subNames.length - 1,
    Math.floor(localT * realm.subNames.length)
  );
  return { realm, nextRealm, blend, subRealmName: realm.subNames[subIdx] };
}

export function xpNeededForLevel(level: number): number {
  return Math.round(18 + level * 14 + Math.pow(level, 1.48) * 5.2);
}
