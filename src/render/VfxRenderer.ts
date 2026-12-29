import * as THREE from "three";
import {
  MAX_BLOOM_LOTUS,
  MAX_METEORS,
  MAX_SKY_SWORDS,
  type DivineArtsSystem,
} from "../combat/DivineArtsSystem";
import { MAX_GROUND_LOOT } from "../combat/LootAndTreasureSystem";
import { MAX_HIT_STREAKS, MAX_MONSTERS, MAX_PARTICLES } from "../combat/HordeManager";
import type { HordeManager } from "../combat/HordeManager";
import type { PlayerController } from "../combat/PlayerController";
import type { RealmDirector } from "../combat/RealmDirector";
import { uploadInstancePrefix } from "./gpuUpload";
import { EQUIP_RARITY_META, rarityRank } from "../data/rpgData";
import type { GroundLootSlot, HazardCircle, StageZone } from "../types";
import {
  ANCIENT_SWORD_FRAG,
  ANCIENT_SWORD_VERT,
  ARRAY_LINK_FRAG,
  ARRAY_LINK_VERT,
  BOLT_RIBBON_FRAG,
  BOLT_RIBBON_VERT,
  ENEMY_ORB_FRAG,
  HAZARD_FRAG,
  HIT_STREAK_FRAG,
  HIT_STREAK_VERT,
  LOOT_PILLAR_FRAG,
  LOOT_PILLAR_VERT,
  LOTUS_BLOOM_FRAG,
  LOTUS_BLOOM_VERT,
  LUNGE_LINE_FRAG,
  LUNGE_LINE_VERT,
  METEOR_FRAG,
  METEOR_VERT,
  MONSTER_TAG_FRAG,
  MONSTER_TAG_VERT,
  PLAYER_PROJ_FRAG,
  PLAYER_PROJ_VERT,
  RIBBON_TRAIL_FRAG,
  RIBBON_TRAIL_VERT,
  SLASH_FRAG,
  SLASH_VERT,
  SOFT_DISC_FRAG,
  SOFT_DISC_VERT,
  TAIJI_FRAG,
  TAIJI_VERT,
  TWIN_ORBIT_FRAG,
  WEAPON_ARTIFACT_FRAG,
  WEAPON_ARTIFACT_VERT,
} from "./shaders/inkShaders";

const MAX_PLAYER_PROJ = 120;
const MAX_BLOOM_INST = MAX_BLOOM_LOTUS + 8;
const MAX_MONSTER_TAGS = 160;
const MAX_ARRAY_LINKS = 48;
const MAX_BOLTS = 28;
const BOLT_VERTS = 11 * 6;
const MAX_ORBIT_SWORDS = 8;
const RIBBON_SEGS = 17;

function zoneMotif(kind: StageZone["kind"]): number {
  if (kind === "taiji_spring" || kind === "blood_fountain") return 1;
  if (kind === "bamboo_vortex" || kind === "cloud_conduit") return 2;
  if (kind === "sword_stele" || kind === "abyss_obelisk" || kind === "thunder_pillar") return 3;
  if (kind === "frost_lotus" || kind === "celestial_lotus") return 4;
  if (kind === "lava_geyser") return 5;
  if (kind === "star_nexus" || kind === "chaos_eye") return 7;
  return 7;
}

function hazardMotif(kind: HazardCircle["kind"]): number {
  if (kind === "fire_pool" || kind === "frost_nova") return 5;
  if (kind === "thunder_pond") return 6;
  if (kind === "qimen_pull" || kind === "array_pillar") return 7;
  return 0;
}

function projKindId(kind: string): number {
  if (kind === "sword_arc") return 0;
  if (kind === "willow_wheel") return 1;
  if (kind === "thunder_bolt_shot") return 2;
  if (kind === "lotus_blade") return 3;
  if (kind === "fire_orb_toss") return 4;
  return 5;
}

export interface VfxTexturePack {
  ancientSword: THREE.Texture;
  brushSlash: THREE.Texture;
}

/**
 * 3D Crossed-Plane Gongbi-Shuimo Ancient Sword geometry:
 * Tip at y = 0, ornate dragon crossguard near y = 1.92, ring pommel at y = 2.75.
 * Uses u in [0.33, 0.67] matching the slender centered sword aspect ratio inside 512x512.
 */
function createAncientSwordGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number]
  ) => {
    pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
  };
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    u0: number,
    u1: number
  ) => {
    pushTri(a, b, c, [u0, 0], [u1, 0], [u1, 1]);
    pushTri(a, c, d, [u0, 0], [u1, 1], [u0, 1]);
  };

  const h = 2.75;
  const hx = 0.468;
  const hz = 0.44;
  const u0 = 0.33;
  const u1 = 0.67;

  // Primary XY sword plane (faces top-down camera when orbiting, broad face when falling)
  pushQuad([-hx, 0, 0], [hx, 0, 0], [hx, h, 0], [-hx, h, 0], u0, u1);
  // Orthogonal ZY sword plane (gives genuine 3D blade depth from every yaw angle)
  pushQuad([0, 0, -hz], [0, 0, hz], [0, h, hz], [0, h, -hz], u0, u1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Dual-layer cupped 3D lotus flower geometry so blossoms read volumetrically from a 40° camera.
 */
function createDoubleLotusGeometry(): THREE.BufferGeometry {
  const mkDish = (size: number, yBase: number, cup: number, rotY: number) => {
    const p = new THREE.PlaneGeometry(size, size, 4, 4);
    p.rotateX(-Math.PI / 2);
    if (rotY !== 0) p.rotateY(rotY);
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const rNorm = Math.min(1, Math.hypot(x, z) / (size * 0.5));
      pos.setY(i, yBase + rNorm * rNorm * cup);
    }
    return p.toNonIndexed();
  };
  const outer = mkDish(2.0, 0.0, 0.18, 0);
  const inner = mkDish(1.56, 0.12, 0.24, Math.PI / 8);

  const p0 = outer.attributes.position.array as Float32Array;
  const p1 = inner.attributes.position.array as Float32Array;
  const uv0 = outer.attributes.uv.array as Float32Array;
  const uv1 = inner.attributes.uv.array as Float32Array;

  const posAll = new Float32Array(p0.length + p1.length);
  posAll.set(p0, 0);
  posAll.set(p1, p0.length);
  const uvAll = new Float32Array(uv0.length + uv1.length);
  uvAll.set(uv0, 0);
  uvAll.set(uv1, uv0.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(posAll, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvAll, 2));
  outer.dispose();
  inner.dispose();
  return geo;
}

export class VfxRenderer {
  private readonly taijiLowerMat: THREE.ShaderMaterial;
  private readonly taijiUpperMat: THREE.ShaderMaterial;
  private readonly taijiLower: THREE.Mesh;
  private readonly taijiUpper: THREE.Mesh;
  private readonly flightSwordMesh: THREE.Mesh;

  private readonly orbitSwordInst: THREE.InstancedMesh;
  private readonly orbitSwordMetas: Float32Array;
  private readonly orbitSwordTints: Float32Array;
  private readonly orbitSwordMetaAttr: THREE.InstancedBufferAttribute;
  private readonly orbitSwordTintAttr: THREE.InstancedBufferAttribute;
  private readonly orbitSwordMat: THREE.ShaderMaterial;

  private readonly artifactMeshes: THREE.Mesh[] = [];
  private readonly artifactMats: THREE.ShaderMaterial[] = [];
  private readonly ribbonMeshes: THREE.Mesh[] = [];
  private readonly ribbonMats: THREE.ShaderMaterial[] = [];

  private readonly slashPool: THREE.Mesh[] = [];
  private readonly hazardPool: THREE.Mesh[] = [];
  private readonly bannerInst: THREE.InstancedMesh;
  private readonly boltMesh: THREE.Mesh;
  private readonly boltMat: THREE.ShaderMaterial;
  private readonly boltPoints: Array<{ x: number; y: number; z: number }> = Array.from(
    { length: 12 },
    () => ({ x: 0, y: 0, z: 0 })
  );
  private readonly lungePool: THREE.Mesh[] = [];
  private readonly pillarPool: THREE.Mesh[] = [];
  private readonly encounterBeacon: THREE.Mesh;

  private readonly playerProjMesh: THREE.InstancedMesh;
  private readonly playerProjMat: THREE.ShaderMaterial;
  private readonly projMetas: Float32Array;
  private readonly projTints: Float32Array;
  private readonly projMetaAttr: THREE.InstancedBufferAttribute;
  private readonly projTintAttr: THREE.InstancedBufferAttribute;

  private readonly skySwordMesh: THREE.InstancedMesh;
  private readonly skySwordMat: THREE.ShaderMaterial;
  private readonly skySwordMetas: Float32Array;
  private readonly skySwordTints: Float32Array;
  private readonly skySwordMetaAttr: THREE.InstancedBufferAttribute;
  private readonly skySwordTintAttr: THREE.InstancedBufferAttribute;

  private readonly meteorMesh: THREE.InstancedMesh;
  private readonly meteorMat: THREE.ShaderMaterial;
  private readonly meteorMetas: Float32Array;
  private readonly meteorTints: Float32Array;
  private readonly meteorMetaAttr: THREE.InstancedBufferAttribute;
  private readonly meteorTintAttr: THREE.InstancedBufferAttribute;

  private readonly bloomLotusMesh: THREE.InstancedMesh;
  private readonly bloomLotusMat: THREE.ShaderMaterial;
  private readonly lotusMetas: Float32Array;
  private readonly lotusTints: Float32Array;
  private readonly lotusMetaAttr: THREE.InstancedBufferAttribute;
  private readonly lotusTintAttr: THREE.InstancedBufferAttribute;

