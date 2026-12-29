import { ARTS_DATA, FUSION_RECIPES, PASSIVE_ART_IDS, SUB_ART_IDS } from "../data/artsData";
import type {
  ActiveProjectile,
  ArtId,
  BloomLotusVfx,
  DamageSourceId,
  FusionId,
  HazardCircle,
  LightningBoltVfx,
  LotusField,
  MeteorVfx,
  SaveData,
  SchoolId,
  SkySwordVfx,
  SlashArcVfx,
  StarLinkVfx,
  UpgradeChoice,
} from "../types";
import type { HordeManager, KillCallbackPayload } from "./HordeManager";
import type { PlayerController } from "./PlayerController";

export const MAX_SKY_SWORDS = 96;
export const MAX_METEORS = 32;
export const MAX_BLOOM_LOTUS = 64;
export const MAX_STAR_LINKS = 24;

export interface OrbitingSword {
  angle: number;
  heightOffset: number;
  radius: number;
  phase: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  attackCooldown: number;
  trail: Array<{ x: number; y: number; z: number }>;
}

export interface CombatCallbacks {
  onKill: (payload: KillCallbackPayload) => void;
  onBossDamage: (amount: number, school: SchoolId, source?: DamageSourceId) => void;
  onShockwave: (x: number, z: number, amp: number) => void;
  onPaintSplatter: (x: number, z: number, radius: number, color: string) => void;
  onThunderVfx: (flashStrength: number) => void;
  onCinemaClimax?: (strength: number, duration: number) => void;
  onMainHitAt?: (x: number, z: number) => void;
  getBossTarget: () => { active: boolean; x: number; z: number; radius: number };
}

