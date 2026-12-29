import { SpatialGrid } from "../core/SpatialGrid";
import { ARENA_RADIUS } from "../data/realmsData";
import { getArenaRadiusAtAngle } from "../data/stagesData";
import type { DamageSourceId, HitStreakVfx, MonsterKind, MonsterSlot, ParticleSlot, SchoolId, SpiritOrb } from "../types";

export const MAX_MONSTERS = 1600;
export const MAX_ORBS = 900;
export const MAX_PARTICLES = 1400;
export const MAX_HIT_STREAKS = 64;

const SCHOOL_RGB: Record<SchoolId, [number, number, number]> = {
  sword: [0.17, 0.48, 0.47],
  array: [0.77, 0.61, 0.15],
  thunder: [0.46, 0.36, 0.68],
  fire: [0.78, 0.24, 0.17],
};

export interface KillCallbackPayload {
  x: number;
  z: number;
  kind: MonsterKind;
  school: SchoolId;
  xpValue: number;
  isElite: boolean;
}

export class HordeManager {
  readonly monsters: MonsterSlot[] = [];
  readonly orbs: SpiritOrb[] = [];
  readonly particles: ParticleSlot[] = [];
  readonly hitStreaks: HitStreakVfx[] = [];
  readonly grid = new SpatialGrid(2.5);

  activeCount = 0;
  totalKills = 0;
  bisectedKills = 0;
  stageRimStyle: 0 | 1 | 2 | 3 = 0;
  critRate = 0.06;
  critMult = 1.55;
  schoolDmgMult: Record<SchoolId, number> = { sword: 1, array: 1, thunder: 1, fire: 1 };
  onHitFeedback?: (school: SchoolId, isHeavy: boolean, isCounter: boolean) => void;
  onDamageRecorded?: (source: DamageSourceId, dealtDamage: number, killed: boolean, isCounter: boolean) => void;
  onCombatPopup?: (
    x: number,
    y: number,
    z: number,
    amount: number,
    school: SchoolId,
    isHeavy: boolean,
    isCounter: boolean,
    tag?: string
  ) => void;
  onEnemyShoot?: (x: number, z: number, angle: number, speed: number, damage: number, color: string) => void;

  private searchCursor = 0;
  private orbCursor = 0;
  private particleCursor = 0;
  private streakCursor = 0;
  private _animClock = 0;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private readonly queryBuf: number[] = [];

  obstacleResolver: ((x: number, z: number, radius: number) => { x: number; z: number }) | null = null;

  get animClock(): number {
    return this._animClock;
  }