  private readonly monsterTagMesh: THREE.InstancedMesh;
  private readonly monsterTagMat: THREE.ShaderMaterial;
  private readonly tagMetas: Float32Array;
  private readonly tagTints: Float32Array;
  private readonly tagMetaAttr: THREE.InstancedBufferAttribute;
  private readonly tagTintAttr: THREE.InstancedBufferAttribute;

  private readonly arrayLinkMesh: THREE.InstancedMesh;
  private readonly lootPillarMesh: THREE.InstancedMesh;
  private readonly lootPillarMat: THREE.ShaderMaterial;
  private readonly lootMetas: Float32Array;
  private readonly lootTints: Float32Array;
  private readonly lootMetaAttr: THREE.InstancedBufferAttribute;
  private readonly lootTintAttr: THREE.InstancedBufferAttribute;
  private readonly arrayLinkMat: THREE.ShaderMaterial;
  private readonly linkMetas: Float32Array;
  private readonly linkTints: Float32Array;
  private readonly linkMetaAttr: THREE.InstancedBufferAttribute;
  private readonly linkTintAttr: THREE.InstancedBufferAttribute;

  private readonly enemyProjMesh: THREE.InstancedMesh;
  private readonly enemyProjMat: THREE.ShaderMaterial;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleMat: THREE.ShaderMaterial;
  private readonly hitStreakMesh: THREE.InstancedMesh;
  private readonly hitStreakMat: THREE.ShaderMaterial;
  private readonly streakMetas: Float32Array;
  private readonly streakMetaAttr: THREE.InstancedBufferAttribute;

  private readonly twinRingMesh: THREE.Mesh;
  private readonly twinRingMat: THREE.ShaderMaterial;

  // Reusable zero-GC scratch objects
  private readonly partDummy = new THREE.Object3D();
  private readonly partCol = new THREE.Color();
  private readonly tmpColor = new THREE.Color();
  private readonly boltTargetCol = new THREE.Color("#EFE6C8");
  private readonly tmpMat4 = new THREE.Matrix4();
  private readonly tmpCross = new THREE.Vector3();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();

  // Cached active counts for debug telemetry
  private lastSkySwords = 0;
  private lastMeteors = 0;
  private lastBloomLotuses = 0;
  private lastMonsterTags = 0;
  private lastArrayLinks = 0;