interface RippleTask {
  x: number;
  z: number;
  radius: number;
  dmg: number;
  school: SchoolId;
  burn: boolean;
  cap: number;
  source: DamageSourceId;
  slowFactor?: number;
  slowDuration?: number;
  addThunder?: boolean;
  hitBoss?: boolean;
  isStarry?: boolean;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  if (clean.length !== 6) return [0.35, 0.72, 0.70];
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class DivineArtsSystem {
  mainArtId: ArtId = "taibai_sword";
  mainLevel = 1;
  subArts = new Map<ArtId, number>();
  passives = new Map<ArtId, number>();
  fusions = new Set<FusionId>();

  readonly swords: OrbitingSword[] = [];
  readonly projectiles: ActiveProjectile[] = [];
  readonly hazards: HazardCircle[] = [];
  readonly lotusFields: LotusField[] = [];
  readonly lightningBolts: LightningBoltVfx[] = [];
  readonly slashArcs: SlashArcVfx[] = [];
  readonly pillarPositions: Array<{ x: number; z: number; life: number; maxLife: number }> = [];
  readonly skySwords: SkySwordVfx[] = Array.from({ length: MAX_SKY_SWORDS }, () => ({
    active: false,
    x: 0,
    z: 0,
    startY: 20,
    tiltX: 0,
    tiltZ: 0,
    yaw: 0,
    scale: 1,
    age: 0,
    dropDuration: 0.15,
    holdDuration: 0.55,
    fadeDuration: 0.28,
    damage: 0,
    radius: 2.3,
    colorR: 0.38,
    colorG: 0.84,
    colorB: 0.80,
    impactDone: false,
    isColossal: false,
  }));
  readonly meteors: MeteorVfx[] = Array.from({ length: MAX_METEORS }, () => ({
    active: false,
    startX: 0,
    startY: 22,
    startZ: 0,
    targetX: 0,
    targetZ: 0,
    age: 0,
    flightDuration: 0.22,
    aftermathDuration: 0.48,
    radius: 3.6,
    damage: 0,
    detonateTalismans: false,
    impactDone: false,
    seed: 0,
  }));
  readonly bloomLotuses: BloomLotusVfx[] = Array.from({ length: MAX_BLOOM_LOTUS }, () => ({
    active: false,
    style: 0,
    x: 0,
    y: 0.14,
    z: 0,
    radius: 3.0,
    age: 0,
    duration: 0.6,
    r: 0.8,
    g: 0.3,
    b: 0.2,
    seed: 0,
    rotSpeed: 1,
  }));
  readonly starLinks: StarLinkVfx[] = Array.from({ length: MAX_STAR_LINKS }, () => ({
    active: false,
    x1: 0,
    z1: 0,
    x2: 0,
    z2: 0,
    life: 0,
    maxLife: 0.38,
  }));
  private skySwordCursor = 0;
  private meteorCursor = 0;
  private bloomLotusCursor = 0;
  private starLinkCursor = 0;

  private discPulseTimer = 0;
  private sealShotTimer = 0;
  private furnaceTimer = 0;

  private shadowTimer = 0;
  private swordRainTimer = 0;
  private willowTimer = 0;
  private baguaTimer = 0;
  private orbitTickTimer = 0;
  private qimenTimer = 0;
  private palmThunderTimer = 0;
  private needleTimer = 0;
  private pondTimer = 0;
  private talismanTimer = 0;
  private samadhiTimer = 0;
  private meteorTimer = 0;
  private starryTickTimer = 0;
  private tenThousandTimer = 0;
  private prisonDropTimer = 0;

  private readonly pendingRipples: RippleTask[] = [];
  private readonly projPool: ActiveProjectile[] = [];
  private readonly snapBufMain: number[] = [];
  private readonly snapBufRipple: number[] = [];
  private rippleActive = false;

  // Run-scoped & meta multipliers updated by GameEngine
  codexMasteryCount = 0;
  runDamageBonus = 0;
  auraDmgMult = 1.0;
  cleaveRangeMult = 1.0;
  thunderRelicCdCut = 0;
  cultivationDmgBonus = 0;
  cultivationCdCut = 0;
  cultivationXpBonus = 0;
  rpgPowerMult = 1.0;
  rpgSchoolBonus = { sword: 0, array: 0, thunder: 0, fire: 0 };
  rpgExtraOrbitSwords = 0;
  rpgDoubleCleave = false;
  private swordBossHitCooldown = 0;
  private bossThunderMarks = 0;

  private acquireProjectile(
    kind: ActiveProjectile["kind"],
    x: number,
    z: number,
    vx: number,
    vz: number,
    radius: number,
    life: number,
    damage: number,
    angle: number,
    color: string,
    pierce: number,
    returning?: boolean,
    source?: DamageSourceId
  ): void {
    const p = this.projPool.pop();
    if (p) {
      p.active = true;
      p.kind = kind;
      p.x = x;
      p.z = z;
      p.vx = vx;
      p.vz = vz;
      p.radius = radius;
      p.life = life;
      p.maxLife = life;
      p.damage = damage;
      p.angle = angle;
      p.color = color;
      p.pierce = pierce;
      p.returning = returning;
      p.source = source;
      p.hitIds.clear();
      this.projectiles.push(p);
    } else {
      this.projectiles.push({
        active: true,
        kind,
        x,
        z,
        vx,
        vz,
        radius,
        life,
        maxLife: life,
        damage,
        angle,
        color,
        pierce,
        returning,
        source,
        hitIds: new Set<number>(),
      });
    }
  }

  private releaseProjectileAt(idx: number): void {
    const [p] = this.projectiles.splice(idx, 1);
    if (p && this.projPool.length < 220) {
      p.active = false;
      p.hitIds.clear();
      this.projPool.push(p);
    }
  }

  spawnSkySword(
    x: number,
    z: number,
    startY: number,
    tiltX: number,
    tiltZ: number,
    yaw: number,
    scale: number,
    delay: number,
    dropDuration: number,
    holdDuration: number,
    fadeDuration: number,
    damage: number,
    radius: number,
    colorHex: string,
    isColossal = false,
    source?: DamageSourceId
  ): void {
    const s = this.skySwords[this.skySwordCursor];
    this.skySwordCursor = (this.skySwordCursor + 1) % MAX_SKY_SWORDS;
    const [r, g, b] = hexToRgbTuple(colorHex);
    s.active = true;
    s.x = x;
    s.z = z;
    s.startY = startY;
    s.tiltX = tiltX;
    s.tiltZ = tiltZ;
    s.yaw = yaw;
    s.scale = scale;
    s.age = -Math.max(0, delay);
    s.dropDuration = dropDuration;
    s.holdDuration = holdDuration;
    s.fadeDuration = fadeDuration;
    s.damage = damage;
    s.radius = radius;
    s.colorR = r;
    s.colorG = g;
    s.colorB = b;
    s.impactDone = false;
    s.isColossal = isColossal;
    s.source = source ?? (isColossal ? "ten_thousand_swords" : "sword_rain");
  }

  spawnMeteor(
    startX: number,
    startY: number,
    startZ: number,
    targetX: number,
    targetZ: number,
    radius: number,
    damage: number,
    detonateTalismans: boolean,
    source: DamageSourceId = "meteor_ember"
  ): void {
    const mt = this.meteors[this.meteorCursor];
    this.meteorCursor = (this.meteorCursor + 1) % MAX_METEORS;
    mt.active = true;
    mt.startX = startX;
    mt.startY = startY;
    mt.startZ = startZ;
    mt.targetX = targetX;
    mt.targetZ = targetZ;
    mt.age = 0;
    mt.flightDuration = 0.22;
    mt.aftermathDuration = 0.48;
    mt.radius = radius;
    mt.damage = damage;
    mt.detonateTalismans = detonateTalismans;
    mt.impactDone = false;
    mt.seed = Math.random() * 100;
    mt.source = source;
  }

  spawnBloomLotus(
    style: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    duration: number,
    colorHex: string,
    rotSpeed = 1.0
  ): void {
    const bl = this.bloomLotuses[this.bloomLotusCursor];
    this.bloomLotusCursor = (this.bloomLotusCursor + 1) % MAX_BLOOM_LOTUS;
    const [r, g, b] = hexToRgbTuple(colorHex);
    bl.active = true;
    bl.style = style;
    bl.x = x;
    bl.y = y;
    bl.z = z;
    bl.radius = radius;
    bl.age = 0;
    bl.duration = duration;
    bl.r = r;
    bl.g = g;
    bl.b = b;
    bl.seed = Math.random() * 6.28318;
    bl.rotSpeed = rotSpeed;
  }

  spawnStarLink(x1: number, z1: number, x2: number, z2: number, duration = 0.42): void {
    const sl = this.starLinks[this.starLinkCursor];
    this.starLinkCursor = (this.starLinkCursor + 1) % MAX_STAR_LINKS;
    sl.active = true;
    sl.x1 = x1;
    sl.z1 = z1;
    sl.x2 = x2;
    sl.z2 = z2;
    sl.life = duration;
    sl.maxLife = duration;
  }

  reset(initialMainArt: ArtId = "taibai_sword"): void {
    this.mainArtId = initialMainArt;
    this.mainLevel = 1;
    this.subArts.clear();
    this.passives.clear();
    this.fusions.clear();

    this.swords.length = 0;
    while (this.projectiles.length > 0) this.releaseProjectileAt(this.projectiles.length - 1);
    this.hazards.length = 0;
    this.lotusFields.length = 0;
    this.lightningBolts.length = 0;
    this.slashArcs.length = 0;
    this.pillarPositions.length = 0;
    this.pendingRipples.length = 0;
    for (let i = 0; i < MAX_SKY_SWORDS; i++) this.skySwords[i].active = false;
    for (let i = 0; i < MAX_METEORS; i++) this.meteors[i].active = false;
    for (let i = 0; i < MAX_BLOOM_LOTUS; i++) this.bloomLotuses[i].active = false;
    for (let i = 0; i < MAX_STAR_LINKS; i++) this.starLinks[i].active = false;
    this.runDamageBonus = 0;
    this.auraDmgMult = 1.0;
    this.swordBossHitCooldown = 0;
    this.bossThunderMarks = 0;

    this.discPulseTimer = 0.5;
    this.sealShotTimer = 0.35;
    this.furnaceTimer = 0.45;

    this.shadowTimer = 0.8;
    this.swordRainTimer = 1.4;
    this.willowTimer = 1.1;
    this.baguaTimer = 1.2;
    this.orbitTickTimer = 0.2;
    this.qimenTimer = 2.0;
    this.palmThunderTimer = 1.1;
    this.needleTimer = 1.6;
    this.pondTimer = 1.5;
    this.talismanTimer = 1.0;
    this.samadhiTimer = 1.4;
    this.meteorTimer = 1.8;
    this.starryTickTimer = 0.35;
    this.tenThousandTimer = 2.6;
    this.prisonDropTimer = 0.25;

    this.syncOrbiterCount();
  }

  getArtLevel(id: ArtId): number {
    if (id === this.mainArtId) return this.mainLevel;
    return this.subArts.get(id) ?? this.passives.get(id) ?? 0;
  }

  getMainIntentBonus(): number {
    return this.mainArtId === "taibai_sword" && this.mainLevel >= 4 ? 0.14 : 0;
  }

  getXpMultiplier(): number {
    const lv = this.passives.get("breath_harmony") ?? 0;
    const masteryBonus = this.codexMasteryCount * 0.03;
    return (lv > 0 ? 1 + 0.15 + (lv - 1) * 0.1 : 1.0) + masteryBonus + this.cultivationXpBonus;
  }

  getPrimarySchool(): SchoolId {
    if (this.fusions.size > 0) {
      const first = Array.from(this.fusions)[0];
      const rec = FUSION_RECIPES.find((r) => r.id === first);
      if (rec) return rec.school;
    }
    const scoreMap: Record<SchoolId, number> = { sword: 0, array: 0, thunder: 0, fire: 0 };
    scoreMap[ARTS_DATA[this.mainArtId].school] += this.mainLevel * 1.25;
    for (const [id, lv] of this.subArts) scoreMap[ARTS_DATA[id].school] += lv;
    for (const [id, lv] of this.passives) scoreMap[ARTS_DATA[id].school] += lv * 0.7;
    let best: SchoolId = ARTS_DATA[this.mainArtId].school;
    let bestScore = -1;
    for (const sc of ["sword", "array", "thunder", "fire"] as SchoolId[]) {
      if (scoreMap[sc] > bestScore) {
        bestScore = scoreMap[sc];
        best = sc;
      }
    }
    return best;
  }

  getCooldownMult(playerRoot: string, rootLevel: number): number {
    const thunderLv = this.passives.get("thunder_scripture") ?? 0;
    const passiveCut = thunderLv > 0 ? 0.08 + (thunderLv - 1) * 0.06 : 0;
    const rootCut = playerRoot === "purple_body" ? rootLevel * 0.04 : 0;
    return Math.max(0.42, 1 - passiveCut - rootCut - this.thunderRelicCdCut - this.cultivationCdCut);
  }

  getGlobalDamageMult(playerRoot: string, rootLevel: number): number {
    return (
      (1 +
        (playerRoot === "purple_body" ? rootLevel * 0.06 : 0) +
        this.codexMasteryCount * 0.025 +
        this.runDamageBonus +
        this.cultivationDmgBonus) *
      this.auraDmgMult *
      this.rpgPowerMult
    );
  }

  getSchoolDamageMult(school: SchoolId): number {
    return 1 + (this.rpgSchoolBonus[school] ?? 0);
  }

  applyRpgLoadout(save: SaveData): void {
    this.mainArtId = save.selectedMainArt;
    this.mainLevel = Math.max(1, save.learnedArts[save.selectedMainArt] ?? 1);
    this.subArts.clear();
    for (const sid of (save.equippedSubArts ?? []).slice(0, 4)) {
      const lv = save.learnedArts[sid] ?? 0;
      if (lv > 0 && ARTS_DATA[sid]?.slot === "sub") {
        this.subArts.set(sid, lv);
      }
    }
    this.passives.clear();
    for (const pid of (save.equippedPassives ?? []).slice(0, 3)) {
      const lv = save.learnedArts[pid] ?? 0;
      if (lv > 0 && ARTS_DATA[pid]?.slot === "passive") {
        this.passives.set(pid, lv);
      }
    }
    // Automatically activate any Fusion whose equipped arts reached Lv.5!
    this.fusions.clear();
    for (const r of FUSION_RECIPES) {
      if (this.hasReqMet(r.requiredMainOrSub) && this.hasReqMet(r.requiredPartner)) {
        this.fusions.add(r.id);
      }
    }
    this.swords.length = 0;
    this.syncOrbiterCount();
  }

  private syncOrbiterCount(): void {
    const baseTarget =
      this.mainArtId === "taibai_sword"
        ? Math.min(6, 1 + this.mainLevel)
        : this.mainArtId === "purple_seal"
          ? Math.min(3, 1 + Math.floor(this.mainLevel / 2))
          : 1;
    const target = Math.min(8, baseTarget + (this.mainArtId === "taibai_sword" ? this.rpgExtraOrbitSwords : 0));
    while (this.swords.length < target) {
      const idx = this.swords.length;
      this.swords.push({
        angle: (idx / Math.max(1, target)) * Math.PI * 2,
        heightOffset: 1.15 + (idx % 3) * 0.42,
        radius: this.mainArtId === "taibai_sword" ? 2.75 + (idx % 2) * 0.65 : this.mainArtId === "qiankun_disc" ? 3.25 : 2.95,
        phase: idx * 1.3,
        x: 0,
        y: 1.2,
        z: 0,
        vx: 0,
        vz: 0,
        attackCooldown: idx * 0.12,
        trail: [],
      });
    }
  }

  private hasReqMet(req: ArtId | ArtId[]): boolean {
    if (Array.isArray(req)) {
      return req.some((id) => this.getArtLevel(id) >= ARTS_DATA[id].maxLevel);
    }
    return this.getArtLevel(req) >= ARTS_DATA[req].maxLevel;
  }

  private mentionsReq(req: ArtId | ArtId[], id: ArtId): boolean {
    return Array.isArray(req) ? req.includes(id) : req === id;
  }

  getAvailableFusions(): FusionId[] {
    const out: FusionId[] = [];
    for (const r of FUSION_RECIPES) {
      if (this.fusions.has(r.id)) continue;
      if (this.hasReqMet(r.requiredMainOrSub) && this.hasReqMet(r.requiredPartner)) {
        out.push(r.id);
      }
    }
    return out;
  }

  buildUpgradeChoices(guaranteedFusionBias = false, excludeArtIds?: Set<string>): UpgradeChoice[] {
    const pool: UpgradeChoice[] = [];

    // 1. Eligible fusions ALWAYS get top priority!
    for (const fid of this.getAvailableFusions()) {
      const r = FUSION_RECIPES.find((item) => item.id === fid)!;
      pool.push({
        kind: "fusion",
        id: r.id,
        school: r.school,
        slotLabel: "合道演化",
        title: `《${r.name}》`,
        levelAfter: 1,
        isNew: true,
        description: r.description,
      });
    }

    // 2. Current main weapon upgrades ONLY (never offer a second main weapon)
    if (this.mainLevel < ARTS_DATA[this.mainArtId].maxLevel) {
      const def = ARTS_DATA[this.mainArtId];
      const hintInfo = this.getFusionHintInfo(def.id);
      pool.push({
        kind: "art",
        id: def.id,
        school: def.school,
        slotLabel: "本命主修",
        title: def.name,
        levelAfter: this.mainLevel + 1,
        isNew: false,
        description: def.levelNotes[this.mainLevel],
        fusionHint: hintInfo?.text,
        fusionPartnerReady: hintInfo?.partnerOwned,
      });
    }

    // 3. Existing sub arts (strictly <= 3 slots)
    for (const [id, lv] of this.subArts) {
      const def = ARTS_DATA[id];
      if (lv >= def.maxLevel) continue;
      const hintInfo = this.getFusionHintInfo(id);
      pool.push({
        kind: "art",
        id,
        school: def.school,
        slotLabel: "辅修神通",
        title: def.name,
        levelAfter: lv + 1,
        isNew: false,
        description: def.levelNotes[lv],
        fusionHint: hintInfo?.text,
        fusionPartnerReady: hintInfo?.partnerOwned,
      });
    }

    // 4. New sub arts if slot count < 3
    if (this.subArts.size < 3) {
      for (const id of SUB_ART_IDS) {
        if (this.subArts.has(id)) continue;
        const def = ARTS_DATA[id];
        const hintInfo = this.getFusionHintInfo(id);
        pool.push({
          kind: "art",
          id,
          school: def.school,
          slotLabel: "新悟神通",
          title: def.name,
          levelAfter: 1,
          isNew: true,
          description: def.levelNotes[0],
          fusionHint: hintInfo?.text,
          fusionPartnerReady: hintInfo?.partnerOwned,
        });
      }
    }

    // 5. Existing passives (strictly <= 3 slots)
    for (const [id, lv] of this.passives) {
      const def = ARTS_DATA[id];
      if (lv >= def.maxLevel) continue;
      const hintInfo = this.getFusionHintInfo(id);
      pool.push({
        kind: "art",
        id,
        school: def.school,
        slotLabel: "心法秘术",
        title: def.name,
        levelAfter: lv + 1,
        isNew: false,
        description: def.levelNotes[lv],
        fusionHint: hintInfo?.text,
        fusionPartnerReady: hintInfo?.partnerOwned,
      });
    }

    // 6. New passives if slot count < 3
    if (this.passives.size < 3) {
      for (const id of PASSIVE_ART_IDS) {
        if (this.passives.has(id)) continue;
        const def = ARTS_DATA[id];
        const hintInfo = this.getFusionHintInfo(id);
        pool.push({
          kind: "art",
          id,
          school: def.school,
          slotLabel: "新修心法",
          title: def.name,
          levelAfter: 1,
          isNew: true,
          description: def.levelNotes[0],
          fusionHint: hintInfo?.text,
          fusionPartnerReady: hintInfo?.partnerOwned,
        });
      }
    }

    const fusions = pool.filter((c) => c.kind === "fusion");
    const normals = pool.filter((c) => c.kind === "art");
    for (let i = normals.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [normals[i], normals[j]] = [normals[j], normals[i]];
    }

    if (excludeArtIds && excludeArtIds.size > 0) {
      const fresh = normals.filter((c) => !excludeArtIds.has(c.id));
      const old = normals.filter((c) => excludeArtIds.has(c.id));
      normals.length = 0;
      normals.push(...fresh, ...old);
    }

    if (guaranteedFusionBias) {
      normals.sort((a, b) => (b.fusionHint ? 1 : 0) - (a.fusionHint ? 1 : 0));
    }

    const combined = [...fusions, ...normals];
    if (combined.length === 0) {
      return [
        {
          kind: "art",
          id: this.mainArtId,
          school: ARTS_DATA[this.mainArtId].school,
          slotLabel: "淬炼道心",
          title: "圆满调息",
          levelAfter: this.mainLevel,
          isNew: false,
          description: "神通尽数圆满，恢复三成道心并积蓄剑意。",
        },
      ];
    }
    return combined.slice(0, 3);
  }

  private querySnapshot(horde: HordeManager, x: number, z: number, radius: number, useRippleBuf = false): number[] {
    const buf = useRippleBuf ? this.snapBufRipple : this.snapBufMain;
    buf.length = 0;
    horde.grid.queryRadius(x, z, radius, buf);
    return buf;
  }

  private flushPendingRipples(horde: HordeManager, cb: CombatCallbacks): void {
    if (this.rippleActive) return;
    this.rippleActive = true;
    try {
      let processed = 0;
      const MAX_RIPPLES = 56;
      while (this.pendingRipples.length > 0 && processed < MAX_RIPPLES) {
        const rip = this.pendingRipples.shift()!;
        processed += 1;
        const near = this.querySnapshot(horde, rip.x, rip.z, rip.radius, true);
        for (let i = 0; i < Math.min(near.length, rip.cap); i++) {
          const idx = near[i];
          const m = horde.monsters[idx];
          if (!m || !m.active || m.dissolve > 0) continue;
          if (rip.burn) {
            m.burnTimer = 2.6;
            m.burnDps = Math.max(m.burnDps, 18);
            m.burnSource = rip.source;
          }
          if (rip.slowFactor && rip.slowDuration) {
            m.slowFactor = Math.max(m.slowFactor, rip.slowFactor);
            m.slowTimer = Math.max(m.slowTimer, rip.slowDuration);
          }
          horde.damageMonster(idx, rip.dmg, rip.school, 0, 0, cb.onKill, true, rip.source);
          if (rip.isStarry && i < 2) {
            this.spawnStarLink(rip.x, rip.z, m.x, m.z, 0.36);
          }
          if (rip.addThunder) {
            this.addThunderMark(idx, horde, cb);
          }
        }
        if (rip.hitBoss) {
          const boss = cb.getBossTarget();
          if (boss.active && Math.hypot(boss.x - rip.x, boss.z - rip.z) <= rip.radius + boss.radius) {
            cb.onBossDamage(rip.dmg * 0.65, rip.school, rip.source);
            if (rip.addThunder) {
              this.addBossThunderMark(cb, 1, 1, rip.source);
            }
          }
        }
      }
      this.pendingRipples.length = 0;
    } finally {
      this.rippleActive = false;
    }
  }

  private getFusionHintInfo(id: ArtId): { text: string; partnerOwned: boolean } | undefined {
    const candidates = FUSION_RECIPES.filter(
      (r) =>
        !this.fusions.has(r.id) &&
        (this.mentionsReq(r.requiredMainOrSub, id) || r.requiredPartner === id)
    );
    if (candidates.length === 0) return undefined;

    // Pick the most relevant recipe (prefer one whose partner is already owned or matches main weapon)
    const resolvePartner = (req: ArtId | ArtId[]): ArtId => {
      if (!Array.isArray(req)) return req;
      const owned = req.find((a) => this.getArtLevel(a) > 0);
      if (owned) return owned;
      return req.includes(this.mainArtId) ? this.mainArtId : req[0];
    };

    const scored = candidates.map((r) => {
      const isPartnerSlot = r.requiredPartner === id;
      const partnerId = isPartnerSlot ? resolvePartner(r.requiredMainOrSub) : r.requiredPartner;
      const pLv = this.getArtLevel(partnerId);
      const bonus = partnerId === this.mainArtId ? 2 : 0;
      return { r, partnerId, pLv, score: (pLv > 0 ? 10 + pLv : 0) + bonus };
    });
    scored.sort((a, b) => b.score - a.score);

    const best = scored[0];
    const partnerDef = ARTS_DATA[best.partnerId];
    if (best.pLv >= partnerDef.maxLevel) {
      return {
        text: `合道《${best.r.name}》· 搭档 ${partnerDef.name}(已圆满)`,
        partnerOwned: true,
      };
    }
    if (best.pLv > 0) {
      return {
        text: `合道《${best.r.name}》· 已备 ${partnerDef.name}(${best.pLv}/${partnerDef.maxLevel})`,
        partnerOwned: true,
      };
    }
    return {
      text: `合道《${best.r.name}》· 需配 ${partnerDef.name}(未悟)`,
      partnerOwned: false,
    };
  }

  upgradeRandomOwnedArtByTwo(): string | null {
    const owned: ArtId[] = [];
    if (this.mainLevel < ARTS_DATA[this.mainArtId].maxLevel) owned.push(this.mainArtId);
    for (const [id, lv] of this.subArts) {
      if (lv < ARTS_DATA[id].maxLevel) owned.push(id);
    }
    for (const [id, lv] of this.passives) {
      if (lv < ARTS_DATA[id].maxLevel) owned.push(id);
    }
    if (owned.length === 0) return null;
    const pick = owned[Math.floor(Math.random() * owned.length)];
    const def = ARTS_DATA[pick];
    if (def.slot === "main") {
      this.mainLevel = Math.min(def.maxLevel, this.mainLevel + 2);
      this.syncOrbiterCount();
    } else if (def.slot === "sub") {
      this.subArts.set(pick, Math.min(def.maxLevel, (this.subArts.get(pick) ?? 0) + 2));
    } else {
      this.passives.set(pick, Math.min(def.maxLevel, (this.passives.get(pick) ?? 0) + 2));
    }
    return def.name;
  }

  applyChoice(choice: UpgradeChoice, player: PlayerController): FusionId | null {
    if (choice.kind === "fusion") {
      const fid = choice.id as FusionId;
      this.fusions.add(fid);
      return fid;
    }

    const id = choice.id as ArtId;
    const def = ARTS_DATA[id];
    if (def.slot === "main") {
      if (id !== this.mainArtId) return null;
      if (this.mainLevel < def.maxLevel) {
        this.mainLevel += 1;
        this.syncOrbiterCount();
      } else {
        player.heal(player.maxHp * 0.3);
        player.grantFullIntent();
      }
      return null;
    }

    if (def.slot === "sub") {
      const cur = this.subArts.get(id) ?? 0;
      if (cur === 0 && this.subArts.size >= 3) return null;
      this.subArts.set(id, Math.min(def.maxLevel, cur + 1));
      return null;
    }

    const cur = this.passives.get(id) ?? 0;
    if (cur === 0 && this.passives.size >= 3) return null;
    const next = Math.min(def.maxLevel, cur + 1);
    this.passives.set(id, next);
    if (id === "green_gourd" && next > cur) {
      player.applyMaxHpBonus(player.maxHp + (next - cur) * 22);
    }
    return null;
  }

  onDashTrail(x: number, z: number, player: PlayerController, horde: HordeManager, cb: CombatCallbacks): void {
    const windLv = this.passives.get("wind_step") ?? 0;
    if (windLv >= 2) {
      this.slashArcs.push({
        x,
        z,
        angle: Math.atan2(player.facingZ, player.facingX),
        radius: 3.4 + windLv * 0.4,
        arcSpan: Math.PI * 1.15,
        color: "#528E88",
        life: 0.28,
        maxLife: 0.28,
        isFullCleave: false,
      });
      const near = this.querySnapshot(horde, x, z, 3.6);
      const dmg = (28 + windLv * 12) * this.getGlobalDamageMult(player.root, player.rootLevel);
      for (let i = 0; i < near.length; i++) {
        horde.damageMonster(near[i], dmg, "sword", 0, 0, cb.onKill, true, "wind_step");
      }
      const boss = cb.getBossTarget();
      if (boss.active && Math.hypot(boss.x - x, boss.z - z) <= 3.6 + boss.radius) {
        cb.onBossDamage(dmg * 1.1, "sword", "wind_step");
      }
    }
    if (this.fusions.has("thunder_prison")) {
      const thLv = this.passives.get("thunder_scripture") ?? 0;
      const thMult = thLv > 0 ? 1 + 0.14 + (thLv - 1) * 0.12 : 1;
      this.hazards.push({
        active: true,
        kind: "thunder_pond",
        x,
        z,
        radius: 3.8,
        timer: 0,
        duration: 3.0,
        triggered: true,
        damage: 34 * thMult * this.getGlobalDamageMult(player.root, player.rootLevel),
        color: "#6C56AE",
        source: "thunder_prison",
      });
    }
  }

  spawnBambooLeaves(x: number, z: number, angle: number, damage: number): void {
    for (let k = -1; k <= 1; k++) {
      const a = angle + k * 0.28;
      this.acquireProjectile("bamboo_leaf", x, z, Math.cos(a) * 20, Math.sin(a) * 20, 1.35, 1.05, damage, a, "#3B7A62", 18, false, "realm_zone");
    }
  }

  spawnSteleBarrage(x: number, z: number, damage: number): void {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      this.acquireProjectile("stele_blade", x, z, Math.cos(a) * 18, Math.sin(a) * 18, 1.4, 1.1, damage, a, "#B36A34", 24, false, "realm_zone");
    }
  }