  constructor() {
    for (let i = 0; i < MAX_MONSTERS; i++) {
      this.monsters.push({
        active: false,
        kind: "crow",
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        hp: 0,
        maxHp: 1,
        speed: 3,
        radius: 0.65,
        damage: 8,
        xpValue: 2,
        hitFlash: 0,
        staggerTimer: 0,
        hitTiltX: 0,
        aiTimer: 1.5,
        lungeState: "none",
        lungeDirX: 0,
        lungeDirZ: 0,
        dissolve: 0,
        bisect: false,
        killAngle: 0,
        deathColorR: 0.17,
        deathColorG: 0.48,
        deathColorB: 0.47,
        thunderMarks: 0,
        thunderDecay: 0,
        burnTimer: 0,
        burnDps: 0,
        burnSource: "fire_furnace",
        slowFactor: 0,
        slowTimer: 0,
        talismanTimer: 0,
        talismanDmg: 0,
        seed: Math.random() * 100,
        scale: 1,
        facing: 1,
      });
    }

    for (let i = 0; i < MAX_ORBS; i++) {
      this.orbs.push({
        active: false,
        x: 0,
        z: 0,
        y: 0.4,
        vx: 0,
        vz: 0,
        value: 1,
        healAmount: 0,
        magnetized: false,
        age: 0,
      });
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.25,
        life: 0,
        maxLife: 1,
        r: 0.1,
        g: 0.1,
        b: 0.1,
        additive: false,
      });
    }

    for (let i = 0; i < MAX_HIT_STREAKS; i++) {
      this.hitStreaks.push({
        active: false,
        x: 0,
        y: 0.8,
        z: 0,
        angle: 0,
        length: 1.8,
        width: 0.24,
        life: 0,
        maxLife: 0.14,
        r: 0.94,
        g: 0.92,
        b: 0.84,
      });
    }
  }

  reset(): void {
    for (let i = 0; i < MAX_MONSTERS; i++) this.monsters[i].active = false;
    for (let i = 0; i < MAX_ORBS; i++) this.orbs[i].active = false;
    for (let i = 0; i < MAX_PARTICLES; i++) this.particles[i].active = false;
    for (let i = 0; i < MAX_HIT_STREAKS; i++) this.hitStreaks[i].active = false;
    this.grid.clear();
    this.activeCount = 0;
    this.totalKills = 0;
    this.bisectedKills = 0;
    this._animClock = 0;
  }

  getActiveStreakCount(): number {
    let c = 0;
    for (let i = 0; i < MAX_HIT_STREAKS; i++) {
      if (this.hitStreaks[i].active) c += 1;
    }
    return c;
  }

  spawnMonster(kind: MonsterKind, x: number, z: number, hpMult = 1, dmgMult = 1): number {
    let idx = -1;
    for (let step = 0; step < MAX_MONSTERS; step++) {
      const candidate = (this.searchCursor + step) % MAX_MONSTERS;
      if (!this.monsters[candidate].active) {
        idx = candidate;
        this.searchCursor = (candidate + 1) % MAX_MONSTERS;
        break;
      }
    }
    if (idx === -1) return -1;

    const m = this.monsters[idx];
    m.active = true;
    m.kind = kind;
    m.x = x;
    m.z = z;
    m.vx = 0;
    m.vz = 0;
    m.hitFlash = 0;
    m.staggerTimer = 0;
    m.hitTiltX = 0;
    m.aiTimer = 1.2 + Math.random() * 1.4;
    m.lungeState = "none";
    m.lungeDirX = 0;
    m.lungeDirZ = 0;
    m.dissolve = 0;
    m.bisect = false;
    m.killAngle = 0;
    m.thunderMarks = 0;
    m.thunderDecay = 0;
    m.burnTimer = 0;
    m.burnDps = 0;
    m.burnSource = "fire_furnace";
    m.slowFactor = 0;
    m.slowTimer = 0;
    m.talismanTimer = 0;
    m.talismanDmg = 0;
    m.seed = Math.random() * 100;

    if (kind === "crow") {
      m.maxHp = 22 * hpMult;
      m.speed = 3.25 + Math.random() * 0.45;
      m.radius = 0.6;
      m.damage = 7 * dmgMult;
      m.xpValue = 3;
      m.scale = 1.65 + Math.random() * 0.25;
    } else if (kind === "ink_archer") {
      m.maxHp = 32 * hpMult;
      m.speed = 2.95 + Math.random() * 0.35;
      m.radius = 0.72;
      m.damage = 12 * dmgMult;
      m.xpValue = 6;
      m.scale = 2.68;
    } else if (kind === "wolf") {
      m.maxHp = 42 * hpMult;
      m.speed = 4.15 + Math.random() * 0.45;
      m.radius = 0.72;
      m.damage = 11 * dmgMult;
      m.xpValue = 5;
      m.scale = 2.0 + Math.random() * 0.25;
    } else if (kind === "lunge_wolf") {
      m.maxHp = 68 * hpMult;
      m.speed = 3.9 + Math.random() * 0.35;
      m.radius = 0.8;
      m.damage = 16 * dmgMult;
      m.xpValue = 9;
      m.scale = 2.35;
    } else if (kind === "golem") {
      m.maxHp = 135 * hpMult;
      m.speed = 2.05;
      m.radius = 1.05;
      m.damage = 18 * dmgMult;
      m.xpValue = 11;
      m.scale = 3.05;
    } else if (kind === "ember_imp") {
      m.maxHp = 38 * hpMult;
      m.speed = 4.65;
      m.radius = 0.72;
      m.damage = 14 * dmgMult;
      m.xpValue = 7;
      m.scale = 2.38;
    } else if (kind === "sword_wraith") {
      m.maxHp = 86 * hpMult;
      m.speed = 3.55;
      m.radius = 0.82;
      m.damage = 17 * dmgMult;
      m.xpValue = 10;
      m.scale = 2.55;
    } else if (kind === "bamboo_mantis") {
      m.maxHp = 54 * hpMult;
      m.speed = 4.85;
      m.radius = 0.74;
      m.damage = 14 * dmgMult;
      m.xpValue = 8;
      m.scale = 2.25;
    } else if (kind === "frost_toad") {
      m.maxHp = 112 * hpMult;
      m.speed = 2.55;
      m.radius = 0.96;
      m.damage = 16 * dmgMult;
      m.xpValue = 11;
      m.scale = 2.55;
    } else if (kind === "shield_guard") {
      m.maxHp = 195 * hpMult;
      m.speed = 2.15;
      m.radius = 1.12;
      m.damage = 19 * dmgMult;
      m.xpValue = 15;
      m.scale = 3.55;
    } else if (kind === "banner_monk") {
      m.maxHp = 290 * hpMult;
      m.speed = 2.2;
      m.radius = 1.15;
      m.damage = 20 * dmgMult;
      m.xpValue = 24;
      m.scale = 3.35;
    } else if (kind === "elite_warden") {
      m.maxHp = 540 * hpMult;
      m.speed = 2.45;
      m.radius = 1.45;
      m.damage = 24 * dmgMult;
      m.xpValue = 40;
      m.scale = 4.1;
    } else {
      m.maxHp = 220 * hpMult;
      m.speed = 3.6;
      m.radius = 0.9;
      m.damage = 16 * dmgMult;
      m.xpValue = 16;
      m.scale = 2.5;
    }
    m.hp = m.maxHp;
    this.grid.insert(idx, x, z);
    return idx;
  }

  spawnOrb(x: number, z: number, value: number, healAmount = 0): void {
    const o = this.orbs[this.orbCursor];
    this.orbCursor = (this.orbCursor + 1) % MAX_ORBS;
    o.active = true;
    o.x = x + (Math.random() - 0.5) * 0.45;
    o.z = z + (Math.random() - 0.5) * 0.45;
    o.y = 0.45;
    o.vx = (Math.random() - 0.5) * 2.2;
    o.vz = (Math.random() - 0.5) * 2.2;
    o.value = value;
    o.healAmount = healAmount;
    o.magnetized = false;
    o.age = 0;
  }

  spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    r: number,
    g: number,
    b: number,
    speed = 4.2,
    size = 0.28,
    additive = false
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y + Math.random() * 0.4;
      p.z = z;
      p.vx = Math.cos(a) * spd;
      p.vy = 1.2 + Math.random() * 2.8;
      p.vz = Math.sin(a) * spd;
      p.size = size * (0.65 + Math.random() * 0.75);
      p.maxLife = 0.35 + Math.random() * 0.45;
      p.life = p.maxLife;
      p.r = r;
      p.g = g;
      p.b = b;
      p.additive = additive;
    }
  }

  spawnDirectionalBurst(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count: number,
    r: number,
    g: number,
    b: number,
    speed = 6.2,
    size = 0.24,
    additive = false
  ): void {
    const baseAngle = Math.atan2(dirZ, dirX);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = baseAngle + (Math.random() - 0.5) * 1.1;
      const spd = speed * (0.55 + Math.random() * 0.65);
      p.active = true;
      p.x = x;
      p.y = y + (Math.random() - 0.5) * 0.25;
      p.z = z;
      p.vx = Math.cos(a) * spd;
      p.vy = 1.6 + Math.random() * 2.5;
      p.vz = Math.sin(a) * spd;
      p.size = size * (0.65 + Math.random() * 0.7);
      p.maxLife = 0.22 + Math.random() * 0.26;
      p.life = p.maxLife;
      p.r = r;
      p.g = g;
      p.b = b;
      p.additive = additive;
    }
  }

  spawnHitStreak(
    x: number,
    y: number,
    z: number,
    angle: number,
    length: number,
    width: number,
    school: SchoolId,
    isHeavy = false
  ): void {
    const st = this.hitStreaks[this.streakCursor];
    this.streakCursor = (this.streakCursor + 1) % MAX_HIT_STREAKS;
    const [r, g, b] = SCHOOL_RGB[school];
    st.active = true;
    st.x = x;
    st.y = y;
    st.z = z;
    st.angle = angle + (Math.random() - 0.5) * 0.42;
    st.length = length * (isHeavy ? 1.55 : 1.32);
    st.width = width * (isHeavy ? 1.52 : 1.4);
    st.maxLife = isHeavy ? 0.28 : 0.22;
    st.life = st.maxLife;
    if (isHeavy) {
      st.r = 0.94;
      st.g = 0.74;
      st.b = 0.32;
    } else {
      st.r = Math.min(1, r * 0.85 + 0.12);
      st.g = Math.min(1, g * 0.85 + 0.12);
      st.b = Math.min(1, b * 0.85 + 0.1);
    }
  }

  damageMonster(
    index: number,
    amount: number,
    school: SchoolId,
    knockX: number,
    knockZ: number,
    onKill: (payload: KillCallbackPayload) => void,
    triggerFlash = true,
    source: DamageSourceId = "unsheathe_cleave"
  ): boolean {
    const m = this.monsters[index];
    if (!m || !m.active || m.dissolve > 0) return false;

    let finalAmount = amount * (this.schoolDmgMult[school] ?? 1);
    let isCounter = false;

    if (triggerFlash) {
      let kx = knockX;
      let kz = knockZ;
      if (kx === 0 && kz === 0) {
        const dx = m.x - this.lastPlayerX;
        const dz = m.z - this.lastPlayerZ;
        const d = Math.hypot(dx, dz) || 1;
        kx = (dx / d) * 3.4;
        kz = (dz / d) * 3.4;
      }

      // Counter-hit (破招) against telegraphing lunge wolf or sword wraith!
      if (m.lungeState === "telegraph") {
        isCounter = true;
        finalAmount *= 2.0;
        m.lungeState = "none";
        m.aiTimer = 2.4;
        kx *= 1.8;
        kz *= 1.8;
      }

      // Bronze shield guard mitigates light non-thunder frontal pokes by 40%
      if (m.kind === "shield_guard" && school !== "thunder" && finalAmount < 90 && !isCounter) {
        finalAmount *= 0.6;
      }

      const isHeavy =
        m.kind === "golem" ||
        m.kind === "shield_guard" ||
        m.kind === "elite_warden" ||
        m.kind === "banner_monk";
      const resist =
        m.kind === "elite_warden"
          ? 0.22
          : m.kind === "shield_guard"
            ? 0.25
            : m.kind === "golem" || m.kind === "banner_monk"
              ? 0.44
              : m.kind === "sword_wraith"
                ? 0.62
                : 1.0;

      m.hitFlash = 1.0;
      m.staggerTimer = Math.max(
        m.staggerTimer,
        m.kind === "elite_warden" ? 0.055 : isHeavy ? 0.095 : 0.145
      );
      m.vx += kx * resist * 1.45;
      m.vz += kz * resist * 1.45;
      m.hitTiltX = Math.max(-1, Math.min(1, kx * 0.3));

      const kLen = Math.hypot(kx, kz) || 1;
      const dirX = kx / kLen;
      const dirZ = kz / kLen;
      const streakAngle = Math.atan2(dirZ, dirX);
      this.spawnHitStreak(
        m.x,
        0.72 + m.scale * 0.22,
        m.z,
        streakAngle,
        isCounter ? 2.8 : 1.85,
        isCounter ? 0.34 : 0.22,
        school,
        isHeavy || isCounter
      );

      // Non-lethal directional ink droplets & armor sparks (knife-cuts-bamboo feedback!)
      const [r, g, b] = SCHOOL_RGB[school];
      this.spawnDirectionalBurst(m.x, 0.72, m.z, dirX, dirZ, 5, 0.05, 0.06, 0.08, 6.6, 0.36, false);
      this.spawnDirectionalBurst(
        m.x,
        0.8,
        m.z,
        dirX,
        dirZ,
        2,
        isHeavy ? 0.94 : r * 1.15,
        isHeavy ? 0.78 : g * 1.15,
        isHeavy ? 0.38 : b * 1.15,
        7.2,
        0.24,
        true
      );
      this.onHitFeedback?.(school, isHeavy, isCounter);
    }

    const isCrit =
      triggerFlash && !isCounter && this.critRate > 0 && Math.random() < this.critRate;
    if (isCrit) {
      finalAmount *= this.critMult;
    }

    const dealt = Math.max(0, Math.min(m.hp, finalAmount));
    const killed = m.hp - finalAmount <= 0;
    const isHeavyPopup =
      isCounter || isCrit || source === "unsheathe_cleave" || finalAmount >= m.maxHp * 0.45;
    const popupTag = isCounter
      ? "破招"
      : isCrit
        ? "暴击"
        : source === "unsheathe_cleave" && finalAmount >= m.maxHp * 0.35
          ? "惊鸿"
          : source === "divine_thunder_edict" || source === "thunder_prison"
            ? "雷爆"
            : undefined;
    if (finalAmount >= 1 && this.onCombatPopup && (triggerFlash || isHeavyPopup || dealt >= 12)) {
      this.onCombatPopup(
        m.x,
        0.95 + m.scale * 0.24,
        m.z,
        finalAmount,
        school,
        isHeavyPopup,
        isCounter,
        popupTag
      );
    }
    this.onDamageRecorded?.(source, dealt, killed, isCounter);
    m.hp -= finalAmount;

    if (killed) {
      const [r, g, b] = SCHOOL_RGB[school];
      m.hp = 0;
      m.dissolve = 0.01;
      if (
        triggerFlash &&
        (school === "sword" ||
          source === "unsheathe_cleave" ||
          isCounter ||
          finalAmount >= m.maxHp * 0.5)
      ) {
        m.bisect = true;
        const sign = Math.random() < 0.5 ? 1 : -1;
        m.killAngle = sign * (0.22 + Math.random() * 0.83);
        this.bisectedKills += 1;
      } else {
        m.bisect = false;
        m.killAngle = 0;
      }
      m.deathColorR = r;
      m.deathColorG = g;
      m.deathColorB = b;
      this.totalKills += 1;
      this.spawnBurst(m.x, 0.7, m.z, 8, 0.08, 0.1, 0.12, 4.2, 0.32, false);
      this.spawnBurst(m.x, 0.85, m.z, 4, r * 1.35, g * 1.35, b * 1.35, 5.0, 0.25, true);
      onKill({
        x: m.x,
        z: m.z,
        kind: m.kind,
        school,
        xpValue: m.xpValue,
        isElite: m.kind === "elite_warden" || m.kind === "banner_monk",
      });
      return true;
    }
    return false;
  }

  clearAllNear(
    x: number,
    z: number,
    radius: number,
    onKill: (payload: KillCallbackPayload) => void
  ): void {
    const rSq = radius * radius;
    for (let i = 0; i < MAX_MONSTERS; i++) {
      const m = this.monsters[i];
      if (!m.active || m.dissolve > 0) continue;
      const dx = m.x - x;
      const dz = m.z - z;
      if (dx * dx + dz * dz <= rSq) {
        this.damageMonster(i, 99999, "sword", dx * 2, dz * 2, onKill, true, "realm_zone");
      }
    }
  }

  updateParticlesAndStreaks(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vz *= Math.pow(0.18, dt);
      p.vy -= 4.2 * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.25;
      }
    }

    for (let i = 0; i < MAX_HIT_STREAKS; i++) {
      const st = this.hitStreaks[i];
      if (!st.active) continue;
      st.life -= dt;
      if (st.life <= 0) {
        st.active = false;
      }
    }
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    meditating: boolean,
    meditationRadius: number,
    magnetRadius: number,
    onPlayerHit: (damage: number) => void,
    onOrbCollected: (value: number, healAmount: number) => void,
    onKill: (payload: KillCallbackPayload) => void,
    onTalismanBlast: (x: number, z: number, dmg: number) => void,
    onPaintSplatter: (x: number, z: number, radius: number, color: string) => void
  ): void {
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this._animClock += dt;

    // 1. Rebuild spatial hash grid & collect active banner_monk positions
    this.grid.clear();
    const bannerBuffCoords: Array<{ x: number; z: number }> = [];
    let living = 0;
    for (let i = 0; i < MAX_MONSTERS; i++) {
      const m = this.monsters[i];
      if (!m.active) continue;
      if (m.dissolve > 0) {
        m.dissolve += dt * 2.35;
        if (m.dissolve >= 1.0) m.active = false;
        continue;
      }
      living += 1;
      this.grid.insert(i, m.x, m.z);
      if (m.kind === "banner_monk") bannerBuffCoords.push({ x: m.x, z: m.z });
    }
    this.activeCount = living;

    const medRSq = meditationRadius * meditationRadius;

    // 2. Update living monsters with stagger freeze, archetypes & separation
    for (let i = 0; i < MAX_MONSTERS; i++) {
      const m = this.monsters[i];
      if (!m.active || m.dissolve > 0) continue;

      m.hitFlash = Math.max(0, m.hitFlash - dt * 5.2);
      m.hitTiltX *= Math.pow(0.02, dt);
      if (m.slowTimer > 0) {
        m.slowTimer -= dt;
        if (m.slowTimer <= 0) m.slowFactor = 0;
      }
      if (m.thunderDecay > 0) {
        m.thunderDecay -= dt;
        if (m.thunderDecay <= 0) m.thunderMarks = 0;
      }
      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        this.damageMonster(i, m.burnDps * dt, "fire", 0, 0, onKill, false, m.burnSource ?? "fire_furnace");
        if (m.dissolve > 0) continue;
      }
      if (m.talismanTimer > 0) {
        m.talismanTimer -= dt;
        if (m.talismanTimer <= 0) {
          onTalismanBlast(m.x, m.z, m.talismanDmg);
          if (m.dissolve > 0) continue;
        }
      }

      const dx = playerX - m.x;
      const dz = playerZ - m.z;
      const distSq = dx * dx + dz * dz;
      const dist = Math.sqrt(distSq) || 0.001;

      // Hit-stagger freeze: slide back crisply under knockback impulse, cancel pending lunge & pause chasing!
      if (m.staggerTimer > 0) {
        m.staggerTimer -= dt;
        if (m.lungeState === "lunging") m.lungeState = "none";
        const fric = Math.pow(0.03, dt);
        m.vx *= fric;
        m.vz *= fric;
        m.x += m.vx * dt;
        m.z += m.vz * dt;
        const rr = Math.hypot(m.x, m.z);
        const maxR = getArenaRadiusAtAngle(Math.atan2(m.z, m.x), this.stageRimStyle, ARENA_RADIUS) + 1.5;
        if (rr > maxR) {
          m.x *= maxR / rr;
          m.z *= maxR / rr;
        }
        continue;
      }

      let speedMult = 1 - m.slowFactor;
      if (meditating && distSq <= medRSq) {
        speedMult = Math.min(speedMult, 0.65);
      }
      if (m.kind !== "banner_monk" && bannerBuffCoords.length > 0) {
        for (let b = 0; b < bannerBuffCoords.length; b++) {
          const bn = bannerBuffCoords[b];
          const bdx = m.x - bn.x;
          const bdz = m.z - bn.z;
          if (bdx * bdx + bdz * bdz <= 6.5 * 6.5) {
            speedMult *= 1.24;
            break;
          }
        }
      }

      // Archetype special behaviors: lunge_wolf & sword_wraith share telegraph dash + 破招 window
      if (m.kind === "lunge_wolf" || m.kind === "sword_wraith") {
        const isWraith = m.kind === "sword_wraith";
        m.aiTimer -= dt;
        if (m.lungeState === "telegraph") {
          m.vx *= 0.6;
          m.vz *= 0.6;
          if (m.aiTimer <= 0) {
            m.lungeState = "lunging";
            m.aiTimer = isWraith ? 0.28 : 0.34;
          }
          continue;
        } else if (m.lungeState === "lunging") {
          const dashSpd = isWraith ? 16.2 : 18.2;
          m.x += m.lungeDirX * dashSpd * dt;
          m.z += m.lungeDirZ * dashSpd * dt;
          const lr = Math.hypot(m.x, m.z);
          const lMaxR = getArenaRadiusAtAngle(Math.atan2(m.z, m.x), this.stageRimStyle, ARENA_RADIUS) + 1.5;
          if (lr > lMaxR) {
            m.x *= lMaxR / lr;
            m.z *= lMaxR / lr;
          }
          if (distSq <= (m.radius + 0.68) * (m.radius + 0.68)) {
            onPlayerHit(m.damage);
          }
          if (m.aiTimer <= 0) {
            m.lungeState = "none";
            m.aiTimer = (isWraith ? 2.4 : 2.6) + Math.random() * 0.8;
          }
          continue;
        } else if (dist <= (isWraith ? 6.6 : 7.2) && m.aiTimer <= 0) {
          m.lungeState = "telegraph";
          m.aiTimer = isWraith ? 0.48 : 0.55;
          m.lungeDirX = dx / dist;
          m.lungeDirZ = dz / dist;
          if (Math.abs(dx) > 0.08) m.facing = dx > 0 ? 1 : -1;
          continue;
        }
      }

      let targetSpeed = m.speed * speedMult;
      let moveDirX = dx / dist;
      let moveDirZ = dz / dist;

      if (m.kind === "bamboo_mantis" && dist > 2.2) {
        // Serpentine predator weave flanking through bamboo mist
        const weave = Math.sin(this._animClock * 5.4 + m.seed) * 0.62;
        moveDirX += (-dz / dist) * weave;
        moveDirZ += (dx / dist) * weave;
        const ml = Math.hypot(moveDirX, moveDirZ) || 1;
        moveDirX /= ml;
        moveDirZ /= ml;
      } else if (m.kind === "frost_toad") {
        // Rhythmic hopping gait + periodic glacial spit orb
        targetSpeed *= 0.22 + 1.45 * Math.max(0, Math.sin(this._animClock * 4.2 + m.seed));
        m.aiTimer -= dt;
        if (m.aiTimer <= 0 && dist <= 15.0) {
          m.aiTimer = 3.3 + Math.random() * 0.7;
          this.onEnemyShoot?.(m.x, m.z, Math.atan2(dz, dx), 8.4, m.damage, "#5CA4CE");
        }
      } else if (m.kind === "ink_archer") {
        m.aiTimer -= dt;
        if (dist < 8.5) {
          moveDirX = -dx / dist;
          moveDirZ = -dz / dist;
          targetSpeed *= 0.55;
        } else if (dist <= 13.0) {
          // Gentle circling strafe
          moveDirX = -dz / dist;
          moveDirZ = dx / dist;
          targetSpeed *= 0.45;
        }
        if (m.aiTimer <= 0 && dist <= 16.5) {
          m.aiTimer = 2.4 + Math.random() * 0.7;
          this.onEnemyShoot?.(m.x, m.z, Math.atan2(dz, dx), 9.4, m.damage, "#7A5EC4");
        }
      }

      // Soft separation using spatial hash
      let sepX = 0;
      let sepZ = 0;
      const neighbors = this.grid.queryRadius(m.x, m.z, m.radius * 2.1, this.queryBuf);
      const maxChecks = Math.min(neighbors.length, 10);
      for (let k = 0; k < maxChecks; k++) {
        const j = neighbors[k];
        if (j === i) continue;
        const o = this.monsters[j];
        const sx = m.x - o.x;
        const sz = m.z - o.z;
        const sdSq = sx * sx + sz * sz;
        const minD = m.radius + o.radius;
        if (sdSq > 0.0001 && sdSq < minD * minD) {
          const sd = Math.sqrt(sdSq);
          const push = (minD - sd) / minD;
          sepX += (sx / sd) * push * 3.8;
          sepZ += (sz / sd) * push * 3.8;
        }
      }

      const desiredVx = moveDirX * targetSpeed + sepX;
      const desiredVz = moveDirZ * targetSpeed + sepZ;
      const blend = Math.min(1, dt * 6.5);
      m.vx += (desiredVx - m.vx) * blend;
      m.vz += (desiredVz - m.vz) * blend;

      m.x += m.vx * dt;
      m.z += m.vz * dt;
      if (this.obstacleResolver) {
        const res = this.obstacleResolver(m.x, m.z, m.radius);
        m.x = res.x;
        m.z = res.z;
      }
      if (Math.abs(dx) > 0.08) m.facing = dx > 0 ? 1 : -1;

      const rr = Math.hypot(m.x, m.z);
      const maxR = getArenaRadiusAtAngle(Math.atan2(m.z, m.x), this.stageRimStyle, ARENA_RADIUS) + 1.5;
      if (rr > maxR) {
        m.x *= maxR / rr;
        m.z *= maxR / rr;
      }

      const touchR = m.radius + 0.62;
      if (distSq <= touchR * touchR) {
        onPlayerHit(m.damage);
        if (m.kind !== "elite_warden" && m.kind !== "banner_monk" && m.kind !== "shield_guard") {
          m.vx -= (dx / dist) * 5.2;
          m.vz -= (dz / dist) * 5.2;
        }
      }
    }

    void onPaintSplatter;

    // 3. Update spirit orbs with spiral inward pull when magnetized
    const magRSq = magnetRadius * magnetRadius;
    for (let i = 0; i < MAX_ORBS; i++) {
      const o = this.orbs[i];
      if (!o.active) continue;
      o.age += dt;
      const dx = playerX - o.x;
      const dz = playerZ - o.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= magRSq) o.magnetized = true;

      if (o.magnetized) {
        const d = Math.sqrt(dSq) || 0.001;
        const pull = meditating ? 20.5 : 15.5;
        const tx = -dz / d;
        const tz = dx / d;
        const spiral = Math.min(1, d / 4.0) * 3.4;
        o.vx = (dx / d) * pull + tx * spiral;
        o.vz = (dz / d) * pull + tz * spiral;
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        if (d < 1.05) {
          o.active = false;
          onOrbCollected(o.value, o.healAmount);
        }
      } else {
        o.vx *= Math.pow(0.05, dt);
        o.vz *= Math.pow(0.05, dt);
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        if (o.age > 35) o.active = false;
      }
      o.y = 0.48 + Math.sin(o.age * 4.0 + i) * 0.14;
    }

    // 4. Particles & directional hit streaks
    this.updateParticlesAndStreaks(dt);
  }
}