  constructor(scene: THREE.Scene, textures: VfxTexturePack) {
    // 1. Double-layer 3D SDF Taiji + Bagua + Starry Array field
    const tGeo = new THREE.PlaneGeometry(1, 1);
    tGeo.rotateX(-Math.PI / 2);

    this.taijiLowerMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.2 },
        uIntent: { value: 0 },
        uLayer: { value: 0 },
        uStarry: { value: 0 },
        uColor: { value: new THREE.Color("#2B7A78") },
      },
      vertexShader: TAIJI_VERT,
      fragmentShader: TAIJI_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.taijiLower = new THREE.Mesh(tGeo, this.taijiLowerMat);
    this.taijiLower.position.y = 0.05;
    this.taijiLower.renderOrder = 4;
    scene.add(this.taijiLower);

    this.taijiUpperMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uIntent: { value: 0 },
        uLayer: { value: 1 },
        uStarry: { value: 0 },
        uColor: { value: new THREE.Color("#C59B27") },
      },
      vertexShader: TAIJI_VERT,
      fragmentShader: TAIJI_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.taijiUpper = new THREE.Mesh(tGeo.clone(), this.taijiUpperMat);
    this.taijiUpper.position.y = 0.24;
    this.taijiUpper.renderOrder = 5;
    scene.add(this.taijiUpper);

    // 1b. Glowing riding sword beneath cultivator feet during 御剑疾行 (0 draw calls when grounded!)
    const fsGeo = new THREE.PlaneGeometry(1.4, 4.4);
    fsGeo.rotateX(-Math.PI / 2);
    const fsMat = new THREE.MeshBasicMaterial({
      map: textures.ancientSword,
      color: new THREE.Color("#7FEAE2"),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.flightSwordMesh = new THREE.Mesh(fsGeo, fsMat);
    this.flightSwordMesh.visible = false;
    this.flightSwordMesh.renderOrder = 16;
    scene.add(this.flightSwordMesh);

    // 2. Twin orbit Yin-Yang silk ring (两仪旋灵阵)
    const trGeo = new THREE.PlaneGeometry(2, 2);
    trGeo.rotateX(-Math.PI / 2);
    this.twinRingMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: TAIJI_VERT,
      fragmentShader: TWIN_ORBIT_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.twinRingMesh = new THREE.Mesh(trGeo, this.twinRingMat);
    this.twinRingMesh.visible = false;
    this.twinRingMesh.position.y = 0.34;
    this.twinRingMesh.renderOrder = 15;
    scene.add(this.twinRingMesh);

    // 3. Orbiting Taibai 3D hand-painted ancient swords (single InstancedMesh!) + bespoke artifact quads + wide ink-silk ribbons
    const orbitSwordGeo = createAncientSwordGeometry();
    orbitSwordGeo.translate(0, -1.35, 0);
    orbitSwordGeo.rotateX(-Math.PI / 2); // Tip points toward +Z
    this.orbitSwordMetas = new Float32Array(MAX_ORBIT_SWORDS * 4);
    this.orbitSwordTints = new Float32Array(MAX_ORBIT_SWORDS * 3);
    this.orbitSwordMetaAttr = new THREE.InstancedBufferAttribute(this.orbitSwordMetas, 4);
    this.orbitSwordTintAttr = new THREE.InstancedBufferAttribute(this.orbitSwordTints, 3);
    orbitSwordGeo.setAttribute("aSwordMeta", this.orbitSwordMetaAttr);
    orbitSwordGeo.setAttribute("aTint", this.orbitSwordTintAttr);
    this.orbitSwordMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSwordTex: { value: textures.ancientSword },
      },
      vertexShader: ANCIENT_SWORD_VERT,
      fragmentShader: ANCIENT_SWORD_FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    this.orbitSwordInst = new THREE.InstancedMesh(orbitSwordGeo, this.orbitSwordMat, MAX_ORBIT_SWORDS);
    this.orbitSwordInst.frustumCulled = false;
    this.orbitSwordInst.renderOrder = 22;
    scene.add(this.orbitSwordInst);

    const artGeo = new THREE.PlaneGeometry(1.75, 1.75);
    for (let i = 0; i < MAX_ORBIT_SWORDS; i++) {
      const aMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMode: { value: 0 },
          uColor: { value: new THREE.Color("#C59B27") },
        },
        vertexShader: WEAPON_ARTIFACT_VERT,
        fragmentShader: WEAPON_ARTIFACT_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const am = new THREE.Mesh(artGeo, aMat);
      am.visible = false;
      am.renderOrder = 23;
      scene.add(am);
      this.artifactMeshes.push(am);
      this.artifactMats.push(aMat);

      // Camera-facing tapered ink-silk trail ribbon (replaces 1px THREE.Line!)
      const rGeo = new THREE.BufferGeometry();
      const uvs = new Float32Array(RIBBON_SEGS * 6 * 2);
      let ui = 0;
      for (let s = 0; s < RIBBON_SEGS; s++) {
        const y0 = s / RIBBON_SEGS;
        const y1 = (s + 1) / RIBBON_SEGS;
        uvs[ui++] = 0; uvs[ui++] = y0;
        uvs[ui++] = 1; uvs[ui++] = y0;
        uvs[ui++] = 1; uvs[ui++] = y1;
        uvs[ui++] = 0; uvs[ui++] = y0;
        uvs[ui++] = 1; uvs[ui++] = y1;
        uvs[ui++] = 0; uvs[ui++] = y1;
      }
      rGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RIBBON_SEGS * 6 * 3), 3));
      rGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      const rMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color("#42ADA8") },
          uOpacity: { value: 0.78 },
          uTime: { value: 0 },
        },
        vertexShader: RIBBON_TRAIL_VERT,
        fragmentShader: RIBBON_TRAIL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const rm = new THREE.Mesh(rGeo, rMat);
      rm.frustumCulled = false;
      rm.visible = false;
      rm.renderOrder = 21;
      scene.add(rm);
      this.ribbonMeshes.push(rm);
      this.ribbonMats.push(rMat);
    }

    // 4. Crescent sword-slash arcs pool (now with hand-painted dry-brush feibai texture!)
    const slashGeo = new THREE.PlaneGeometry(1, 1);
    slashGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uLife: { value: 1 },
          uArcSpan: { value: Math.PI },
          uIsFull: { value: 0 },
          uColor: { value: new THREE.Color("#2B7A78") },
          uBrushTex: { value: textures.brushSlash },
        },
        vertexShader: SLASH_VERT,
        fragmentShader: SLASH_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 26;
      scene.add(mesh);
      this.slashPool.push(mesh);
    }

    // 5. Hazard & stage-zone SDF rune circles pool (8 motifs)
    for (let i = 0; i < 56; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uProgress: { value: 0 },
          uTriggered: { value: 0 },
          uMotif: { value: 0 },
          uColor: { value: new THREE.Color("#7F65D8") },
        },
        vertexShader: TAIJI_VERT,
        fragmentShader: HAZARD_FRAG,
        transparent: true,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.visible = false;
      mesh.position.y = 0.08;
      mesh.renderOrder = 7;
      scene.add(mesh);
      this.hazardPool.push(mesh);
    }

    // 5b. Lunge wolf / sword wraith cinnabar telegraph lines pool
    const lungeGeo = new THREE.PlaneGeometry(1, 0.55);
    lungeGeo.translate(0.5, 0, 0);
    lungeGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uProgress: { value: 0 } },
        vertexShader: LUNGE_LINE_VERT,
        fragmentShader: LUNGE_LINE_FRAG,
        transparent: true,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(lungeGeo, mat);
      mesh.visible = false;
      mesh.position.y = 0.1;
      mesh.renderOrder = 9;
      scene.add(mesh);
      this.lungePool.push(mesh);
    }

    // 5c. Banner monk golden-cinnabar aura rings batched
    const bannerGeo = new THREE.RingGeometry(0.94, 1.0, 36);
    bannerGeo.rotateX(-Math.PI / 2);
    this.bannerInst = new THREE.InstancedMesh(
      bannerGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#B8502A"),
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      12
    );
    this.bannerInst.frustumCulled = false;
    this.bannerInst.position.y = 0.11;
    scene.add(this.bannerInst);

    // 6. Lightning bolt glowing tapered ribbons (28 slots for forks & thunder pond crackles!)
    // v7.3: all slots live in one geometry → a single draw call (drawRange).
    {
      const totalVerts = MAX_BOLTS * BOLT_VERTS;
      const geo = new THREE.BufferGeometry();
      const uvs = new Float32Array(totalVerts * 2);
      let ui = 0;
      for (let b = 0; b < MAX_BOLTS; b++) {
        for (let s = 0; s < 11; s++) {
          const y0 = s / 11;
          const y1 = (s + 1) / 11;
          uvs[ui++] = 0; uvs[ui++] = y0;
          uvs[ui++] = 1; uvs[ui++] = y0;
          uvs[ui++] = 1; uvs[ui++] = y1;
          uvs[ui++] = 0; uvs[ui++] = y0;
          uvs[ui++] = 1; uvs[ui++] = y1;
          uvs[ui++] = 0; uvs[ui++] = y1;
        }
      }
      const posAttr = new THREE.BufferAttribute(new Float32Array(totalVerts * 3), 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      const colAttr = new THREE.BufferAttribute(new Float32Array(totalVerts * 3), 3);
      colAttr.setUsage(THREE.DynamicDrawUsage);
      const opAttr = new THREE.BufferAttribute(new Float32Array(totalVerts), 1);
      opAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", posAttr);
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      geo.setAttribute("aColor", colAttr);
      geo.setAttribute("aOpacity", opAttr);
      geo.setDrawRange(0, 0);
      this.boltMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: BOLT_RIBBON_VERT,
        fragmentShader: BOLT_RIBBON_FRAG,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
      });
      this.boltMesh = new THREE.Mesh(geo, this.boltMat);
      this.boltMesh.visible = false;
      this.boltMesh.frustumCulled = false;
      this.boltMesh.renderOrder = 28;
      scene.add(this.boltMesh);
    }

    // 7. Bagua seal tall golden rune pillars + Encounter Shrine Beacon
    const pilGeo = new THREE.CylinderGeometry(0.18, 0.42, 5.2, 10, 1, true);
    pilGeo.translate(0, 2.6, 0);
    const pilMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float fade = (1.0 - smoothstep(0.0, 1.0, vUv.y)) * smoothstep(0.0, 0.14, vUv.y); float edge = 0.52 + 0.48 * sin(vUv.x * 6.28318); float rune = 0.7 + 0.3 * step(0.45, sin(vUv.y * 28.0)); gl_FragColor = vec4(1.02, 0.80, 0.30, fade * edge * rune * 0.62); }`,
    });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(pilGeo, pilMat);
      mesh.visible = false;
      mesh.renderOrder = 19;
      scene.add(mesh);
      this.pillarPool.push(mesh);
    }

    this.encounterBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.9, 6.2, 12, 1, true).translate(0, 3.1, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vUv; void main(){ float fade = (1.0 - smoothstep(0.0, 1.0, vUv.y)) * smoothstep(0.0, 0.14, vUv.y); gl_FragColor = vec4(0.92, 0.78, 0.36, fade * 0.48); }`,
      })
    );
    this.encounterBeacon.visible = false;
    scene.add(this.encounterBeacon);

    // 8. Multi-style ink-wash player projectiles (1 Draw Call, explicit attributes!)
    const pGeo = new THREE.PlaneGeometry(1, 1);
    pGeo.rotateX(-Math.PI / 2);
    this.projMetas = new Float32Array(MAX_PLAYER_PROJ * 4);
    this.projTints = new Float32Array(MAX_PLAYER_PROJ * 3);
    this.projMetaAttr = new THREE.InstancedBufferAttribute(this.projMetas, 4);
    this.projTintAttr = new THREE.InstancedBufferAttribute(this.projTints, 3);
    pGeo.setAttribute("aProjMeta", this.projMetaAttr);
    pGeo.setAttribute("aTint", this.projTintAttr);
    this.playerProjMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBrushTex: { value: textures.brushSlash },
      },
      vertexShader: PLAYER_PROJ_VERT,
      fragmentShader: PLAYER_PROJ_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.playerProjMesh = new THREE.InstancedMesh(pGeo, this.playerProjMat, MAX_PLAYER_PROJ);
    this.playerProjMesh.frustumCulled = false;
    this.playerProjMesh.renderOrder = 22;
    scene.add(this.playerProjMesh);

    // 9. Sky Swords & Colossal Town-Peak Sword InstancedMesh (3D hand-painted ancient blades!)
    const skyGeo = createAncientSwordGeometry();
    this.skySwordMetas = new Float32Array(MAX_SKY_SWORDS * 4);
    this.skySwordTints = new Float32Array(MAX_SKY_SWORDS * 3);
    this.skySwordMetaAttr = new THREE.InstancedBufferAttribute(this.skySwordMetas, 4);
    this.skySwordTintAttr = new THREE.InstancedBufferAttribute(this.skySwordTints, 3);
    skyGeo.setAttribute("aSwordMeta", this.skySwordMetaAttr);
    skyGeo.setAttribute("aTint", this.skySwordTintAttr);
    this.skySwordMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSwordTex: { value: textures.ancientSword },
      },
      vertexShader: ANCIENT_SWORD_VERT,
      fragmentShader: ANCIENT_SWORD_FRAG,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    this.skySwordMesh = new THREE.InstancedMesh(skyGeo, this.skySwordMat, MAX_SKY_SWORDS);
    this.skySwordMesh.frustumCulled = false;
    this.skySwordMesh.renderOrder = 25;
    scene.add(this.skySwordMesh);

    // 10. Meteor Ember falling comets & rising fire plumes InstancedMesh
    const metGeo = new THREE.PlaneGeometry(1, 1);
    this.meteorMetas = new Float32Array(MAX_METEORS * 4);
    this.meteorTints = new Float32Array(MAX_METEORS * 3);
    this.meteorMetaAttr = new THREE.InstancedBufferAttribute(this.meteorMetas, 4);
    this.meteorTintAttr = new THREE.InstancedBufferAttribute(this.meteorTints, 3);
    metGeo.setAttribute("aMeteorMeta", this.meteorMetaAttr);
    metGeo.setAttribute("aTint", this.meteorTintAttr);
    this.meteorMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: METEOR_VERT,
      fragmentShader: METEOR_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.meteorMesh = new THREE.InstancedMesh(metGeo, this.meteorMat, MAX_METEORS);
    this.meteorMesh.frustumCulled = false;
    this.meteorMesh.renderOrder = 27;
    scene.add(this.meteorMesh);

    // 11. Dual-layer cupped 3D Lotus / Fire Wave / Bagua Shockwave / Thunder Seal InstancedMesh
    const lotusGeo = createDoubleLotusGeometry();
    this.lotusMetas = new Float32Array(MAX_BLOOM_INST * 4);
    this.lotusTints = new Float32Array(MAX_BLOOM_INST * 3);
    this.lotusMetaAttr = new THREE.InstancedBufferAttribute(this.lotusMetas, 4);
    this.lotusTintAttr = new THREE.InstancedBufferAttribute(this.lotusTints, 3);
    lotusGeo.setAttribute("aLotusMeta", this.lotusMetaAttr);
    lotusGeo.setAttribute("aTint", this.lotusTintAttr);
    this.bloomLotusMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: LOTUS_BLOOM_VERT,
      fragmentShader: LOTUS_BLOOM_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.bloomLotusMesh = new THREE.InstancedMesh(lotusGeo, this.bloomLotusMat, MAX_BLOOM_INST);
    this.bloomLotusMesh.frustumCulled = false;
    this.bloomLotusMesh.renderOrder = 16;
    scene.add(this.bloomLotusMesh);

    // 12. Overhead Monster Tags (Cinnabar paper talisman & rotating violet thunder mark magatama)
    const tagGeo = new THREE.PlaneGeometry(0.95, 1.15);
    this.tagMetas = new Float32Array(MAX_MONSTER_TAGS * 4);
    this.tagTints = new Float32Array(MAX_MONSTER_TAGS * 3);
    this.tagMetaAttr = new THREE.InstancedBufferAttribute(this.tagMetas, 4);
    this.tagTintAttr = new THREE.InstancedBufferAttribute(this.tagTints, 3);
    tagGeo.setAttribute("aTagMeta", this.tagMetaAttr);
    tagGeo.setAttribute("aTint", this.tagTintAttr);
    this.monsterTagMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
        uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: MONSTER_TAG_VERT,
      fragmentShader: MONSTER_TAG_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.monsterTagMesh = new THREE.InstancedMesh(tagGeo, this.monsterTagMat, MAX_MONSTER_TAGS);
    this.monsterTagMesh.frustumCulled = false;
    this.monsterTagMesh.renderOrder = 26;
    scene.add(this.monsterTagMesh);

    // 13. Energy Links between Bagua pillars / Thunder Prison ponds / Starry Array kills
    const linkGeo = new THREE.PlaneGeometry(1, 1);
    linkGeo.rotateX(-Math.PI / 2);
    this.linkMetas = new Float32Array(MAX_ARRAY_LINKS * 4);
    this.linkTints = new Float32Array(MAX_ARRAY_LINKS * 3);
    this.linkMetaAttr = new THREE.InstancedBufferAttribute(this.linkMetas, 4);
    this.linkTintAttr = new THREE.InstancedBufferAttribute(this.linkTints, 3);
    linkGeo.setAttribute("aLinkMeta", this.linkMetaAttr);
    linkGeo.setAttribute("aTint", this.linkTintAttr);
    this.arrayLinkMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: ARRAY_LINK_VERT,
      fragmentShader: ARRAY_LINK_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.arrayLinkMesh = new THREE.InstancedMesh(linkGeo, this.arrayLinkMat, MAX_ARRAY_LINKS);
    this.arrayLinkMesh.frustumCulled = false;
    this.arrayLinkMesh.renderOrder = 17;
    scene.add(this.arrayLinkMesh);

    // 14. Enemy painterly demon-qi projectiles
    const epGeo = new THREE.PlaneGeometry(1.18, 1.18);
    this.enemyProjMat = new THREE.ShaderMaterial({
      uniforms: {
        uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
        uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: SOFT_DISC_VERT,
      fragmentShader: ENEMY_ORB_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.enemyProjMesh = new THREE.InstancedMesh(epGeo, this.enemyProjMat, 120);
    this.enemyProjMesh.frustumCulled = false;
    this.enemyProjMesh.renderOrder = 19;
    this.enemyProjMesh.setColorAt(0, new THREE.Color("#7A5EC4"));
    scene.add(this.enemyProjMesh);

    // 15. Instanced soft round ink droplets & spirit mist billboards
    const partGeo = new THREE.PlaneGeometry(1, 1);
    this.particleMat = new THREE.ShaderMaterial({
      uniforms: {
        uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
        uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: SOFT_DISC_VERT,
      fragmentShader: SOFT_DISC_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, this.particleMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.renderOrder = 18;
    this.particleMesh.setColorAt(0, new THREE.Color("#202426"));
    scene.add(this.particleMesh);

    // 16. Instanced directional hit-streak needles
    const streakGeo = new THREE.PlaneGeometry(1, 1);
    this.streakMetas = new Float32Array(MAX_HIT_STREAKS * 4);
    this.streakMetaAttr = new THREE.InstancedBufferAttribute(this.streakMetas, 4);
    streakGeo.setAttribute("aStreakMeta", this.streakMetaAttr);
    this.hitStreakMat = new THREE.ShaderMaterial({
      uniforms: {
        uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
        uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: HIT_STREAK_VERT,
      fragmentShader: HIT_STREAK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.hitStreakMesh = new THREE.InstancedMesh(streakGeo, this.hitStreakMat, MAX_HIT_STREAKS);
    this.hitStreakMesh.frustumCulled = false;
    this.hitStreakMesh.renderOrder = 29;
    this.hitStreakMesh.setColorAt(0, new THREE.Color("#E8DFC8"));
    scene.add(this.hitStreakMesh);

    // 17. Instanced 3D rarity loot pillar beacons (0 draw calls when empty, 1 draw call when loot active)
    const lootGeo = new THREE.CylinderGeometry(0.16, 0.56, 1.0, 10, 1, true);
    lootGeo.translate(0, 0.5, 0);
    this.lootMetas = new Float32Array(MAX_GROUND_LOOT * 4);
    this.lootTints = new Float32Array(MAX_GROUND_LOOT * 3);
    this.lootMetaAttr = new THREE.InstancedBufferAttribute(this.lootMetas, 4);
    this.lootTintAttr = new THREE.InstancedBufferAttribute(this.lootTints, 3);
    lootGeo.setAttribute("aLootMeta", this.lootMetaAttr);
    lootGeo.setAttribute("aTint", this.lootTintAttr);
    this.lootPillarMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: LOOT_PILLAR_VERT,
      fragmentShader: LOOT_PILLAR_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lootPillarMesh = new THREE.InstancedMesh(lootGeo, this.lootPillarMat, MAX_GROUND_LOOT);
    this.lootPillarMesh.frustumCulled = false;
    this.lootPillarMesh.visible = false;
    this.lootPillarMesh.renderOrder = 21;
    scene.add(this.lootPillarMesh);
  }

  getActiveVfxCounts() {
    return {
      skySwords: this.lastSkySwords,
      meteors: this.lastMeteors,
      bloomLotuses: this.lastBloomLotuses,
      monsterTags: this.lastMonsterTags,
      arrayLinks: this.lastArrayLinks,
    };
  }

  private renderBoltIntoSlot(
    slotIdx: number,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    width: number,
    colorHex: string,
    lifeRatio: number,
    elapsed: number,
    camRight: THREE.Vector3,
    seed: number,
    jitterScale = 0.95
  ): void {
    const geo = this.boltMesh.geometry;
    for (let k = 0; k < 12; k++) {
      const t = k / 11;
      const jAmt =
        k === 0 || k === 11
          ? 0
          : Math.sin(seed + k * 5.3 + elapsed * 42.0) * (jitterScale * (1.0 - t * 0.35));
      this.boltPoints[k].x = x1 + (x2 - x1) * t + jAmt;
      this.boltPoints[k].y = y1 + (y2 - y1) * t;
      this.boltPoints[k].z = z1 + (z2 - z1) * t + jAmt * 0.45;
    }
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const rx = camRight.x;
    const ry = camRight.y;
    const rz = camRight.z;
    const baseHalfW = Math.max(0.32, width * 0.94) * (0.52 + 0.48 * lifeRatio);
    const vStart = slotIdx * BOLT_VERTS;
    let vIdx = vStart;
    for (let s = 0; s < 11; s++) {
      const p0 = this.boltPoints[s];
      const p1 = this.boltPoints[s + 1];
      const w0 = baseHalfW * (0.68 + (s / 11) * 0.42);
      const w1 = baseHalfW * (0.68 + ((s + 1) / 11) * 0.42);
      const a0x = p0.x - rx * w0, a0y = p0.y - ry * w0, a0z = p0.z - rz * w0;
      const b0x = p0.x + rx * w0, b0y = p0.y + ry * w0, b0z = p0.z + rz * w0;
      const a1x = p1.x - rx * w1, a1y = p1.y - ry * w1, a1z = p1.z - rz * w1;
      const b1x = p1.x + rx * w1, b1y = p1.y + ry * w1, b1z = p1.z + rz * w1;
      pos.setXYZ(vIdx++, a0x, a0y, a0z);
      pos.setXYZ(vIdx++, b0x, b0y, b0z);
      pos.setXYZ(vIdx++, b1x, b1y, b1z);
      pos.setXYZ(vIdx++, a0x, a0y, a0z);
      pos.setXYZ(vIdx++, b1x, b1y, b1z);
      pos.setXYZ(vIdx++, a1x, a1y, a1z);
    }
    this.tmpColor.set(colorHex).lerp(this.boltTargetCol, 0.24);
    const cr = this.tmpColor.r;
    const cg = this.tmpColor.g;
    const cb = this.tmpColor.b;
    const op = Math.min(0.98, lifeRatio * 1.18);
    const colArr = (geo.attributes.aColor as THREE.BufferAttribute).array as Float32Array;
    const opArr = (geo.attributes.aOpacity as THREE.BufferAttribute).array as Float32Array;
    for (let v = vStart; v < vStart + BOLT_VERTS; v++) {
      colArr[v * 3] = cr;
      colArr[v * 3 + 1] = cg;
      colArr[v * 3 + 2] = cb;
      opArr[v] = op;
    }
    this.boltMat.uniforms.uTime.value = elapsed;
  }

  update(
    elapsed: number,
    player: PlayerController,
    arts: DivineArtsSystem,
    director: RealmDirector,
    horde: HordeManager,
    camRight: THREE.Vector3,
    camUp: THREE.Vector3,
    groundLoot?: GroundLootSlot[],
    isTown = false
  ): void {
    this.lootPillarMat.uniforms.uTime.value = elapsed;
    this.particleMat.uniforms.uCameraRight.value.copy(camRight);
    this.particleMat.uniforms.uCameraUp.value.copy(camUp);
    this.enemyProjMat.uniforms.uCameraRight.value.copy(camRight);
    this.enemyProjMat.uniforms.uCameraUp.value.copy(camUp);
    this.hitStreakMat.uniforms.uCameraRight.value.copy(camRight);
    this.hitStreakMat.uniforms.uCameraUp.value.copy(camUp);
    this.monsterTagMat.uniforms.uCameraRight.value.copy(camRight);
    this.monsterTagMat.uniforms.uCameraUp.value.copy(camUp);
    this.monsterTagMat.uniforms.uTime.value = elapsed;
    this.orbitSwordMat.uniforms.uTime.value = elapsed;
    this.playerProjMat.uniforms.uTime.value = elapsed;
    this.skySwordMat.uniforms.uTime.value = elapsed;
    this.meteorMat.uniforms.uTime.value = elapsed;
    this.bloomLotusMat.uniforms.uTime.value = elapsed;
    this.arrayLinkMat.uniforms.uTime.value = elapsed;

    // 1. Taiji meditation rings & 《周天星斗大阵》 starry dome
    const qiankunLv = arts.passives.get("qiankun_mind") ?? 0;
    const hasStarry = !isTown && arts.fusions.has("starry_array");
    const medRadius = player.getMeditationRadius(qiankunLv, hasStarry);
    const activeMed = isTown ? 0 : player.state === "meditating" ? 1 : player.meditateProgress;
    const showGauge = !isTown && (player.swordIntent > 0.02 || activeMed > 0.02 || hasStarry);
    const starryMix = hasStarry ? Math.max(0.75, activeMed) : 0;

    this.taijiLower.visible = showGauge;
    this.taijiLower.position.set(player.x, player.y + 0.05, player.z);
    const baseSize = activeMed > 0.15 || hasStarry ? medRadius * 2 : 5.6;
    this.taijiLower.scale.set(baseSize, 1, baseSize);
    this.taijiLowerMat.uniforms.uTime.value = elapsed;
    this.taijiLowerMat.uniforms.uIntent.value = player.swordIntent;
    this.taijiLowerMat.uniforms.uStarry.value = starryMix;
    this.taijiLowerMat.uniforms.uOpacity.value = Math.max(hasStarry ? 0.85 : 0.28, activeMed * 0.94);
    this.taijiLowerMat.uniforms.uColor.value.set(hasStarry ? "#C59B27" : "#2B7A78");

    this.taijiUpper.visible = !isTown && (activeMed > 0.05 || hasStarry);
    this.taijiUpper.position.set(player.x, player.y + 0.28 + Math.sin(elapsed * 2.0) * 0.06, player.z);
    this.taijiUpper.scale.set(medRadius * 1.9, 1, medRadius * 1.9);
    this.taijiUpper.rotation.y = -elapsed * 0.35;
    this.taijiUpperMat.uniforms.uTime.value = elapsed;
    this.taijiUpperMat.uniforms.uIntent.value = player.swordIntent;
    this.taijiUpperMat.uniforms.uStarry.value = starryMix;
    this.taijiUpperMat.uniforms.uOpacity.value = Math.max(hasStarry ? 0.65 : 0, activeMed * (hasStarry ? 0.96 : 0.78));
    this.taijiUpperMat.uniforms.uColor.value.set(hasStarry ? "#E8C354" : "#2B7A78");

    // 1b. Glowing flying sword underneath cultivator feet during 御剑疾行
    this.flightSwordMesh.visible = player.swordFlight;
    if (player.swordFlight) {
      this.flightSwordMesh.position.set(player.x, Math.max(0.18, player.y - 0.18 + Math.sin(elapsed * 7.0) * 0.05), player.z);
      this.flightSwordMesh.rotation.y = Math.atan2(player.facingX, player.facingZ);
    }

    // 2. Twin orbit silk ring
    const orbitLv = isTown ? 0 : arts.subArts.get("twin_orbit") ?? 0;
    if (orbitLv > 0) {
      const r = 3.1 + orbitLv * 0.45;
      this.twinRingMesh.visible = true;
      this.twinRingMesh.position.set(player.x, player.y + 0.35, player.z);
      this.twinRingMesh.scale.set(r, 1, r);
      this.twinRingMat.uniforms.uTime.value = elapsed;
    } else {
      this.twinRingMesh.visible = false;
    }

    // 3. Orbiting 3D ancient swords (1 instanced draw call) / bespoke artifacts + wide silk-ink ribbon trails
    const isSword = arts.mainArtId === "taibai_sword";
    const artifactMode =
      arts.mainArtId === "qiankun_disc" ? 0 : arts.mainArtId === "purple_seal" ? 1 : 2;
    const artColor =
      arts.mainArtId === "qiankun_disc"
        ? "#D4AC38"
        : arts.mainArtId === "purple_seal"
          ? "#8C72D8"
          : arts.mainArtId === "fire_furnace"
            ? "#D64E2E"
            : "#4ECAC2";

    let orbitSwordCount = 0;
    for (let i = 0; i < MAX_ORBIT_SWORDS; i++) {
      const am = this.artifactMeshes[i];
      const aMat = this.artifactMats[i];
      const rm = this.ribbonMeshes[i];
      const rMat = this.ribbonMats[i];
      const s = isTown ? undefined : arts.swords[i];
      if (!s) {
        am.visible = false;
        rm.visible = false;
        continue;
      }

      if (isSword) {
        am.visible = false;
        const yaw = Math.atan2(s.vx || Math.cos(s.angle), s.vz || Math.sin(s.angle));
        this.partDummy.position.set(s.x, s.y, s.z);
        this.partDummy.rotation.set(0, yaw, 0);
        this.partDummy.scale.set(0.86, 0.86, 0.96);
        this.partDummy.updateMatrix();
        this.orbitSwordInst.setMatrixAt(orbitSwordCount, this.partDummy.matrix);
        this.orbitSwordMetas[orbitSwordCount * 4] = 1.0;
        this.orbitSwordMetas[orbitSwordCount * 4 + 1] = 0.0;
        this.orbitSwordMetas[orbitSwordCount * 4 + 2] = 0.35;
        this.orbitSwordMetas[orbitSwordCount * 4 + 3] = i * 1.7;
        this.orbitSwordTints[orbitSwordCount * 3] = 0.34;
        this.orbitSwordTints[orbitSwordCount * 3 + 1] = 0.90;
        this.orbitSwordTints[orbitSwordCount * 3 + 2] = 0.86;
        orbitSwordCount += 1;
      } else {
        am.visible = true;
        aMat.uniforms.uTime.value = elapsed;
        aMat.uniforms.uMode.value = artifactMode;
        aMat.uniforms.uColor.value.set(artColor);
        if (artifactMode === 0) {
          am.renderOrder = 16;
          am.position.set(s.x, 0.36 + Math.sin(elapsed * 2.4) * 0.08, s.z);
          am.rotation.set(-Math.PI * 0.42, 0, elapsed * 1.4);
          am.scale.set(1.26, 1.26, 1);
        } else {
          am.renderOrder = 23;
          am.position.set(s.x, s.y + 0.16, s.z);
          this.tmpCross.crossVectors(camRight, camUp);
          this.tmpMat4.makeBasis(camRight, camUp, this.tmpCross);
          am.quaternion.setFromRotationMatrix(this.tmpMat4);
          am.scale.set(1.24, 1.24, 1);
        }
      }

      // Build wide tapered camera-facing ink-silk ribbon from s.trail
      if (s.trail.length >= 2) {
        rm.visible = true;
        rMat.uniforms.uColor.value.set(artColor);
        rMat.uniforms.uTime.value = elapsed;
        rMat.uniforms.uOpacity.value = isSword ? 0.84 : 0.72;
        const pos = rm.geometry.attributes.position as THREE.BufferAttribute;
        const tLen = s.trail.length;
        const halfBase = isSword ? 0.24 : 0.28;
        let vi = 0;
        for (let seg = 0; seg < RIBBON_SEGS; seg++) {
          const i0 = Math.min(tLen - 1, Math.floor((seg / RIBBON_SEGS) * (tLen - 1)));
          const i1 = Math.min(tLen - 1, Math.floor(((seg + 1) / RIBBON_SEGS) * (tLen - 1)));
          const p0 = s.trail[i0];
          const p1 = s.trail[i1];
          const w0 = halfBase * (0.14 + (seg / RIBBON_SEGS) * 0.86);
          const w1 = halfBase * (0.14 + ((seg + 1) / RIBBON_SEGS) * 0.86);
          // Compute side perpendicular to trail segment & camera view direction
          this.tmpVecA.set(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z);
          if (this.tmpVecA.lengthSq() < 0.0001) this.tmpVecA.set(1, 0, 0);
          this.tmpVecB.crossVectors(camRight, camUp).normalize(); // camera forward
          this.tmpVecC.crossVectors(this.tmpVecA, this.tmpVecB);
          if (this.tmpVecC.lengthSq() < 0.0001) this.tmpVecC.copy(camUp);
          else this.tmpVecC.normalize();

          const sx0 = this.tmpVecC.x * w0, sy0 = this.tmpVecC.y * w0, sz0 = this.tmpVecC.z * w0;
          const sx1 = this.tmpVecC.x * w1, sy1 = this.tmpVecC.y * w1, sz1 = this.tmpVecC.z * w1;
          pos.setXYZ(vi++, p0.x - sx0, p0.y - sy0, p0.z - sz0);
          pos.setXYZ(vi++, p0.x + sx0, p0.y + sy0, p0.z + sz0);
          pos.setXYZ(vi++, p1.x + sx1, p1.y + sy1, p1.z + sz1);
          pos.setXYZ(vi++, p0.x - sx0, p0.y - sy0, p0.z - sz0);
          pos.setXYZ(vi++, p1.x + sx1, p1.y + sy1, p1.z + sz1);
          pos.setXYZ(vi++, p1.x - sx1, p1.y - sy1, p1.z - sz1);
        }
        pos.needsUpdate = true;
      } else {
        rm.visible = false;
      }
    }
    this.orbitSwordInst.count = orbitSwordCount;
    this.orbitSwordInst.visible = orbitSwordCount > 0;
    if (orbitSwordCount > 0) {
      uploadInstancePrefix(orbitSwordCount, this.orbitSwordInst.instanceMatrix, this.orbitSwordMetaAttr, this.orbitSwordTintAttr);
    }

    // 4. Crescent slash arcs
    for (let i = 0; i < this.slashPool.length; i++) {
      const mesh = this.slashPool[i];
      const arc = arts.slashArcs[i];
      if (!arc) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(arc.x, 0.44 + (i % 3) * 0.08, arc.z);
      mesh.rotation.y = -arc.angle;
      const size = arc.radius * 2.15;
      mesh.scale.set(size, 1, size);
      const mat = mesh.material as THREE.ShaderMaterial;
      mat.uniforms.uLife.value = Math.max(0, arc.life / arc.maxLife);
      mat.uniforms.uArcSpan.value = arc.arcSpan;
      mat.uniforms.uIsFull.value = arc.isFullCleave ? 1 : 0;
      mat.uniforms.uColor.value.set(arc.color);
    }

    // 5. Combined hazards & stage zones + collect thunder_pond coords for 《九霄雷狱界》 links
    let hIdx = 0;
    let linkCount = 0;
    const renderHazard = (
      x: number,
      z: number,
      radius: number,
      progress: number,
      triggered: boolean,
      color: string,
      motif: number
    ) => {
      if (hIdx >= this.hazardPool.length) return;
      const mesh = this.hazardPool[hIdx++];
      mesh.visible = true;
      mesh.position.set(x, 0.09, z);
      mesh.scale.set(radius * 2, 1, radius * 2);
      const mat = mesh.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uProgress.value = progress;
      mat.uniforms.uTriggered.value = triggered ? 1 : 0;
      mat.uniforms.uMotif.value = motif;
      mat.uniforms.uColor.value.set(color);
    };

    let beaconShown = false;
    for (const zObj of director.zones) {
      if (zObj.cooldown > 0) continue;
      if (zObj.kind === "encounter_shrine" && !beaconShown) {
        beaconShown = true;
        this.encounterBeacon.visible = true;
        this.encounterBeacon.position.set(zObj.x, 0, zObj.z);
      }
      renderHazard(
        zObj.x,
        zObj.z,
        zObj.radius,
        zObj.charge > 0 ? zObj.charge : 0.35 + 0.2 * Math.sin(elapsed * 2.2),
        false,
        zObj.color,
        zoneMotif(zObj.kind)
      );
    }
    this.encounterBeacon.visible = beaconShown;

    for (const h of director.hazards) {
      renderHazard(h.x, h.z, h.radius, h.timer / Math.max(0.01, h.duration), h.triggered, h.color, hazardMotif(h.kind));
    }

    const pondCoords: Array<{ x: number; z: number }> = [];
    for (const h of arts.hazards) {
      renderHazard(h.x, h.z, h.radius, h.timer / Math.max(0.01, h.duration), h.triggered, h.color, hazardMotif(h.kind));
      if (h.kind === "thunder_pond" && pondCoords.length < 10) {
        pondCoords.push({ x: h.x, z: h.z });
      }
    }
    for (let i = hIdx; i < this.hazardPool.length; i++) this.hazardPool[i].visible = false;

    // 5b. Lunge wolf / sword wraith telegraph lines & Banner monk auras
    let lIdx = 0;
    let bIdx = 0;
    let tagCount = 0;
    for (let i = 0; i < MAX_MONSTERS; i++) {
      const m = horde.monsters[i];
      if (!m.active || m.dissolve > 0) continue;
      if (m.lungeState === "telegraph" && lIdx < this.lungePool.length) {
        const isWraith = m.kind === "sword_wraith";
        const mesh = this.lungePool[lIdx++];
        mesh.visible = true;
        mesh.position.set(m.x, 0.1, m.z);
        mesh.rotation.y = -Math.atan2(m.lungeDirZ, m.lungeDirX);
        mesh.scale.set(isWraith ? 4.54 : 6.4, 1, 1);
        (mesh.material as THREE.ShaderMaterial).uniforms.uProgress.value = Math.max(
          0,
          Math.min(1, 1 - m.aiTimer / (isWraith ? 0.48 : 0.55))
        );
      } else if (m.kind === "banner_monk" && bIdx < 12) {
        this.partDummy.position.set(m.x, 0.11, m.z);
        this.partDummy.rotation.set(0, 0, 0);
        this.partDummy.scale.set(6.5, 1, 6.5);
        this.partDummy.updateMatrix();
        this.bannerInst.setMatrixAt(bIdx++, this.partDummy.matrix);
      }

      // Collect overhead monster tags (cinnabar talisman paper & violet thunder magatama)
      if (m.talismanTimer > 0 && tagCount < MAX_MONSTER_TAGS) {
        const urgency = Math.max(0, Math.min(1, 1 - m.talismanTimer / 0.9));
        this.partDummy.position.set(m.x, m.scale * 0.94 + 0.65, m.z);
        this.partDummy.rotation.set(0, 0, 0);
        this.partDummy.scale.set(1, 1, 1);
        this.partDummy.updateMatrix();
        this.monsterTagMesh.setMatrixAt(tagCount, this.partDummy.matrix);
        this.tagMetas[tagCount * 4] = 0.0;
        this.tagMetas[tagCount * 4 + 1] = urgency;
        this.tagMetas[tagCount * 4 + 2] = m.seed;
        this.tagMetas[tagCount * 4 + 3] = 1.08;
        this.tagTints[tagCount * 3] = 0.96;
        this.tagTints[tagCount * 3 + 1] = 0.72;
        this.tagTints[tagCount * 3 + 2] = 0.34;
        tagCount += 1;
      }
      if (m.thunderMarks > 0 && tagCount < MAX_MONSTER_TAGS) {
        this.partDummy.position.set(m.x, m.scale * 0.96 + (m.talismanTimer > 0 ? 1.45 : 0.55), m.z);
        this.partDummy.rotation.set(0, 0, 0);
        this.partDummy.scale.set(1, 1, 1);
        this.partDummy.updateMatrix();
        this.monsterTagMesh.setMatrixAt(tagCount, this.partDummy.matrix);
        this.tagMetas[tagCount * 4] = 1.0;
        this.tagMetas[tagCount * 4 + 1] = m.thunderMarks;
        this.tagMetas[tagCount * 4 + 2] = m.seed;
        this.tagMetas[tagCount * 4 + 3] = 1.12;
        this.tagTints[tagCount * 3] = 0.68;
        this.tagTints[tagCount * 3 + 1] = 0.48;
        this.tagTints[tagCount * 3 + 2] = 1.0;
        tagCount += 1;
      }
    }
    for (let i = lIdx; i < this.lungePool.length; i++) this.lungePool[i].visible = false;
    this.bannerInst.count = bIdx;
    this.bannerInst.visible = bIdx > 0;
    uploadInstancePrefix(bIdx, this.bannerInst.instanceMatrix);

    this.monsterTagMesh.count = tagCount;
    this.monsterTagMesh.visible = tagCount > 0;
    if (tagCount > 0) {
      uploadInstancePrefix(tagCount, this.monsterTagMesh.instanceMatrix, this.tagMetaAttr, this.tagTintAttr);
    }

    // 6. Lightning bolt ribbons (+ side forks on heavy/divine bolts + flickering thunder_pond mini-arcs!)
    let boltSlot = 0;
    for (let i = 0; i < arts.lightningBolts.length && boltSlot < MAX_BOLTS; i++) {
      const b = arts.lightningBolts[i];
      const lifeRatio = Math.max(0, b.life / Math.max(0.001, b.maxLife));
      const seed = b.x2 * 13.7 + b.z2 * 7.3;
      this.renderBoltIntoSlot(
        boltSlot++,
        b.x1,
        b.y1,
        b.z1,
        b.x2,
        b.y2,
        b.z2,
        b.isDivine ? b.width * 1.25 : b.width,
        b.color,
        lifeRatio,
        elapsed,
        camRight,
        seed,
        b.isDivine ? 1.25 : 0.92
      );
      if (b.hasForks && boltSlot + 1 < MAX_BOLTS) {
        const mx = (b.x1 + b.x2) * 0.5;
        const my = (b.y1 + b.y2) * 0.54;
        const mz = (b.z1 + b.z2) * 0.5;
        this.renderBoltIntoSlot(
          boltSlot++,
          mx,
          my,
          mz,
          b.x2 + 2.4,
          0.4,
          b.z2 + 1.5,
          b.width * 0.52,
          b.color,
          lifeRatio * 0.85,
          elapsed,
          camRight,
          seed + 4.1,
          0.72
        );
        this.renderBoltIntoSlot(
          boltSlot++,
          mx,
          my * 0.85,
          mz,
          b.x2 - 2.1,
          0.4,
          b.z2 - 1.7,
          b.width * 0.48,
          b.color,
          lifeRatio * 0.82,
          elapsed,
          camRight,
          seed + 9.3,
          0.72
        );
      }
    }
    // Live vertical arcs dancing inside thunder_pond hazards
    for (let p = 0; p < pondCoords.length && boltSlot < MAX_BOLTS; p++) {
      const pc = pondCoords[p];
      if (Math.sin(elapsed * 9.0 + p * 3.1) > 0.15) {
        const ang = elapsed * 2.4 + p * 1.9;
        const px = pc.x + Math.cos(ang) * 1.1;
        const pz = pc.z + Math.sin(ang) * 1.1;
        this.renderBoltIntoSlot(
          boltSlot++,
          px + 0.3,
          4.2,
          pz,
          px,
          0.15,
          pz,
          0.34,
          "#B79CFF",
          0.85,
          elapsed,
          camRight,
          p * 7.7,
          0.45
        );
      }
    }
    {
      const vCount = boltSlot * BOLT_VERTS;
      this.boltMesh.visible = vCount > 0;
      this.boltMesh.geometry.setDrawRange(0, vCount);
      if (vCount > 0) {
        const g = this.boltMesh.geometry.attributes;
        uploadInstancePrefix(
          vCount,
          g.position as THREE.BufferAttribute,
          g.aColor as THREE.BufferAttribute,
          g.aOpacity as THREE.BufferAttribute
        );
      }
    }

    // 7. Bagua pillars + energy link ropes
    for (let i = 0; i < this.pillarPool.length; i++) {
      const mesh = this.pillarPool[i];
      const pl = arts.pillarPositions[i];
      if (!pl) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(pl.x, 0, pl.z);
      mesh.scale.y = Math.min(1, (pl.life / pl.maxLife) * 2.5);
    }

    const pushLink = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      width: number,
      y: number,
      mode: number,
      lifeRatio: number,
      r: number,
      g: number,
      b: number,
      seed: number
    ) => {
      if (linkCount >= MAX_ARRAY_LINKS) return;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) return;
      this.partDummy.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
      this.partDummy.rotation.set(0, -Math.atan2(dz, dx), 0);
      this.partDummy.scale.set(len, 1, width);
      this.partDummy.updateMatrix();
      this.arrayLinkMesh.setMatrixAt(linkCount, this.partDummy.matrix);
      this.linkMetas[linkCount * 4] = mode;
      this.linkMetas[linkCount * 4 + 1] = lifeRatio;
      this.linkMetas[linkCount * 4 + 2] = seed;
      this.linkMetas[linkCount * 4 + 3] = len;
      this.linkTints[linkCount * 3] = r;
      this.linkTints[linkCount * 3 + 1] = g;
      this.linkTints[linkCount * 3 + 2] = b;
      linkCount += 1;
    };

    const pLen = arts.pillarPositions.length;
    if (pLen >= 2) {
      for (let i = 0; i < pLen; i++) {
        const a = arts.pillarPositions[i];
        const b = arts.pillarPositions[(i + 1) % pLen];
        if (i === pLen - 1 && pLen < 3) break;
        const lifeR = Math.min(a.life / a.maxLife, b.life / b.maxLife);
        pushLink(a.x, a.z, b.x, b.z, 0.72, 1.35, 0, Math.min(1, lifeR * 1.6), 0.96, 0.78, 0.28, i * 1.7);
      }
    }
    for (let i = 0; i < pondCoords.length; i++) {
      for (let j = i + 1; j < pondCoords.length; j++) {
        const d = Math.hypot(pondCoords[j].x - pondCoords[i].x, pondCoords[j].z - pondCoords[i].z);
        if (d <= 11.5) {
          pushLink(
            pondCoords[i].x,
            pondCoords[i].z,
            pondCoords[j].x,
            pondCoords[j].z,
            0.92,
            0.48,
            1,
            0.92,
            0.66,
            0.48,
            1.0,
            i * 3.1 + j
          );
        }
      }
    }
    for (let i = 0; i < arts.starLinks.length; i++) {
      const sl = arts.starLinks[i];
      if (!sl.active) continue;
      pushLink(
        sl.x1,
        sl.z1,
        sl.x2,
        sl.z2,
        0.65,
        0.62,
        2,
        Math.max(0, sl.life / sl.maxLife),
        0.96,
        0.84,
        0.42,
        i * 2.3
      );
    }
    this.arrayLinkMesh.count = linkCount;
    this.arrayLinkMesh.visible = linkCount > 0;
    if (linkCount > 0) {
      uploadInstancePrefix(linkCount, this.arrayLinkMesh.instanceMatrix, this.linkMetaAttr, this.linkTintAttr);
    }

    // 8. Multi-style player projectiles (explicit attributes!)
    let pc = 0;
    for (const p of arts.projectiles) {
      if (pc >= MAX_PLAYER_PROJ) break;
      const lifeRatio = Math.max(0, p.life / Math.max(0.01, p.maxLife));
      const kId = projKindId(p.kind);
      let py = 0.92;
      let sx = 2.6;
      let sz = 1.6;
      if (p.kind === "sword_arc") {
        sx = 3.8;
        sz = 4.6;
      } else if (p.kind === "willow_wheel") {
        sx = 3.3;
        sz = 3.3;
      } else if (p.kind === "thunder_bolt_shot") {
        sx = 2.9;
        sz = 1.4;
      } else if (p.kind === "lotus_blade") {
        sx = 2.6;
        sz = 1.65;
      } else if (p.kind === "fire_orb_toss") {
        py = 1.0 + Math.sin((1 - lifeRatio) * Math.PI) * 4.2;
        sx = 2.5;
        sz = 1.65;
      } else {
        sx = 2.1;
        sz = 0.98;
      }
      this.partDummy.position.set(p.x, py, p.z);
      this.partDummy.rotation.set(0, -p.angle, 0);
      this.partDummy.scale.set(sx, 1, sz);
      this.partDummy.updateMatrix();
      this.playerProjMesh.setMatrixAt(pc, this.partDummy.matrix);
      this.projMetas[pc * 4] = kId;
      this.projMetas[pc * 4 + 1] = lifeRatio;
      this.projMetas[pc * 4 + 2] = elapsed * 14.0 + pc;
      this.projMetas[pc * 4 + 3] = 1.0;
      this.tmpColor.set(p.color);
      this.projTints[pc * 3] = this.tmpColor.r;
      this.projTints[pc * 3 + 1] = this.tmpColor.g;
      this.projTints[pc * 3 + 2] = this.tmpColor.b;
      pc += 1;
    }
    this.playerProjMesh.count = pc;
    this.playerProjMesh.visible = pc > 0;
    if (pc > 0) {
      uploadInstancePrefix(pc, this.playerProjMesh.instanceMatrix, this.projMetaAttr, this.projTintAttr);
    }

    // 9. Sky Swords & Colossal Town-Peak Sword
    let swCount = 0;
    for (let i = 0; i < MAX_SKY_SWORDS; i++) {
      const sw = arts.skySwords[i];
      if (!sw.active || sw.age < 0) continue;
      let y = 0;
      let lifeRatio = 1.0;
      let impactGlow = 0.0;
      let tx = sw.tiltX;
      let tz = sw.tiltZ;
      if (sw.age < sw.dropDuration) {
        const t = Math.min(1, sw.age / Math.max(0.01, sw.dropDuration));
        y = sw.startY * (1 - t * t);
        impactGlow = 0.35;
      } else if (sw.age < sw.dropDuration + sw.holdDuration) {
        const ha = sw.age - sw.dropDuration;
        y = sw.isColossal ? -0.35 : -0.18;
        const vib = Math.sin(ha * 58.0) * Math.exp(-ha * 4.2) * 0.06;
        tx += vib;
        tz -= vib;
        impactGlow = Math.exp(-ha * 3.0) * 0.95;
      } else {
        const fa = sw.age - sw.dropDuration - sw.holdDuration;
        lifeRatio = Math.max(0, 1 - fa / Math.max(0.01, sw.fadeDuration));
        y = sw.isColossal ? -0.35 : -0.18;
      }
      this.partDummy.position.set(sw.x, y, sw.z);
      this.partDummy.rotation.set(tx, sw.yaw, tz);
      this.partDummy.scale.set(sw.scale, sw.scale, sw.scale);
      this.partDummy.updateMatrix();
      this.skySwordMesh.setMatrixAt(swCount, this.partDummy.matrix);
      this.skySwordMetas[swCount * 4] = lifeRatio;
      this.skySwordMetas[swCount * 4 + 1] = sw.isColossal ? 1.0 : 0.0;
      this.skySwordMetas[swCount * 4 + 2] = impactGlow;
      this.skySwordMetas[swCount * 4 + 3] = i * 0.7;
      this.skySwordTints[swCount * 3] = sw.colorR;
      this.skySwordTints[swCount * 3 + 1] = sw.colorG;
      this.skySwordTints[swCount * 3 + 2] = sw.colorB;
      swCount += 1;
    }
    this.skySwordMesh.count = swCount;
    this.skySwordMesh.visible = swCount > 0;
    if (swCount > 0) {
      uploadInstancePrefix(swCount, this.skySwordMesh.instanceMatrix, this.skySwordMetaAttr, this.skySwordTintAttr);
    }

    // 10. Meteor Ember falling comets & rising impact fire plumes
    let mtCount = 0;
    for (let i = 0; i < MAX_METEORS; i++) {
      const mt = arts.meteors[i];
      if (!mt.active) continue;
      if (mt.age < mt.flightDuration) {
        const t = Math.min(1, mt.age / Math.max(0.01, mt.flightDuration));
        const x = mt.startX + (mt.targetX - mt.startX) * t;
        const y = mt.startY * (1 - t);
        const z = mt.startZ + (mt.targetZ - mt.startZ) * t;
        const dx = mt.targetX - mt.startX;
        const dy = -mt.startY;
        const roll = Math.atan2(dx, -dy);
        this.tmpCross.crossVectors(camRight, camUp);
        this.tmpMat4.makeBasis(camRight, camUp, this.tmpCross);
        this.partDummy.position.set(x, y, z);
        this.partDummy.quaternion.setFromRotationMatrix(this.tmpMat4);
        this.partDummy.rotateZ(roll * 0.65);
        this.partDummy.scale.set(4.2, 9.6, 1);
        this.partDummy.updateMatrix();
        this.meteorMesh.setMatrixAt(mtCount, this.partDummy.matrix);
        this.meteorMetas[mtCount * 4] = 0.0;
        this.meteorMetas[mtCount * 4 + 1] = t;
        this.meteorMetas[mtCount * 4 + 2] = mt.seed;
        this.meteorMetas[mtCount * 4 + 3] = 1.0;
      } else {
        const prog = Math.min(1, (mt.age - mt.flightDuration) / Math.max(0.01, mt.aftermathDuration));
        this.tmpCross.crossVectors(camRight, camUp);
        this.tmpMat4.makeBasis(camRight, camUp, this.tmpCross);
        this.partDummy.position.set(mt.targetX, 3.6, mt.targetZ);
        this.partDummy.quaternion.setFromRotationMatrix(this.tmpMat4);
        this.partDummy.scale.set(mt.radius * 2.15, 7.6, 1);
        this.partDummy.updateMatrix();
        this.meteorMesh.setMatrixAt(mtCount, this.partDummy.matrix);
        this.meteorMetas[mtCount * 4] = 1.0;
        this.meteorMetas[mtCount * 4 + 1] = prog;
        this.meteorMetas[mtCount * 4 + 2] = mt.seed;
        this.meteorMetas[mtCount * 4 + 3] = 1.0;
      }
      this.meteorTints[mtCount * 3] = 0.96;
      this.meteorTints[mtCount * 3 + 1] = 0.36;
      this.meteorTints[mtCount * 3 + 2] = 0.14;
      mtCount += 1;
    }
    this.meteorMesh.count = mtCount;
    this.meteorMesh.visible = mtCount > 0;
    if (mtCount > 0) {
      uploadInstancePrefix(mtCount, this.meteorMesh.instanceMatrix, this.meteorMetaAttr, this.meteorTintAttr);
    }

    // 11. Dual-layer cupped 3D Lotus / Fire Wave / Bagua Shockwave / Thunder Seal InstancedMesh
    let blCount = 0;
    for (let i = 0; i < arts.lotusFields.length && blCount < MAX_BLOOM_INST; i++) {
      const lf = arts.lotusFields[i];
      const prog = Math.min(0.62, Math.max(0, 1 - lf.life / Math.max(0.01, lf.maxLife)) * 0.65);
      this.partDummy.position.set(lf.x, 0.14, lf.z);
      this.partDummy.rotation.set(0, elapsed * 0.45 + i, 0);
      this.partDummy.scale.set(lf.radius * 1.05, 1.6, lf.radius * 1.05);
      this.partDummy.updateMatrix();
      this.bloomLotusMesh.setMatrixAt(blCount, this.partDummy.matrix);
      this.lotusMetas[blCount * 4] = 0.0; // cyan lotus
      this.lotusMetas[blCount * 4 + 1] = prog;
      this.lotusMetas[blCount * 4 + 2] = i * 1.7;
      this.lotusMetas[blCount * 4 + 3] = 0.0;
      this.lotusTints[blCount * 3] = 0.22;
      this.lotusTints[blCount * 3 + 1] = 0.78;
      this.lotusTints[blCount * 3 + 2] = 0.74;
      blCount += 1;
    }
    for (let i = 0; i < MAX_BLOOM_LOTUS && blCount < MAX_BLOOM_INST; i++) {
      const bl = arts.bloomLotuses[i];
      if (!bl.active) continue;
      const prog = Math.min(1, bl.age / Math.max(0.01, bl.duration));
      const yScale = bl.style <= 1 ? 1.48 : bl.style === 2 ? 0.72 : 0.14;
      this.partDummy.position.set(bl.x, bl.y, bl.z);
      this.partDummy.rotation.set(0, bl.seed + bl.age * bl.rotSpeed, 0);
      this.partDummy.scale.set(bl.radius, yScale, bl.radius);
      this.partDummy.updateMatrix();
      this.bloomLotusMesh.setMatrixAt(blCount, this.partDummy.matrix);
      this.lotusMetas[blCount * 4] = bl.style;
      this.lotusMetas[blCount * 4 + 1] = prog;
      this.lotusMetas[blCount * 4 + 2] = bl.seed;
      this.lotusMetas[blCount * 4 + 3] = 1.0;
      this.lotusTints[blCount * 3] = bl.r;
      this.lotusTints[blCount * 3 + 1] = bl.g;
      this.lotusTints[blCount * 3 + 2] = bl.b;
      blCount += 1;
    }
    this.bloomLotusMesh.count = blCount;
    this.bloomLotusMesh.visible = blCount > 0;
    if (blCount > 0) {
      uploadInstancePrefix(blCount, this.bloomLotusMesh.instanceMatrix, this.lotusMetaAttr, this.lotusTintAttr);
    }

    // 12. Enemy projectiles
    let epc = 0;
    for (const p of director.enemyProjectiles) {
      if (epc >= 120) break;
      this.partDummy.position.set(p.x, 0.95, p.z);
      this.partDummy.rotation.set(0, elapsed * 3, 0);
      this.partDummy.scale.set(1.0, 1.0, 1.0);
      this.partDummy.updateMatrix();
      this.enemyProjMesh.setMatrixAt(epc, this.partDummy.matrix);
      this.partCol.set(p.color).multiplyScalar(0.95);
      this.enemyProjMesh.setColorAt(epc, this.partCol);
      epc += 1;
    }
    this.enemyProjMesh.count = epc;
    this.enemyProjMesh.visible = epc > 0;
    if (epc > 0) {
      uploadInstancePrefix(epc, this.enemyProjMesh.instanceMatrix, this.enemyProjMesh.instanceColor);
    }

    // 13. Instanced ink smoke & spirit sparks
    let ptc = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = horde.particles[i];
      if (!p.active) continue;
      const ratio = Math.max(0, p.life / p.maxLife);
      const s = p.size * ratio;
      this.partDummy.position.set(p.x, p.y, p.z);
      this.partDummy.rotation.set(p.x, p.y + elapsed, p.z);
      this.partDummy.scale.set(s, s, s);
      this.partDummy.updateMatrix();
      this.particleMesh.setMatrixAt(ptc, this.partDummy.matrix);
      this.partCol.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(ptc, this.partCol);
      ptc += 1;
    }
    this.particleMesh.count = ptc;
    this.particleMesh.visible = ptc > 0;
    if (ptc > 0) {
      uploadInstancePrefix(ptc, this.particleMesh.instanceMatrix, this.particleMesh.instanceColor);
    }

    // 14. Instanced directional hit-streak needles
    let stc = 0;
    for (let i = 0; i < MAX_HIT_STREAKS; i++) {
      const st = horde.hitStreaks[i];
      if (!st.active) continue;
      const ratio = Math.max(0, st.life / Math.max(0.001, st.maxLife));
      const stretch = 1.0 + (1.0 - ratio) * 0.72;
      const thin = 0.25 + ratio * 0.75;
      this.partDummy.position.set(st.x, st.y, st.z);
      this.partDummy.rotation.set(0, 0, 0);
      this.partDummy.scale.set(1, 1, 1);
      this.partDummy.updateMatrix();
      this.hitStreakMesh.setMatrixAt(stc, this.partDummy.matrix);
      this.partCol.setRGB(st.r, st.g, st.b);
      this.hitStreakMesh.setColorAt(stc, this.partCol);
      this.streakMetas[stc * 4] = st.angle;
      this.streakMetas[stc * 4 + 1] = st.length * stretch;
      this.streakMetas[stc * 4 + 2] = st.width * thin;
      this.streakMetas[stc * 4 + 3] = ratio;
      stc += 1;
    }
    this.hitStreakMesh.count = stc;
    this.hitStreakMesh.visible = stc > 0;
    if (stc > 0) {
      uploadInstancePrefix(stc, this.hitStreakMesh.instanceMatrix, this.hitStreakMesh.instanceColor, this.streakMetaAttr);
    }

    this.lastSkySwords = swCount;
    this.lastMeteors = mtCount;
    this.lastBloomLotuses = blCount;
    this.lastMonsterTags = tagCount;
    this.lastArrayLinks = linkCount;

    // 17. Instanced 3D rarity loot pillar beacons
    let lc = 0;
    if (groundLoot) {
      for (let i = 0; i < groundLoot.length && lc < MAX_GROUND_LOOT; i++) {
        const l = groundLoot[i];
        if (!l.active) continue;
        const meta = EQUIP_RARITY_META[l.rarity];
        const rIdx = rarityRank(l.rarity);
        const h = meta.pillarHeight * (l.kind === "treasure" ? 1.2 : l.kind === "tome" ? 1.08 : 1.0);
        const w = 0.72 + rIdx * 0.14;
        this.partDummy.position.set(l.x, 0.08, l.z);
        this.partDummy.rotation.set(0, elapsed * 0.8 + i, 0);
        this.partDummy.scale.set(w, h, w);
        this.partDummy.updateMatrix();
        this.lootPillarMesh.setMatrixAt(lc, this.partDummy.matrix);
        this.lootMetas[lc * 4] = rIdx;
        this.lootMetas[lc * 4 + 1] = l.age;
        this.lootMetas[lc * 4 + 2] = i * 1.9;
        this.lootMetas[lc * 4 + 3] = h;
        this.partCol.set(l.colorHex);
        this.lootTints[lc * 3] = this.partCol.r;
        this.lootTints[lc * 3 + 1] = this.partCol.g;
        this.lootTints[lc * 3 + 2] = this.partCol.b;
        lc += 1;
      }
    }
    this.lootPillarMesh.count = lc;
    this.lootPillarMesh.visible = lc > 0;
    if (lc > 0) {
      uploadInstancePrefix(lc, this.lootPillarMesh.instanceMatrix, this.lootMetaAttr, this.lootTintAttr);
    }
  }
}