  triggerFrostExplosion(x: number, z: number, horde: HordeManager, cb: CombatCallbacks): void {
    this.hazards.push({
      active: true,
      kind: "frost_nova",
      x,
      z,
      radius: 8.5,
      timer: 0,
      duration: 0.75,
      triggered: true,
      damage: 0,
      color: "#6BA3C7",
      source: "realm_zone",
    });
    cb.onShockwave(x, z, 0.025);
    horde.spawnBurst(x, 0.8, z, 18, 0.56, 0.78, 0.92, 7.2, 0.34, false);
    const near = this.querySnapshot(horde, x, z, 8.5);
    for (let i = 0; i < near.length; i++) {
      const idx = near[i];
      const m = horde.monsters[idx];
      if (!m || !m.active || m.dissolve > 0) continue;
      m.slowFactor = Math.max(m.slowFactor, 0.55);
      m.slowTimer = Math.max(m.slowTimer, 3.0);
      horde.damageMonster(idx, 240, "sword", (m.x - x) * 1.4, (m.z - z) * 1.4, cb.onKill, true, "realm_zone");
    }
    const boss = cb.getBossTarget();
    if (boss.active && Math.hypot(boss.x - x, boss.z - z) <= 8.5 + boss.radius) {
      cb.onBossDamage(280, "sword", "realm_zone");
    }
    this.flushPendingRipples(horde, cb);
  }

  triggerUnsheatheCleave(
    isFull: boolean,
    x: number,
    z: number,
    angle: number,
    player: PlayerController,
    horde: HordeManager,
    cb: CombatCallbacks
  ): void {
    const heartLv = this.passives.get("sword_heart") ?? 0;
    const heartMult = heartLv > 0 ? 1 + 0.14 + (heartLv - 1) * 0.12 : 1;
    const rootMult = player.root === "sword_mind" ? 1 + player.rootLevel * 0.08 : 1;
    const baseDmg =
      (isFull ? 185 : 95) * heartMult * rootMult * this.getGlobalDamageMult(player.root, player.rootLevel);
    const radius = (isFull ? 24.0 : 15.0) * this.cleaveRangeMult;
    player.cleaveFlashTimer = Math.max(player.cleaveFlashTimer, 0.34);

    cb.onShockwave(x, z, isFull ? 0.036 : 0.02);

    if (isFull) {
      // 「万象归宗」天地压暗 + 横贯巨型鎏金剑轮 + 6 道裂空青锋弧 + 8 柄镇岳剑影环立
      cb.onCinemaClimax?.(0.38, 0.55);
      this.slashArcs.push({
        x,
        z,
        angle,
        radius: radius * 1.05,
        arcSpan: Math.PI * 1.65,
        color: "#E8C864",
        life: 0.68,
        maxLife: 0.68,
        isFullCleave: true,
      });
      for (let k = 0; k < 6; k++) {
        this.slashArcs.push({
          x,
          z,
          angle: angle + (k / 6) * Math.PI * 2,
          radius: radius * (0.42 + (k % 3) * 0.24),
          arcSpan: Math.PI * 0.62,
          color: k % 2 === 0 ? "#1F6E6A" : "#6EC4BC",
          life: 0.62,
          maxLife: 0.62,
          isFullCleave: true,
        });
      }
      this.spawnBloomLotus(3, x, 0.16, z, radius * 0.92, 0.65, "#D8B84E", 1.4);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + angle * 0.3;
        const sx = x + Math.cos(a) * 4.8;
        const sz = z + Math.sin(a) * 4.8;
        this.spawnSkySword(
          sx,
          sz,
          6.5,
          Math.sin(a) * 0.22,
          -Math.cos(a) * 0.22,
          a,
          2.3,
          k * 0.015,
          0.06,
          0.56,
          0.28,
          0,
          0,
          k % 2 === 0 ? "#66CBC4" : "#E4C056",
          false,
          "unsheathe_cleave"
        );
      }
      cb.onPaintSplatter(x, z, 5.2, "rgba(25,45,46,0.45)");
      const hitIndices = this.querySnapshot(horde, x, z, radius);
      for (let i = 0; i < hitIndices.length; i++) {
        const idx = hitIndices[i];
        const m = horde.monsters[idx];
        if (!m || !m.active || m.dissolve > 0) continue;
        const dx = m.x - x;
        const dz = m.z - z;
        const d = Math.hypot(dx, dz) || 1;
        if (d <= radius) {
          horde.damageMonster(idx, baseDmg, "sword", (dx / d) * 10, (dz / d) * 10, cb.onKill, true, "unsheathe_cleave");
          if (this.fusions.has("divine_thunder_edict")) this.addThunderMark(idx, horde, cb);
        }
      }
      this.flushPendingRipples(horde, cb);
      const boss = cb.getBossTarget();
      if (boss.active && Math.hypot(boss.x - x, boss.z - z) <= radius + boss.radius) {
        cb.onBossDamage(baseDmg * 1.45, "sword", "unsheathe_cleave");
        if (this.fusions.has("divine_thunder_edict")) {
          const thunderPassiveLv = this.passives.get("thunder_scripture") ?? 0;
          const thunderMult = thunderPassiveLv > 0 ? 1 + 0.14 + (thunderPassiveLv - 1) * 0.12 : 1;
          this.addBossThunderMark(
            cb,
            this.getGlobalDamageMult(player.root, player.rootLevel),
            thunderMult,
            "divine_thunder_edict"
          );
        }
      }
    } else {
      this.slashArcs.push({
        x,
        z,
        angle,
        radius,
        arcSpan: Math.PI * 0.96,
        color: "#2B7A78",
        life: 0.44,
        maxLife: 0.44,
        isFullCleave: false,
      });
      this.slashArcs.push({
        x,
        z,
        angle: angle + 0.08,
        radius: radius * 0.82,
        arcSpan: Math.PI * 0.78,
        color: "#8CE0DA",
        life: 0.36,
        maxLife: 0.36,
        isFullCleave: false,
      });
      cb.onPaintSplatter(x + Math.cos(angle) * 4, z + Math.sin(angle) * 4, 3.2, "rgba(28,44,44,0.34)");
      const hitIndices = this.querySnapshot(horde, x, z, radius);
      const dirX = Math.cos(angle);
      const dirZ = Math.sin(angle);
      for (let i = 0; i < hitIndices.length; i++) {
        const idx = hitIndices[i];
        const m = horde.monsters[idx];
        if (!m || !m.active || m.dissolve > 0) continue;
        const dx = m.x - x;
        const dz = m.z - z;
        const d = Math.hypot(dx, dz) || 1;
        const dot = (dx / d) * dirX + (dz / d) * dirZ;
        if (d <= radius && dot > -0.15) {
          horde.damageMonster(idx, baseDmg, "sword", (dx / d) * 8, (dz / d) * 8, cb.onKill, true, "unsheathe_cleave");
        }
      }
      this.flushPendingRipples(horde, cb);
      const boss = cb.getBossTarget();
      if (boss.active && Math.hypot(boss.x - x, boss.z - z) <= radius + boss.radius) {
        cb.onBossDamage(baseDmg * 1.15, "sword", "unsheathe_cleave");
      }
    }

    if (this.rpgDoubleCleave) {
      for (const offset of [-0.18, 0.18]) {
        const a = angle + offset;
        this.acquireProjectile(
          "sword_arc",
          x,
          z,
          Math.cos(a) * 18,
          Math.sin(a) * 18,
          1.45,
          0.65,
          baseDmg * 0.65,
          a,
          "#F5D06A",
          8,
          false,
          "unsheathe_cleave"
        );
      }
    }

    // Fusion 《青莲剑歌》
    if (this.fusions.has("cyan_lotus_song")) {
      cb.onCinemaClimax?.(0.26, 0.42);
      this.lotusFields.push({
        active: true,
        x,
        z,
        radius: 10.5,
        life: 6.0,
        maxLife: 6.0,
        tickTimer: 0.1,
        damage: 42 * this.getGlobalDamageMult(player.root, player.rootLevel),
      });
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        this.acquireProjectile(
          "lotus_blade",
          x,
          z,
          Math.cos(a) * 14,
          Math.sin(a) * 14,
          0.9,
          0.95,
          65 * this.getGlobalDamageMult(player.root, player.rootLevel),
          a,
          "#2B7A78",
          99,
          false,
          "cyan_lotus_song"
        );
      }
    }
  }

  onMonsterKilledExtra(
    payload: KillCallbackPayload,
    player: PlayerController,
    horde: HordeManager,
    cb: CombatCallbacks
  ): void {
    // Ember Imp volatile death blast (queued iteratively via pendingRipples — zero recursion!)
    if (payload.kind === "ember_imp" && this.pendingRipples.length < 56) {
      horde.spawnBurst(payload.x, 0.72, payload.z, 8, 0.94, 0.34, 0.18, 5.4, 0.34, true);
      cb.onPaintSplatter(payload.x, payload.z, 1.85, "rgba(150,38,26,0.34)");
      this.pendingRipples.push({
        x: payload.x,
        z: payload.z,
        radius: 3.3,
        dmg: 76 * this.getGlobalDamageMult(player.root, player.rootLevel),
        school: "fire",
        burn: true,
        cap: 10,
        source: "realm_zone",
        hitBoss: true,
      });
    }

    if (this.fusions.has("karma_lotus_fire")) {
      const fireDmg = 46 * this.getGlobalDamageMult(player.root, player.rootLevel);
      this.spawnBloomLotus(1, payload.x, 0.14, payload.z, 3.5, 0.88, "#D8432E", 1.1);
      horde.spawnBurst(payload.x, 0.5, payload.z, 5, 0.92, 0.28, 0.2, 4.0, 0.3, true);
      if (this.pendingRipples.length < 56) {
        this.pendingRipples.push({
          x: payload.x,
          z: payload.z,
          radius: 4.4,
          dmg: fireDmg * 0.45,
          school: "fire",
          burn: true,
          cap: 8,
          source: "karma_lotus_fire",
          hitBoss: true,
        });
      }
    }

    if (this.fusions.has("starry_array")) {
      const d = Math.hypot(payload.x - player.x, payload.z - player.z);
      if (d <= 14.2 && this.pendingRipples.length < 56) {
        const baseRip = payload.kind === "elite_warden" ? 120 : payload.kind === "golem" ? 48 : 26;
        this.spawnStarLink(payload.x, payload.z, player.x, player.z, 0.42);
        this.pendingRipples.push({
          x: payload.x,
          z: payload.z,
          radius: 3.8,
          dmg: baseRip,
          school: "array",
          burn: false,
          cap: 6,
          source: "starry_array",
          hitBoss: true,
          isStarry: true,
        });
      }
    }
  }

  addThunderMark(index: number, horde: HordeManager, cb: CombatCallbacks): void {
    const m = horde.monsters[index];
    if (!m || !m.active || m.dissolve > 0) return;
    m.thunderMarks += 1;
    m.thunderDecay = 5.0;
    if (m.thunderMarks >= 3) {
      m.thunderMarks = 0;
      const isDivine = this.fusions.has("divine_thunder_edict");
      const markSource: DamageSourceId = isDivine
        ? "divine_thunder_edict"
        : (this.subArts.get("purple_palm_thunder") ?? 0) > 0
          ? "purple_palm_thunder"
          : this.mainArtId === "purple_seal"
            ? "purple_seal"
            : "heaven_needle";
      const dmg = isDivine ? 165 : 75;
      this.lightningBolts.push({
        x1: m.x + (Math.random() - 0.5) * 1.4,
        y1: 24,
        z1: m.z + (Math.random() - 0.5) * 1.4,
        x2: m.x,
        y2: 0.35,
        z2: m.z,
        color: isDivine ? "#C8B8FF" : "#7D6AC4",
        life: isDivine ? 0.52 : 0.36,
        maxLife: isDivine ? 0.52 : 0.36,
        width: isDivine ? 1.15 : 0.38,
        isDivine,
        hasForks: isDivine,
      });
      this.spawnBloomLotus(4, m.x, 0.15, m.z, isDivine ? 4.8 : 2.8, isDivine ? 0.55 : 0.36, isDivine ? "#C8B8FF" : "#8B75D4", 0.8);
      if (isDivine) {
        cb.onCinemaClimax?.(0.28, 0.38);
        cb.onThunderVfx(0.22);
        cb.onShockwave(m.x, m.z, 0.015);
      }
      if (this.pendingRipples.length < 56) {
        this.pendingRipples.push({
          x: m.x,
          z: m.z,
          radius: isDivine ? 4.8 : 2.8,
          dmg,
          school: "thunder",
          burn: false,
          cap: 16,
          source: markSource,
          hitBoss: true,
        });
      }
    }
  }

  private addBossThunderMark(
    cb: CombatCallbacks,
    dmgMult: number,
    thunderMult: number,
    sourceHint?: DamageSourceId
  ): void {
    const boss = cb.getBossTarget();
    if (!boss.active) return;
    this.bossThunderMarks += 1;
    if (this.bossThunderMarks >= 3) {
      this.bossThunderMarks = 0;
      const isDivine = this.fusions.has("divine_thunder_edict");
      const markSource: DamageSourceId = isDivine
        ? "divine_thunder_edict"
        : sourceHint ??
          ((this.subArts.get("purple_palm_thunder") ?? 0) > 0
            ? "purple_palm_thunder"
            : this.mainArtId === "purple_seal"
              ? "purple_seal"
              : "heaven_needle");
      const strikeDmg = (isDivine ? 220 : 105) * thunderMult * dmgMult;
      this.lightningBolts.push({
        x1: boss.x + (Math.random() - 0.5) * 1.4,
        y1: 24,
        z1: boss.z + (Math.random() - 0.5) * 1.4,
        x2: boss.x,
        y2: 0.4,
        z2: boss.z,
        color: isDivine ? "#C8B8FF" : "#7D6AC4",
        life: isDivine ? 0.52 : 0.38,
        maxLife: isDivine ? 0.52 : 0.38,
        width: isDivine ? 1.2 : 0.45,
        isDivine,
        hasForks: isDivine,
      });
      this.spawnBloomLotus(
        4,
        boss.x,
        0.16,
        boss.z,
        isDivine ? 5.2 : 3.2,
        isDivine ? 0.55 : 0.38,
        isDivine ? "#C8B8FF" : "#8B75D4",
        0.8
      );
      if (isDivine) {
        cb.onCinemaClimax?.(0.28, 0.38);
        cb.onThunderVfx(0.22);
        cb.onShockwave(boss.x, boss.z, 0.015);
      }
      cb.onBossDamage(strikeDmg, "thunder", markSource);
    }
  }

  triggerTalismanExplosion(x: number, z: number, damage: number, horde: HordeManager, cb: CombatCallbacks): void {
    this.spawnBloomLotus(4, x, 0.16, z, 3.8, 0.46, "#D9482B", 0.6);
    horde.spawnBurst(x, 0.8, z, 8, 0.92, 0.3, 0.2, 4.8, 0.34, true);
    cb.onPaintSplatter(x, z, 2.2, "rgba(135,34,26,0.34)");
    const near = this.querySnapshot(horde, x, z, 3.8);
    for (let i = 0; i < near.length; i++) {
      const idx = near[i];
      const m = horde.monsters[idx];
      if (!m || !m.active || m.dissolve > 0) continue;
      m.burnTimer = 3.0;
      m.burnDps = Math.max(m.burnDps, 14 + (this.subArts.get("cinnabar_talisman") ?? 1) * 5);
      m.burnSource = "cinnabar_talisman";
      horde.damageMonster(idx, damage, "fire", (m.x - x) * 1.6, (m.z - z) * 1.6, cb.onKill, true, "cinnabar_talisman");
    }
    this.flushPendingRipples(horde, cb);
    const boss = cb.getBossTarget();
    if (boss.active && Math.hypot(boss.x - x, boss.z - z) <= 3.8 + boss.radius) {
      cb.onBossDamage(damage, "fire", "cinnabar_talisman");
    }
  }

  update(dt: number, elapsed: number, player: PlayerController, horde: HordeManager, cb: CombatCallbacks): void {
    const cdMult = this.getCooldownMult(player.root, player.rootLevel) * (player.inBloodFountain ? 0.72 : 1.0);
    const dmgMult = this.getGlobalDamageMult(player.root, player.rootLevel);
    const thunderPassiveLv = this.passives.get("thunder_scripture") ?? 0;
    const thunderMult = thunderPassiveLv > 0 ? 1 + 0.14 + (thunderPassiveLv - 1) * 0.12 : 1;
    const gourdLv = this.passives.get("green_gourd") ?? 0;
    const fireMult = gourdLv >= 3 ? 1.18 : 1;
    const isMeditating = player.state === "meditating";
    this.swordBossHitCooldown = Math.max(0, this.swordBossHitCooldown - dt);

    // 1. Update orbiting visual weapon(s) + Main Weapon active behavior
    for (let i = 0; i < this.swords.length; i++) {
      const s = this.swords[i];
      s.attackCooldown = Math.max(0, s.attackCooldown - dt);
      s.angle += dt * (isMeditating ? 3.8 : 2.95) * (i % 2 === 0 ? 1 : -0.92);
      const bob = Math.sin(elapsed * 3.1 + s.phase) * 0.35;
      const targetR = isMeditating ? s.radius * 0.85 : s.radius;
      let tx = player.x + Math.cos(s.angle) * targetR;
      let tz = player.z + Math.sin(s.angle) * targetR;
      const targetY = s.heightOffset + bob;

      if (this.mainArtId === "taibai_sword" && !isMeditating && s.attackCooldown <= 0.1) {
        const near = this.querySnapshot(horde, player.x, player.z, 9.5);
        if (near.length > 0) {
          const picked = horde.monsters[near[i % near.length]];
          if (picked && picked.active && picked.dissolve === 0) {
            tx = picked.x;
            tz = picked.z;
          }
        }
      }

      const prevX = s.x;
      const prevZ = s.z;
      s.x += (tx - s.x) * Math.min(1, dt * 11);
      s.y += (targetY - s.y) * Math.min(1, dt * 9);
      s.z += (tz - s.z) * Math.min(1, dt * 11);
      s.vx = (s.x - prevX) / Math.max(0.001, dt);
      s.vz = (s.z - prevZ) / Math.max(0.001, dt);
      if (s.trail.length < 18) {
        s.trail.push({ x: s.x, y: s.y, z: s.z });
      } else {
        const recycled = s.trail.shift()!;
        recycled.x = s.x;
        recycled.y = s.y;
        recycled.z = s.z;
        s.trail.push(recycled);
      }

      if (this.mainArtId === "taibai_sword" && s.attackCooldown <= 0) {
        const swordDmg = (26 + this.mainLevel * 10) * dmgMult;
        const hitList = this.querySnapshot(horde, s.x, s.z, 2.2);
        let hitSomething = false;
        const maxPierce = 2 + Math.floor(this.mainLevel / 2);
        for (let k = 0; k < Math.min(hitList.length, maxPierce); k++) {
          const idx = hitList[k];
          horde.damageMonster(idx, swordDmg, "sword", s.vx * 0.14, s.vz * 0.14, cb.onKill, true, "taibai_sword");
          // Cross-slash sword glint
          const hm = horde.monsters[idx];
          if (hm && hm.active) {
            horde.spawnHitStreak(hm.x, 0.9, hm.z, elapsed * 5 + k * 1.57, 2.2, 0.24, "sword", false);
            horde.spawnHitStreak(hm.x, 0.9, hm.z, elapsed * 5 + k * 1.57 + Math.PI * 0.5, 1.85, 0.2, "sword", false);
          }
          cb.onMainHitAt?.(s.x, s.z);
          if (this.fusions.has("divine_thunder_edict")) this.addThunderMark(idx, horde, cb);
          hitSomething = true;
        }
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - s.x, boss.z - s.z) <= boss.radius + 1.8) {
          if (this.swordBossHitCooldown <= 0) {
            const swarmScale = 1.05 + this.swords.length * 0.14;
            cb.onBossDamage(swordDmg * swarmScale, "sword", "taibai_sword");
            if (this.fusions.has("divine_thunder_edict")) {
              this.addBossThunderMark(cb, dmgMult, thunderMult, "divine_thunder_edict");
            }
            this.swordBossHitCooldown = 0.34 * cdMult;
          }
          hitSomething = true;
        }
        if (hitSomething) s.attackCooldown = 0.24 * cdMult;
      }
    }

    // 1b. Main Weapon: Qiankun Disc (乾坤阵盘)
    if (this.mainArtId === "qiankun_disc") {
      this.discPulseTimer -= dt * (isMeditating ? 2.0 : 1.0);
      if (this.discPulseTimer <= 0) {
        this.discPulseTimer = Math.max(0.75, 1.55 - this.mainLevel * 0.14) * cdMult;
        const r = 5.5 + (this.mainLevel - 1) * 0.85;
        const dmg = (34 + this.mainLevel * 13) * dmgMult;
        this.spawnBloomLotus(3, player.x, 0.14, player.z, r * 1.05, 0.52, "#D8AE3A", 0.9);
        this.slashArcs.push({
          x: player.x,
          z: player.z,
          angle: elapsed * 1.2,
          radius: r,
          arcSpan: Math.PI * 2,
          color: "#C59B27",
          life: 0.42,
          maxLife: 0.42,
          isFullCleave: false,
        });
        const near = this.querySnapshot(horde, player.x, player.z, r);
        for (let i = 0; i < near.length; i++) {
          const idx = near[i];
          const m = horde.monsters[idx];
          if (!m || !m.active || m.dissolve > 0) continue;
          const dx = player.x - m.x;
          const dz = player.z - m.z;
          const pull = this.mainLevel >= 3 ? 2.2 : 0.4;
          const d = Math.hypot(dx, dz) || 1;
          if (this.mainLevel >= 3) {
            m.slowFactor = Math.max(m.slowFactor, 0.25);
            m.slowTimer = Math.max(m.slowTimer, 1.2);
          }
          horde.damageMonster(idx, dmg, "array", (dx / d) * pull, (dz / d) * pull, cb.onKill, true, "qiankun_disc");
          cb.onMainHitAt?.(m.x, m.z);
        }
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - player.x, boss.z - player.z) <= r + boss.radius) {
          cb.onBossDamage(dmg * (isMeditating ? 1.65 : 1.45), "array", "qiankun_disc");
        }
      }
    }

    // 1c. Main Weapon: Purple Seal (紫霄雷印)
    if (this.mainArtId === "purple_seal") {
      this.sealShotTimer -= dt;
      if (this.sealShotTimer <= 0) {
        this.sealShotTimer = Math.max(0.55, 1.15 - this.mainLevel * 0.1) * cdMult;
        const shots = this.mainLevel >= 5 ? 6 : this.mainLevel >= 4 ? 4 : this.mainLevel >= 2 ? 3 : 2;
        const near = this.querySnapshot(horde, player.x, player.z, 16.0);
        const boss = cb.getBossTarget();
        for (let k = 0; k < shots; k++) {
          let aim = (k / shots) * Math.PI * 2 + elapsed;
          if (k === 0 && boss.active) {
            aim = Math.atan2(boss.z - player.z, boss.x - player.x);
          } else if (k === 1 && boss.active && this.mainLevel >= 4) {
            aim = Math.atan2(boss.z - player.z, boss.x - player.x) + 0.08;
          } else if (near.length > 0) {
            const target = horde.monsters[near[k % near.length]];
            if (target) aim = Math.atan2(target.z - player.z, target.x - player.x);
          }
          const spd = 19 + this.mainLevel * 1.8;
          this.acquireProjectile(
            "thunder_bolt_shot",
            player.x,
            player.z,
            Math.cos(aim) * spd,
            Math.sin(aim) * spd,
            1.05,
            0.95,
            (26 + this.mainLevel * 10) * thunderMult * dmgMult,
            aim,
            "#7E67C2",
            2,
            false,
            "purple_seal"
          );
        }
      }
    }

    // 1d. Main Weapon: Fire Furnace (离火丹炉)
    if (this.mainArtId === "fire_furnace") {
      this.furnaceTimer -= dt;
      if (this.furnaceTimer <= 0) {
        this.furnaceTimer = Math.max(0.95, 1.72 - this.mainLevel * 0.15) * cdMult;
        const count = this.mainLevel >= 5 ? 4 : this.mainLevel >= 4 ? 3 : this.mainLevel >= 2 ? 2 : 1;
        const near = this.querySnapshot(horde, player.x, player.z, 13.0);
        const boss = cb.getBossTarget();
        for (let k = 0; k < count; k++) {
          let tx = player.x + (Math.random() - 0.5) * 10;
          let tz = player.z + (Math.random() - 0.5) * 10;
          if (k === 0 && boss.active) {
            tx = boss.x;
            tz = boss.z;
          } else if (near.length > 0) {
            const pick = horde.monsters[near[(k * 2) % near.length]];
            if (pick) {
              tx = pick.x;
              tz = pick.z;
            }
          }
          const rad = 3.2 + this.mainLevel * 0.42;
          const flight = 0.24;
          const dx = tx - player.x;
          const dz = tz - player.z;
          this.acquireProjectile(
            "fire_orb_toss",
            player.x,
            player.z,
            dx / flight,
            dz / flight,
            rad,
            flight,
            (28 + this.mainLevel * 11) * fireMult * dmgMult,
            Math.atan2(dz, dx),
            "#E04A2A",
            999,
            false,
            "fire_furnace"
          );
          cb.onMainHitAt?.(tx, tz);
        }
      }
    }

    // 2. Shadow Split (剑影分光)
    const splitLv = this.subArts.get("shadow_split") ?? 0;
    if (splitLv > 0) {
      this.shadowTimer -= dt;
      if (this.shadowTimer <= 0) {
        this.shadowTimer = Math.max(1.1, 2.2 - splitLv * 0.18) * cdMult;
        const count = splitLv >= 5 ? 4 : splitLv >= 4 ? 3 : splitLv >= 2 ? 2 : 1;
        const baseA = Math.atan2(player.facingZ, player.facingX);
        for (let k = 0; k < count; k++) {
          const spread = (k - (count - 1) * 0.5) * 0.36;
          const a = baseA + spread;
          this.acquireProjectile(
            "sword_arc",
            player.x,
            player.z,
            Math.cos(a) * 18,
            Math.sin(a) * 18,
            1.55 + splitLv * 0.18,
            0.72 + splitLv * 0.08,
            (32 + splitLv * 12) * dmgMult,
            a,
            "#3A9996",
            10 + splitLv * 4,
            false,
            "shadow_split"
          );
        }
      }
    }

    // 2b. Sword Rain (万剑归流)
    const rainLv = this.subArts.get("sword_rain") ?? 0;
    if (rainLv > 0) {
      this.swordRainTimer -= dt;
      if (this.swordRainTimer <= 0) {
        this.swordRainTimer = Math.max(1.15, 2.1 - rainLv * 0.16) * cdMult;
        const count = rainLv >= 4 ? 7 : rainLv >= 2 ? 5 : 3;
        const near = this.querySnapshot(horde, player.x, player.z, 13.5);
        for (let k = 0; k < count; k++) {
          let tx = player.x + (Math.random() - 0.5) * 14;
          let tz = player.z + (Math.random() - 0.5) * 14;
          if (near.length > 0) {
            const p = horde.monsters[near[Math.floor(Math.random() * near.length)]];
            if (p) {
              tx = p.x;
              tz = p.z;
            }
          }
          this.spawnSkySword(
            tx,
            tz,
            20,
            (Math.random() - 0.5) * 0.16,
            (Math.random() - 0.5) * 0.16,
            Math.random() * Math.PI * 2,
            1.28,
            k * 0.03,
            0.15,
            0.55,
            0.28,
            (36 + rainLv * 14) * dmgMult,
            2.3 + rainLv * 0.25,
            "#6FC0BA",
            false,
            "sword_rain"
          );
        }
      }
    }

    // 2c. Willow Wind Boomerang Wheel (回风拂柳剑)
    const willowLv = this.subArts.get("willow_wind") ?? 0;
    if (willowLv > 0) {
      this.willowTimer -= dt;
      if (this.willowTimer <= 0) {
        this.willowTimer = Math.max(1.5, 2.8 - willowLv * 0.22) * cdMult;
        const count = willowLv >= 5 ? 3 : willowLv >= 2 ? 2 : 1;
        const baseA = Math.atan2(player.facingZ, player.facingX);
        for (let k = 0; k < count; k++) {
          const a = baseA + (k - (count - 1) * 0.5) * 0.65;
          const life = willowLv >= 2 ? 1.88 : 1.55;
          this.acquireProjectile(
            "willow_wheel",
            player.x,
            player.z,
            Math.cos(a) * 16.5,
            Math.sin(a) * 16.5,
            1.5 + willowLv * 0.16,
            life,
            (30 + willowLv * 11) * dmgMult,
            a,
            "#43948B",
            99,
            false,
            "willow_wind"
          );
        }
      }
    }

    // 3. Bagua Seal Pillars (八卦镇妖印)
    const baguaLv = this.subArts.get("bagua_seal") ?? 0;
    if (baguaLv > 0) {
      this.baguaTimer -= dt;
      if (this.baguaTimer <= 0) {
        this.baguaTimer = 3.2 * cdMult;
        const count = baguaLv >= 5 ? 5 : baguaLv >= 4 ? 4 : baguaLv >= 2 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + elapsed * 0.6;
          const dist = 4.6 + Math.random() * 2.4;
          const px = player.x + Math.cos(a) * dist;
          const pz = player.z + Math.sin(a) * dist;
          this.pillarPositions.push({ x: px, z: pz, life: 2.6, maxLife: 2.6 });
          this.hazards.push({
            active: true,
            kind: "array_pillar",
            x: px,
            z: pz,
            radius: 2.8 + baguaLv * 0.35,
            timer: 0,
            duration: 2.6,
            triggered: true,
            damage: (32 + baguaLv * 14) * dmgMult,
            color: "#C59B27",
            source: "bagua_seal",
          });
        }
      }
    }

    // 4. Twin Orbit Ring (两仪旋灵阵)
    const orbitLv = this.subArts.get("twin_orbit") ?? 0;
    if (orbitLv > 0) {
      this.orbitTickTimer -= dt;
      if (this.orbitTickTimer <= 0) {
        this.orbitTickTimer = 0.28;
        const r = 3.1 + orbitLv * 0.45;
        const dmg = (14 + orbitLv * 7) * dmgMult;
        const near = this.querySnapshot(horde, player.x, player.z, r);
        for (let i = 0; i < near.length; i++) {
          const idx = near[i];
          const m = horde.monsters[idx];
          const bonus = m.slowTimer > 0 && orbitLv >= 3 ? 1.4 : 1;
          horde.damageMonster(idx, dmg * bonus, "array", (m.x - player.x) * 1.4, (m.z - player.z) * 1.4, cb.onKill, true, "twin_orbit");
        }
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - player.x, boss.z - player.z) <= r + boss.radius) {
          cb.onBossDamage(dmg * 1.15, "array", "twin_orbit");
        }
      }
    }

    // 4b. Qimen Bind Vortex (奇门缩地印)
    const qimenLv = this.subArts.get("qimen_bind") ?? 0;
    if (qimenLv > 0) {
      this.qimenTimer -= dt;
      if (this.qimenTimer <= 0) {
        this.qimenTimer = Math.max(2.2, 4.0 - qimenLv * 0.3) * cdMult;
        const near = this.querySnapshot(horde, player.x, player.z, 12.0);
        let tx = player.x + player.facingX * 5.5;
        let tz = player.z + player.facingZ * 5.5;
        if (near.length > 0) {
          const p = horde.monsters[near[0]];
          if (p) {
            tx = p.x;
            tz = p.z;
          }
        }
        this.hazards.push({
          active: true,
          kind: "qimen_pull",
          x: tx,
          z: tz,
          radius: 4.2 + qimenLv * 0.42,
          timer: 0,
          duration: 1.5,
          triggered: false,
          damage: (58 + qimenLv * 24) * dmgMult,
          color: "#D1A93A",
          source: "qimen_bind",
        });
      }
    }

    // 5. Starry Array Fusion (周天星斗大阵)
    if (this.fusions.has("starry_array") && isMeditating) {
      this.starryTickTimer -= dt;
      if (this.starryTickTimer <= 0) {
        this.starryTickTimer = 0.35;
        const near = this.querySnapshot(horde, player.x, player.z, 14.0);
        for (let i = 0; i < near.length; i++) {
          const idx = near[i];
          horde.monsters[idx].slowFactor = Math.max(horde.monsters[idx].slowFactor, 0.5);
          horde.monsters[idx].slowTimer = 0.6;
          horde.damageMonster(idx, 36 * dmgMult, "array", 0, 0, cb.onKill, true, "starry_array");
        }
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - player.x, boss.z - player.z) <= 14 + boss.radius) {
          cb.onBossDamage(42 * dmgMult, "array", "starry_array");
        }
      }
    }

    // 5b. Ten Thousand Swords Fusion (万剑朝宗诀): 1 colossal 16u sword + 10 guardian swords
    if (this.fusions.has("ten_thousand_swords")) {
      this.tenThousandTimer -= dt;
      if (this.tenThousandTimer <= 0) {
        this.tenThousandTimer = 3.2 * cdMult;
        const prevIntent = player.swordIntent;
        player.swordIntent = Math.min(1.0, player.swordIntent + 0.35);
        if (prevIntent < 0.999 && player.swordIntent >= 0.999) {
          player.intentFullSignaled = true;
        }
        const boss = cb.getBossTarget();
        let cx = player.x + player.facingX * 5.5;
        let cz = player.z + player.facingZ * 5.5;
        if (boss.active) {
          cx = boss.x;
          cz = boss.z;
        } else {
          const near = this.querySnapshot(horde, player.x, player.z, 12.0);
          if (near.length > 0 && horde.monsters[near[0]]) {
            cx = horde.monsters[near[0]].x;
            cz = horde.monsters[near[0]].z;
          }
        }
        cb.onCinemaClimax?.(0.36, 0.58);
        this.spawnSkySword(
          cx,
          cz,
          27,
          0.04,
          -0.05,
          elapsed * 0.4,
          5.6,
          0,
          0.18,
          1.05,
          0.38,
          285 * dmgMult,
          12.5,
          "#E8C858",
          true,
          "ten_thousand_swords"
        );
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + elapsed * 0.5;
          const sx = cx + Math.cos(a) * 6.5;
          const sz = cz + Math.sin(a) * 6.5;
          this.spawnSkySword(
            sx,
            sz,
            22,
            Math.sin(a) * 0.14,
            -Math.cos(a) * 0.14,
            a,
            1.68,
            0.05 + k * 0.025,
            0.16,
            0.85,
            0.32,
            95 * dmgMult,
            4.5,
            k % 2 === 0 ? "#8CE0DA" : "#DEC058",
            false,
            "ten_thousand_swords"
          );
        }
        cb.onShockwave(cx, cz, 0.028);
      }
    }

    // 6. Purple Palm Thunder Chain (紫霄掌心雷)
    const palmLv = this.subArts.get("purple_palm_thunder") ?? 0;
    if (palmLv > 0) {
      this.palmThunderTimer -= dt;
      if (this.palmThunderTimer <= 0) {
        this.palmThunderTimer = Math.max(0.85, 1.9 - palmLv * 0.16) * cdMult;
        const jumps = palmLv >= 4 ? 7 : palmLv >= 2 ? 5 : 3;
        const near = this.querySnapshot(horde, player.x, player.z, 11.5);
        const boss = cb.getBossTarget();
        const bossInRange = boss.active && Math.hypot(boss.x - player.x, boss.z - player.z) <= 12.5 + boss.radius;
        if (near.length > 0 || bossInRange) {
          let prevX = player.x;
          let prevY = 1.4;
          let prevZ = player.z;
          const used = new Set<number>();
          const dmg = (28 + palmLv * 11) * thunderMult * dmgMult;
          if (bossInRange) {
            this.lightningBolts.push({
              x1: prevX,
              y1: prevY,
              z1: prevZ,
              x2: boss.x,
              y2: 1.5,
              z2: boss.z,
              color: "#8B75D4",
              life: 0.28,
              maxLife: 0.28,
              width: 0.28,
            });
            cb.onBossDamage(dmg * 1.15, "thunder", "purple_palm_thunder");
            this.addBossThunderMark(cb, dmgMult, thunderMult, "purple_palm_thunder");
            prevX = boss.x;
            prevY = 1.5;
            prevZ = boss.z;
          }
          for (let j = 0; j < Math.min(jumps, near.length); j++) {
            const idx = near[j % near.length];
            if (used.has(idx)) continue;
            used.add(idx);
            const m = horde.monsters[idx];
            if (!m || !m.active || m.dissolve > 0) continue;
            this.lightningBolts.push({
              x1: prevX,
              y1: prevY,
              z1: prevZ,
              x2: m.x,
              y2: 0.9,
              z2: m.z,
              color: "#8B75D4",
              life: 0.28,
              maxLife: 0.28,
              width: 0.24,
            });
            horde.damageMonster(idx, dmg, "thunder", 0, 0, cb.onKill, true, "purple_palm_thunder");
            this.addThunderMark(idx, horde, cb);
            prevX = m.x;
            prevY = 0.9;
            prevZ = m.z;
          }
        }
      }
    }

    // 7. Nine Heavens Lightning Needle (九天引雷针)
    const needleLv = this.subArts.get("heaven_needle") ?? 0;
    if (needleLv > 0) {
      this.needleTimer -= dt;
      if (this.needleTimer <= 0) {
        this.needleTimer = 2.45 * cdMult;
        const bolts = needleLv >= 5 ? 4 : needleLv >= 4 ? 3 : needleLv >= 2 ? 2 : 1;
        const boss = cb.getBossTarget();
        for (let b = 0; b < bolts; b++) {
          let tx = player.x + (Math.random() - 0.5) * 14;
          let tz = player.z + (Math.random() - 0.5) * 14;
          if (b === 0 && boss.active) {
            tx = boss.x;
            tz = boss.z;
          } else {
            const near = this.querySnapshot(horde, player.x, player.z, 13.5);
            if (near.length > 0) {
              const picked = horde.monsters[near[Math.floor(Math.random() * near.length)]];
              if (picked) {
                tx = picked.x;
                tz = picked.z;
              }
            }
          }
          this.lightningBolts.push({
            x1: tx + 0.4,
            y1: 24,
            z1: tz - 0.4,
            x2: tx,
            y2: 0.3,
            z2: tz,
            color: "#A994EE",
            life: 0.4,
            maxLife: 0.4,
            width: 0.48,
            hasForks: true,
          });
          const rad = 2.6 + needleLv * 0.3;
          this.spawnBloomLotus(4, tx, 0.14, tz, rad * 1.15, 0.45, "#A994EE", 0.5);
          const strikeDmg = (55 + needleLv * 22) * thunderMult * dmgMult;
          const hit = this.querySnapshot(horde, tx, tz, rad);
          for (let i = 0; i < hit.length; i++) {
            horde.damageMonster(hit[i], strikeDmg, "thunder", 0, 0, cb.onKill, true, "heaven_needle");
            if (needleLv >= 4) this.addThunderMark(hit[i], horde, cb);
          }
          if (boss.active && Math.hypot(boss.x - tx, boss.z - tz) <= rad + boss.radius) {
            cb.onBossDamage(strikeDmg * 1.25, "thunder", "heaven_needle");
            if (needleLv >= 4) this.addBossThunderMark(cb, dmgMult, thunderMult, "heaven_needle");
          }
        }
      }
    }

    // 7b. Thunder Pond (雷池墨域) + Thunder Prison Fusion (九霄雷狱界)
    const pondLv = this.subArts.get("thunder_pond") ?? 0;
    if (pondLv > 0) {
      this.pondTimer -= dt;
      if (this.pondTimer <= 0) {
        this.pondTimer = Math.max(2.0, 3.6 - pondLv * 0.25) * cdMult;
        this.hazards.push({
          active: true,
          kind: "thunder_pond",
          x: player.x,
          z: player.z,
          radius: 3.4 + pondLv * 0.45,
          timer: 0,
          duration: 3.2 + pondLv * 0.4,
          triggered: true,
          damage: (22 + pondLv * 9) * thunderMult * dmgMult,
          color: "#6C56AE",
          source: "thunder_pond",
        });
      }
    }
    if (this.fusions.has("thunder_prison") && player.state === "moving") {
      this.prisonDropTimer -= dt;
      if (this.prisonDropTimer <= 0) {
        this.prisonDropTimer = 0.55;
        this.hazards.push({
          active: true,
          kind: "thunder_pond",
          x: player.x,
          z: player.z,
          radius: 3.6,
          timer: 0,
          duration: 2.8,
          triggered: true,
          damage: 38 * thunderMult * dmgMult,
          color: "#8066D6",
          source: "thunder_prison",
        });
      }
    }

    // 8. Cinnabar Talisman (朱砂镇邪符) — prioritizes in-range Boss & deduplicates monster hits
    const talLv = this.subArts.get("cinnabar_talisman") ?? 0;
    if (talLv > 0) {
      this.talismanTimer -= dt;
      if (this.talismanTimer <= 0) {
        this.talismanTimer = 2.1 * cdMult;
        const count = Math.min(5, talLv + 1);
        const talDmg = (48 + talLv * 18) * fireMult * dmgMult;
        let placed = 0;
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - player.x, boss.z - player.z) <= 11.5 + boss.radius) {
          this.spawnBloomLotus(4, boss.x, 0.16, boss.z, 3.4, 0.44, "#D9482B", 0.6);
          this.pendingRipples.push({
            x: boss.x,
            z: boss.z,
            radius: 3.4,
            dmg: talDmg,
            school: "fire",
            burn: true,
            cap: 8,
            source: "cinnabar_talisman",
            hitBoss: true,
          });
          placed += 1;
        }
        const near = this.querySnapshot(horde, player.x, player.z, 10.5);
        for (let k = 0; k < near.length && placed < count; k++) {
          const idx = near[k];
          const m = horde.monsters[idx];
          if (m && m.active && m.dissolve === 0) {
            m.talismanTimer = Math.max(0.45, 0.9 - talLv * 0.08);
            m.talismanDmg = talDmg;
            placed += 1;
          }
        }
      }
    }

    // 9. Samadhi Fire Ring (三昧丹火环)
    const samLv = this.subArts.get("samadhi_ring") ?? 0;
    if (samLv > 0) {
      this.samadhiTimer -= dt;
      if (this.samadhiTimer <= 0) {
        this.samadhiTimer = 2.9 * cdMult;
        const maxR = 6.8 + samLv * 1.15;
        this.spawnBloomLotus(2, player.x, 0.18, player.z, maxR, 0.58, "#D64527", 1.2);
        this.slashArcs.push({
          x: player.x,
          z: player.z,
          angle: 0,
          radius: maxR,
          arcSpan: Math.PI * 2,
          color: "#B83B2A",
          life: 0.45,
          maxLife: 0.45,
          isFullCleave: false,
        });
        const near = this.querySnapshot(horde, player.x, player.z, maxR);
        for (let i = 0; i < near.length; i++) {
          const idx = near[i];
          const m = horde.monsters[idx];
          const dx = m.x - player.x;
          const dz = m.z - player.z;
          const d = Math.hypot(dx, dz) || 1;
          horde.damageMonster(idx, (38 + samLv * 15) * fireMult * dmgMult, "fire", (dx / d) * 6, (dz / d) * 6, cb.onKill, false, "samadhi_ring");
          if (samLv >= 3) {
            m.burnTimer = 2.5;
            m.burnDps = Math.max(m.burnDps, 12 + samLv * 4);
            m.burnSource = "samadhi_ring";
          }
        }
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - player.x, boss.z - player.z) <= maxR + boss.radius) {
          cb.onBossDamage((38 + samLv * 15) * fireMult * dmgMult * 1.25, "fire", "samadhi_ring");
        }
      }
    }

    // 9b. Meteor Ember (流火飞星)
    const meteorLv = this.subArts.get("meteor_ember") ?? 0;
    if (meteorLv > 0) {
      this.meteorTimer -= dt;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = Math.max(1.8, 3.1 - meteorLv * 0.25) * cdMult;
        const count = meteorLv >= 4 ? 3 : meteorLv >= 2 ? 2 : 1;
        const near = this.querySnapshot(horde, player.x, player.z, 14.0);
        for (let k = 0; k < count; k++) {
          let tx = player.x + (Math.random() - 0.5) * 14;
          let tz = player.z + (Math.random() - 0.5) * 14;
          if (near.length > 0) {
            const p = horde.monsters[near[Math.floor(Math.random() * near.length)]];
            if (p) {
              tx = p.x;
              tz = p.z;
            }
          }
          this.spawnMeteor(
            tx - 6.5,
            22,
            tz - 4.5,
            tx,
            tz,
            3.6 + meteorLv * 0.4,
            (62 + meteorLv * 24) * fireMult * dmgMult,
            meteorLv >= 3,
            "meteor_ember"
          );
        }
      }
    }

    // 10. Tick active projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const pSrc: DamageSourceId =
        p.source ??
        (p.kind === "thunder_bolt_shot"
          ? "purple_seal"
          : p.kind === "willow_wheel"
            ? "willow_wind"
            : p.kind === "lotus_blade"
              ? "cyan_lotus_song"
              : p.kind === "fire_orb_toss"
                ? "fire_furnace"
                : p.kind === "bamboo_leaf" || p.kind === "stele_blade"
                  ? "realm_zone"
                  : "shadow_split");
      p.life -= dt;
      if (p.kind === "willow_wheel" && !p.returning && p.life <= p.maxLife * 0.5) {
        p.returning = true;
        p.hitIds.clear();
        if (willowLv >= 3) p.damage *= 1.35;
        this.spawnBloomLotus(3, p.x, 0.25, p.z, 2.6, 0.36, "#49CFC9", 3.5);
      }
      if (p.kind === "willow_wheel" && p.returning) {
        const dx = player.x - p.x;
        const dz = player.z - p.z;
        const d = Math.hypot(dx, dz) || 1;
        p.vx = (dx / d) * 19;
        p.vz = (dz / d) * 19;
        p.angle = Math.atan2(p.vz, p.vx);
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) {
        if (p.kind === "fire_orb_toss") {
          const rad = p.radius;
          const poolDmg = (28 + this.mainLevel * 11) * fireMult * dmgMult;
          this.hazards.push({
            active: true,
            kind: "fire_pool",
            x: p.x,
            z: p.z,
            radius: rad,
            timer: 0,
            duration: 3.5,
            triggered: true,
            damage: poolDmg,
            color: "#B83B2A",
            source: pSrc,
          });
          this.spawnBloomLotus(2, p.x, 0.16, p.z, rad * 0.95, 0.45, "#E04A2A", 1.4);
          horde.spawnBurst(p.x, 0.7, p.z, 8, 0.94, 0.32, 0.18, 4.2, 0.3, false);
          cb.onPaintSplatter(p.x, p.z, rad * 0.58, "rgba(135,34,26,0.32)");
          const impactHit = this.querySnapshot(horde, p.x, p.z, rad);
          for (let k = 0; k < Math.min(impactHit.length, 16); k++) {
            horde.damageMonster(impactHit[k], p.damage, "fire", 0, 0, cb.onKill, false, pSrc);
          }
          const boss = cb.getBossTarget();
          if (boss.active && Math.hypot(boss.x - p.x, boss.z - p.z) <= rad + boss.radius) {
            cb.onBossDamage(p.damage * 1.35, "fire", pSrc);
          }
        }
        this.releaseProjectileAt(i);
        continue;
      }

      if (p.kind === "fire_orb_toss") continue;

      const school: SchoolId = p.kind === "thunder_bolt_shot" ? "thunder" : "sword";
      const knockMult = p.kind === "willow_wheel" && p.returning && willowLv >= 3 ? 0.48 : p.kind === "willow_wheel" ? 0.32 : 0.18;
      const hit = this.querySnapshot(horde, p.x, p.z, p.radius);
      for (let k = 0; k < hit.length; k++) {
        const idx = hit[k];
        if (p.hitIds.has(idx)) continue;
        p.hitIds.add(idx);
        horde.damageMonster(idx, p.damage, school, p.vx * knockMult, p.vz * knockMult, cb.onKill, false, pSrc);
        if (p.kind === "thunder_bolt_shot") {
          this.addThunderMark(idx, horde, cb);
          if (this.mainLevel >= 3) {
            this.spawnBloomLotus(4, p.x, 0.18, p.z, 2.2, 0.28, "#8C72D8", 1.2);
            this.pendingRipples.push({
              x: p.x,
              z: p.z,
              radius: 2.6,
              dmg: p.damage * 0.45,
              school: "thunder",
              burn: false,
              cap: 6,
              source: pSrc,
            });
          }
          cb.onMainHitAt?.(p.x, p.z);
        }
        p.pierce -= 1;
        if (p.pierce <= 0) {
          p.life = 0;
          break;
        }
      }
      const boss = cb.getBossTarget();
      if (p.life > 0 && boss.active && !p.hitIds.has(-99) && Math.hypot(boss.x - p.x, boss.z - p.z) <= p.radius + boss.radius) {
        p.hitIds.add(-99);
        if (p.kind === "thunder_bolt_shot") {
          cb.onBossDamage(p.damage * 1.28, school, pSrc);
          this.addBossThunderMark(cb, dmgMult, thunderMult, pSrc);
        } else {
          cb.onBossDamage(p.damage, school, pSrc);
        }
      }
    }

    // 11. Tick Bagua pillars, fire pools, thunder ponds, qimen pull, frost nova & lotus fields
    for (let i = this.pillarPositions.length - 1; i >= 0; i--) {
      const pl = this.pillarPositions[i];
      pl.life -= dt;
      if (pl.life <= 0) this.pillarPositions.splice(i, 1);
    }

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      const hSrc: DamageSourceId =
        h.source ??
        (h.kind === "array_pillar"
          ? "bagua_seal"
          : h.kind === "fire_pool"
            ? "fire_furnace"
            : h.kind === "thunder_pond"
              ? "thunder_pond"
              : "qimen_bind");
      h.timer += dt;
      if (h.timer >= h.duration) {
        if (h.kind === "qimen_pull") {
          this.spawnBloomLotus(3, h.x, 0.16, h.z, h.radius * 1.25, 0.55, "#E8C24E", 1.8);
          this.pendingRipples.push({
            x: h.x,
            z: h.z,
            radius: h.radius * 1.15,
            dmg: h.damage,
            school: "array",
            burn: false,
            cap: 18,
            source: hSrc,
            slowFactor: 0.4,
            slowDuration: 2.0,
            hitBoss: true,
          });
          cb.onShockwave(h.x, h.z, 0.015);
        }
        this.hazards.splice(i, 1);
        continue;
      }

      if (h.kind === "array_pillar") {
        if (Math.random() < dt * 3.5) {
          this.pendingRipples.push({
            x: h.x,
            z: h.z,
            radius: h.radius,
            dmg: h.damage * 0.4,
            school: "array",
            burn: false,
            cap: 10,
            source: hSrc,
            slowFactor: 0.35 + baguaLv * 0.04,
            slowDuration: 0.5,
            hitBoss: true,
          });
        }
      } else if (h.kind === "fire_pool") {
        if (Math.random() < dt * 4.0) {
          this.pendingRipples.push({
            x: h.x,
            z: h.z,
            radius: h.radius,
            dmg: h.damage * 0.45,
            school: "fire",
            burn: true,
            cap: 10,
            source: hSrc,
            hitBoss: true,
          });
        }
      } else if (h.kind === "thunder_pond") {
        if (Math.random() < dt * (2.6 + pondLv * 0.65)) {
          this.pendingRipples.push({
            x: h.x,
            z: h.z,
            radius: h.radius,
            dmg: h.damage * 0.5,
            school: "thunder",
            burn: false,
            cap: 10,
            source: hSrc,
            slowFactor: 0.3,
            slowDuration: 0.6,
            addThunder: true,
            hitBoss: true,
          });
        }
      } else if (h.kind === "qimen_pull") {
        const pullForce = 18 + qimenLv * 5.5;
        const near = this.querySnapshot(horde, h.x, h.z, h.radius);
        for (let k = 0; k < Math.min(near.length, 24); k++) {
          const m = horde.monsters[near[k]];
          if (!m || !m.active || m.dissolve > 0) continue;
          const dx = h.x - m.x;
          const dz = h.z - m.z;
          const d = Math.hypot(dx, dz) || 1;
          m.vx += (dx / d) * pullForce * dt;
          m.vz += (dz / d) * pullForce * dt;
        }
      }
    }

    for (let i = this.lotusFields.length - 1; i >= 0; i--) {
      const lf = this.lotusFields[i];
      lf.life -= dt;
      lf.tickTimer -= dt;
      if (lf.life <= 0) {
        this.lotusFields.splice(i, 1);
        continue;
      }
      if (lf.tickTimer <= 0) {
        lf.tickTimer = 0.45;
        this.pendingRipples.push({
          x: lf.x,
          z: lf.z,
          radius: lf.radius,
          dmg: lf.damage,
          school: "sword",
          burn: false,
          cap: 20,
          source: "cyan_lotus_song",
        });
        const boss = cb.getBossTarget();
        if (boss.active && Math.hypot(boss.x - lf.x, boss.z - lf.z) <= lf.radius + boss.radius) {
          cb.onBossDamage(lf.damage * 1.1, "sword", "cyan_lotus_song");
        }
        horde.spawnBurst(lf.x, 0.6, lf.z, 5, 0.25, 0.72, 0.70, 5.2, 0.22, false);
      }
    }

    // 11b. Tick Sky Swords (万剑归流 / 万剑朝宗诀 / 镇岳剑影), Meteors (流火飞星), Bloom Lotuses & Star Links
    for (let i = 0; i < MAX_SKY_SWORDS; i++) {
      const sw = this.skySwords[i];
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.dropDuration && !sw.impactDone) {
        sw.impactDone = true;
        if (sw.damage > 0 && sw.radius > 0) {
          this.pendingRipples.push({
            x: sw.x,
            z: sw.z,
            radius: sw.radius,
            dmg: sw.damage,
            school: "sword",
            burn: false,
            cap: sw.isColossal ? 42 : 12,
            source: sw.source ?? (sw.isColossal ? "ten_thousand_swords" : "sword_rain"),
            hitBoss: true,
          });
          this.spawnBloomLotus(
            3,
            sw.x,
            0.15,
            sw.z,
            sw.isColossal ? 12.5 : sw.radius * 0.9,
            sw.isColossal ? 0.72 : 0.36,
            sw.isColossal ? "#E8C858" : "#6FC0BA",
            sw.isColossal ? 1.5 : 1.0
          );
          if (sw.isColossal) {
            cb.onShockwave(sw.x, sw.z, 0.032);
            cb.onPaintSplatter(sw.x, sw.z, 4.6, "rgba(25,38,42,0.42)");
            horde.spawnBurst(sw.x, 0.8, sw.z, 14, 0.92, 0.78, 0.34, 7.8, 0.38, true);
          } else {
            horde.spawnBurst(sw.x, 0.6, sw.z, 4, 0.48, 0.88, 0.84, 4.4, 0.24, true);
          }
        }
      }
      if (sw.age >= sw.dropDuration + sw.holdDuration + sw.fadeDuration) {
        sw.active = false;
      }
    }

    for (let i = 0; i < MAX_METEORS; i++) {
      const mt = this.meteors[i];
      if (!mt.active) continue;
      mt.age += dt;
      if (mt.age >= mt.flightDuration && !mt.impactDone) {
        mt.impactDone = true;
        const mSrc: DamageSourceId = mt.source ?? "meteor_ember";
        horde.spawnBurst(mt.targetX, 0.75, mt.targetZ, 12, 0.96, 0.38, 0.16, 6.2, 0.38, false);
        this.spawnBloomLotus(2, mt.targetX, 0.18, mt.targetZ, mt.radius * 1.12, 0.52, "#DF4C26", 1.5);
        this.hazards.push({
          active: true,
          kind: "fire_pool",
          x: mt.targetX,
          z: mt.targetZ,
          radius: mt.radius * 0.78,
          timer: 0,
          duration: 2.2,
          triggered: true,
          damage: mt.damage * 0.26,
          color: "#B83B2A",
          source: mSrc,
        });
        cb.onShockwave(mt.targetX, mt.targetZ, 0.018);
        cb.onPaintSplatter(mt.targetX, mt.targetZ, 2.5, "rgba(135,34,26,0.38)");
        this.pendingRipples.push({
          x: mt.targetX,
          z: mt.targetZ,
          radius: mt.radius,
          dmg: mt.damage,
          school: "fire",
          burn: true,
          cap: 14,
          source: mSrc,
          hitBoss: true,
        });
        if (mt.detonateTalismans) {
          const nearbyTal = this.querySnapshot(horde, mt.targetX, mt.targetZ, 4.5, true);
          for (let t = 0; t < nearbyTal.length; t++) {
            const tm = horde.monsters[nearbyTal[t]];
            if (tm && tm.active && tm.talismanTimer > 0) tm.talismanTimer = 0.01;
          }
        }
      }
      if (mt.age >= mt.flightDuration + mt.aftermathDuration) {
        mt.active = false;
      }
    }

    for (let i = 0; i < MAX_BLOOM_LOTUS; i++) {
      const bl = this.bloomLotuses[i];
      if (!bl.active) continue;
      bl.age += dt;
      if (bl.age >= bl.duration) bl.active = false;
    }

    for (let i = 0; i < MAX_STAR_LINKS; i++) {
      const sl = this.starLinks[i];
      if (!sl.active) continue;
      sl.life -= dt;
      if (sl.life <= 0) sl.active = false;
    }

    // 12. Flush queued kill/thunder/AoE cascades iteratively, then decay VFX
    this.flushPendingRipples(horde, cb);
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }
  }
}
