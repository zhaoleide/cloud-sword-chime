import * as THREE from "three";
import { ARENA_RADIUS } from "../data/realmsData";
import { getLandRadiusAtAngle } from "../data/stagesData";
import { STAGE_SECONDARY_SCENERY, TOWN_NPCS, TOWN_PORTAL_POS, TOWN_RADIUS } from "../data/worldContentData";
import type { SceneryKey, SecretThemeOverride, StageDefinition } from "../types";
import type { WorldMapSystem } from "../world/WorldMapSystem";
import { type ArchTextureAtlas, createArchTextureAtlas } from "./ArchTextureAtlas";
import {
  ARCH_ACCENT_FRAG,
  ARCH_ACCENT_VERT,
  ARCH_ROOF_FRAG,
  ARCH_ROOF_VERT,
  ARCH_SHADOW_FRAG,
  ARCH_SHADOW_VERT,
  ARCH_STONE_FRAG,
  ARCH_STONE_VERT,
  CAVE_PORTAL_FRAG,
  CAVE_PORTAL_VERT,
  TAIJI_VERT,
  TOWN_PORTAL_FRAG,
  WATERFALL_FRAG,
  WATERFALL_VERT,
} from "./shaders/inkShaders";

const MAX_SECONDARY_SCENERY = 96;
const MAX_ARCH_STONE = 2600;
const MAX_ARCH_PILLAR = 1200;
const MAX_ARCH_ACCENT = 1600;
const MAX_ARCH_ROOF = 420;
const MAX_ARCH_HIP_ROOF = 420;
const MAX_ARCH_SHADOW = 650;
const MAX_WATERFALLS = 12;
const MAX_CAVES = 8;
const MAX_CHESTS = 12;
const MAX_BREAKABLES = 56;

function pushQuad(
  pos: number[],
  uvs: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  ua: [number, number],
  ub: [number, number],
  uc: [number, number],
  ud: [number, number]
): void {
  pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  uvs.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
}

/**
 * Song-Yuan Hip-and-Gable roof (歇山顶 / 庑殿顶) with horizontal central ridge along X,
 * concave juzhe sweep (举折), upturned corner eaves (飞檐翘角), and clean per-face UVs.
 */
function createHipGableRoofGeometry(): THREE.BufferGeometry {
  const rings = 5;
  const pos: number[] = [];
  const uvs: number[] = [];

  const pt = (ux: number, uz: number, t: number): [number, number, number] => {
    const hx = 0.54 * (1 - 0.52 * Math.pow(t, 1.25));
    const hz = 0.54 * Math.pow(1 - t, 1.32);
    const eaveBoost = Math.pow(1 - t, 2.2);
    const corner = Math.abs(ux) > 0.99 && Math.abs(uz) > 0.99 ? 1 : 0;
    const flare = 1 + 0.11 * eaveBoost * corner;
    const y = Math.pow(t, 0.88) + 0.13 * eaveBoost * corner;
    return [ux * hx * flare, y, uz * hz * flare];
  };

  const uScale = (t: number): number => 1 - 0.52 * Math.pow(t, 1.25);
  const wScale = (t: number): number => Math.pow(1 - t, 1.32);

  for (let i = 0; i < rings; i++) {
    const t0 = i / rings;
    const t1 = (i + 1) / rings;
    const us0 = uScale(t0);
    const us1 = uScale(t1);
    const ws0 = wScale(t0);
    const ws1 = wScale(t1);

    // South (+Z) & North (-Z) main long slopes (4 segments with width-matched UVs)
    for (let s = 0; s < 4; s++) {
      const u0 = s / 4;
      const u1 = (s + 1) / 4;
      const sx0 = -1 + 2 * u0;
      const sx1 = -1 + 2 * u1;
      pushQuad(
        pos,
        uvs,
        pt(sx0, 1, t0),
        pt(sx1, 1, t0),
        pt(sx1, 1, t1),
        pt(sx0, 1, t1),
        [0.5 + 0.5 * sx0 * us0, t0],
        [0.5 + 0.5 * sx1 * us0, t0],
        [0.5 + 0.5 * sx1 * us1, t1],
        [0.5 + 0.5 * sx0 * us1, t1]
      );

      const nx0 = 1 - 2 * u0;
      const nx1 = 1 - 2 * u1;
      pushQuad(
        pos,
        uvs,
        pt(nx0, -1, t0),
        pt(nx1, -1, t0),
        pt(nx1, -1, t1),
        pt(nx0, -1, t1),
        [0.5 - 0.5 * nx0 * us0, t0],
        [0.5 - 0.5 * nx1 * us0, t0],
        [0.5 - 0.5 * nx1 * us1, t1],
        [0.5 - 0.5 * nx0 * us1, t1]
      );
    }

    // East (+X) & West (-X) sloped hip end faces (4 segments with width-matched UVs)
    for (let s = 0; s < 4; s++) {
      const u0 = s / 4;
      const u1 = (s + 1) / 4;
      const ez0 = 1 - 2 * u0;
      const ez1 = 1 - 2 * u1;
      pushQuad(
        pos,
        uvs,
        pt(1, ez0, t0),
        pt(1, ez1, t0),
        pt(1, ez1, t1),
        pt(1, ez0, t1),
        [0.5 - 0.5 * ez0 * ws0, t0],
        [0.5 - 0.5 * ez1 * ws0, t0],
        [0.5 - 0.5 * ez1 * ws1, t1],
        [0.5 - 0.5 * ez0 * ws1, t1]
      );

      const wz0 = -1 + 2 * u0;
      const wz1 = -1 + 2 * u1;
      pushQuad(
        pos,
        uvs,
        pt(-1, wz0, t0),
        pt(-1, wz1, t0),
        pt(-1, wz1, t1),
        pt(-1, wz0, t1),
        [0.5 + 0.5 * wz0 * ws0, t0],
        [0.5 + 0.5 * wz1 * ws0, t0],
        [0.5 + 0.5 * wz1 * ws1, t1],
        [0.5 + 0.5 * wz0 * ws1, t1]
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Song-Yuan Octagonal Sweeping Pagoda / Pavilion Roof (八角攒尖飞檐顶).
 * Also serves as jagged axe-cut rock spires when rendered with aRoofStyle = 1.
 */
function createOctagonalRoofGeometry(): THREE.BufferGeometry {
  const rings = 5;
  const sides = 8;
  const pos: number[] = [];
  const uvs: number[] = [];

  const pt = (ang: number, t: number): [number, number, number] => {
    const baseR = 0.56 * Math.pow(1 - t, 1.38) + 0.025 * t;
    const eaveBoost = Math.pow(1 - t, 2.2);
    const r = baseR * (1 + 0.14 * eaveBoost);
    const y = Math.pow(t, 0.92) + 0.13 * eaveBoost;
    return [Math.cos(ang) * r, y, Math.sin(ang) * r];
  };

  for (let i = 0; i < rings; i++) {
    const t0 = i / rings;
    const t1 = (i + 1) / rings;
    for (let j = 0; j < sides; j++) {
      const ang0 = (j / sides) * Math.PI * 2 + Math.PI / sides;
      const ang1 = ((j + 1) / sides) * Math.PI * 2 + Math.PI / sides;
      // Outward CCW winding looking from outside (ang1 -> ang0)
      pushQuad(
        pos,
        uvs,
        pt(ang1, t0),
        pt(ang0, t0),
        pt(ang0, t1),
        pt(ang1, t1),
        [0, t0],
        [1, t0],
        [1, t1],
        [0, t1]
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Song-Yuan Cylindrical Column with carved stone drum base (柱础), entasis taper (卷杀), and dougong capital flare.
 * Origin at base y = 0, height = 1.
 */
function createPillarGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.66, 0.0),
    new THREE.Vector2(0.64, 0.07),
    new THREE.Vector2(0.54, 0.12),
    new THREE.Vector2(0.48, 0.14),
    new THREE.Vector2(0.45, 0.86),
    new THREE.Vector2(0.58, 0.91),
    new THREE.Vector2(0.64, 0.97),
    new THREE.Vector2(0.52, 1.0),
    new THREE.Vector2(0.0, 1.0),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

export class WorldPropsRenderer {
  private readonly atlas: ArchTextureAtlas;
  private readonly sceneryTextures: Record<SceneryKey, THREE.Texture>;
  private readonly secondaryMat: THREE.MeshBasicMaterial;
  private readonly secondaryInst: THREE.InstancedMesh;

  private readonly archStoneMat: THREE.ShaderMaterial;
  private readonly archStoneInst: THREE.InstancedMesh;
  private readonly archStoneColors: Float32Array;
  private readonly archStoneColorAttr: THREE.InstancedBufferAttribute;
  private readonly archStoneMatTypes: Float32Array;
  private readonly archStoneMatTypeAttr: THREE.InstancedBufferAttribute;

  private readonly archPillarInst: THREE.InstancedMesh;
  private readonly archPillarColors: Float32Array;
  private readonly archPillarColorAttr: THREE.InstancedBufferAttribute;
  private readonly archPillarMatTypes: Float32Array;
  private readonly archPillarMatTypeAttr: THREE.InstancedBufferAttribute;

  private readonly archAccentMat: THREE.ShaderMaterial;
  private readonly archAccentInst: THREE.InstancedMesh;
  private readonly archAccentColors: Float32Array;
  private readonly archAccentColorAttr: THREE.InstancedBufferAttribute;
  private readonly archAccentTypes: Float32Array;
  private readonly archAccentTypeAttr: THREE.InstancedBufferAttribute;

  private readonly archRoofMat: THREE.ShaderMaterial;
  private readonly archRoofInst: THREE.InstancedMesh;
  private readonly archRoofColors: Float32Array;
  private readonly archRoofColorAttr: THREE.InstancedBufferAttribute;
  private readonly archRoofStyles: Float32Array;
  private readonly archRoofStyleAttr: THREE.InstancedBufferAttribute;

  private readonly archHipRoofInst: THREE.InstancedMesh;
  private readonly archHipRoofColors: Float32Array;
  private readonly archHipRoofColorAttr: THREE.InstancedBufferAttribute;
  private readonly archHipRoofStyles: Float32Array;
  private readonly archHipRoofStyleAttr: THREE.InstancedBufferAttribute;

  private readonly archShadowMat: THREE.ShaderMaterial;
  private readonly archShadowInst: THREE.InstancedMesh;
  private readonly archShadowStrengths: Float32Array;
  private readonly archShadowStrengthAttr: THREE.InstancedBufferAttribute;

  private readonly waterfallMat: THREE.ShaderMaterial;
  private readonly waterfallInst: THREE.InstancedMesh;

  private readonly cavePortalMat: THREE.ShaderMaterial;
  private readonly cavePortalInst: THREE.InstancedMesh;
  private readonly caveColors: Float32Array;
  private readonly caveColorAttr: THREE.InstancedBufferAttribute;
  private readonly caveExplored: Float32Array;
  private readonly caveExploredAttr: THREE.InstancedBufferAttribute;

  private readonly chestMat: THREE.MeshLambertMaterial;
  private readonly chestInst: THREE.InstancedMesh;
  private readonly chestColors = new THREE.Color();

  private readonly breakableMat: THREE.MeshLambertMaterial;
  private readonly breakableInst: THREE.InstancedMesh;

  private readonly townGroup: THREE.Group;
  private readonly portalMat: THREE.ShaderMaterial;
  private readonly portalDisc: THREE.Mesh;
  private readonly npcMeshes: Array<{ id: string; group: THREE.Group; sprite: THREE.Mesh; ring: THREE.Mesh; baseY: number }> = [];

  private readonly dummy = new THREE.Object3D();
  private readonly tmpCol = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    sceneryTextures: Record<SceneryKey, THREE.Texture>,
    npcTextures: THREE.Texture[]
  ) {
    this.atlas = createArchTextureAtlas();
    this.sceneryTextures = sceneryTextures;

    // 1. Secondary scenery billboard layer (adds multi-species flora/landmarks across the grand world)
    const secGeo = new THREE.PlaneGeometry(1, 1);
    secGeo.translate(0, 0.44, 0);
    this.secondaryMat = new THREE.MeshBasicMaterial({
      map: sceneryTextures.jade_palace ?? sceneryTextures.pine,
      color: new THREE.Color("#FFFFFF"),
      transparent: true,
      depthWrite: false,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });
    this.secondaryInst = new THREE.InstancedMesh(secGeo, this.secondaryMat, MAX_SECONDARY_SCENERY);
    this.secondaryInst.frustumCulled = false;
    this.secondaryInst.renderOrder = 12;
    scene.add(this.secondaryInst);

    // 2. Ground Contact AO & Directional Ink-Wash Cast Shadows (1 InstancedMesh draw call!)
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    this.archShadowStrengths = new Float32Array(MAX_ARCH_SHADOW);
    this.archShadowStrengthAttr = new THREE.InstancedBufferAttribute(this.archShadowStrengths, 1);
    shadowGeo.setAttribute("aShadowStrength", this.archShadowStrengthAttr);
    this.archShadowMat = new THREE.ShaderMaterial({
      uniforms: { uDarkMix: { value: 0 } },
      vertexShader: ARCH_SHADOW_VERT,
      fragmentShader: ARCH_SHADOW_FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.archShadowInst = new THREE.InstancedMesh(shadowGeo, this.archShadowMat, MAX_ARCH_SHADOW);
    this.archShadowInst.frustumCulled = false;
    this.archShadowInst.renderOrder = 4;
    scene.add(this.archShadowInst);

    // 3. 3D Multi-Material Architecture (0=stone, 1=axe-cut rock, 2=timber/pillar, 3=Song-Yuan facade atlas)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.archStoneColors = new Float32Array(MAX_ARCH_STONE * 3);
    this.archStoneColorAttr = new THREE.InstancedBufferAttribute(this.archStoneColors, 3);
    this.archStoneMatTypes = new Float32Array(MAX_ARCH_STONE);
    this.archStoneMatTypeAttr = new THREE.InstancedBufferAttribute(this.archStoneMatTypes, 1);
    boxGeo.setAttribute("aColorTint", this.archStoneColorAttr);
    boxGeo.setAttribute("aMatType", this.archStoneMatTypeAttr);
    this.archStoneMat = new THREE.ShaderMaterial({
      uniforms: {
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uDarkMix: { value: 0 },
        uFacadeTex: { value: this.atlas.facadeTex },
      },
      vertexShader: ARCH_STONE_VERT,
      fragmentShader: ARCH_STONE_FRAG,
      transparent: false,
      depthWrite: true,
    });
    this.archStoneInst = new THREE.InstancedMesh(boxGeo, this.archStoneMat, MAX_ARCH_STONE);
    this.archStoneInst.frustumCulled = false;
    this.archStoneInst.renderOrder = 6;
    scene.add(this.archStoneInst);

    // 3b. Cylindrical Columns with stone drum bases & capitals (shares archStoneMat!)
    const pillarGeo = createPillarGeometry();
    this.archPillarColors = new Float32Array(MAX_ARCH_PILLAR * 3);
    this.archPillarColorAttr = new THREE.InstancedBufferAttribute(this.archPillarColors, 3);
    this.archPillarMatTypes = new Float32Array(MAX_ARCH_PILLAR);
    this.archPillarMatTypeAttr = new THREE.InstancedBufferAttribute(this.archPillarMatTypes, 1);
    pillarGeo.setAttribute("aColorTint", this.archPillarColorAttr);
    pillarGeo.setAttribute("aMatType", this.archPillarMatTypeAttr);
    this.archPillarInst = new THREE.InstancedMesh(pillarGeo, this.archStoneMat, MAX_ARCH_PILLAR);
    this.archPillarInst.frustumCulled = false;
    this.archPillarInst.renderOrder = 6;
    scene.add(this.archPillarInst);

    // 4. Accents: Gilt trim (0), glowing lattice windows/doors (1), hanging palace lanterns (2)
    const accentGeo = new THREE.BoxGeometry(1, 1, 1);
    this.archAccentColors = new Float32Array(MAX_ARCH_ACCENT * 3);
    this.archAccentColorAttr = new THREE.InstancedBufferAttribute(this.archAccentColors, 3);
    this.archAccentTypes = new Float32Array(MAX_ARCH_ACCENT);
    this.archAccentTypeAttr = new THREE.InstancedBufferAttribute(this.archAccentTypes, 1);
    accentGeo.setAttribute("aColorTint", this.archAccentColorAttr);
    accentGeo.setAttribute("aAccentType", this.archAccentTypeAttr);
    this.archAccentMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
        uLatticeTex: { value: this.atlas.latticeTex },
      },
      vertexShader: ARCH_ACCENT_VERT,
      fragmentShader: ARCH_ACCENT_FRAG,
      transparent: false,
      depthWrite: true,
    });
    this.archAccentInst = new THREE.InstancedMesh(accentGeo, this.archAccentMat, MAX_ARCH_ACCENT);
    this.archAccentInst.frustumCulled = false;
    this.archAccentInst.renderOrder = 7;
    scene.add(this.archAccentInst);

    // 5. Shared Song-Yuan Glazed Tiled Roof Material (with circular lotus 瓦当 & rock spire mode)
    this.archRoofMat = new THREE.ShaderMaterial({
      uniforms: {
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uDarkMix: { value: 0 },
        uRoofTex: { value: this.atlas.roofTileTex },
      },
      vertexShader: ARCH_ROOF_VERT,
      fragmentShader: ARCH_ROOF_FRAG,
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

    // 5a. Octagonal Sweeping Pagoda / Pavilion Roofs & Cliff Rock Spires
    const octRoofGeo = createOctagonalRoofGeometry();
    this.archRoofColors = new Float32Array(MAX_ARCH_ROOF * 3);
    this.archRoofColorAttr = new THREE.InstancedBufferAttribute(this.archRoofColors, 3);
    this.archRoofStyles = new Float32Array(MAX_ARCH_ROOF);
    this.archRoofStyleAttr = new THREE.InstancedBufferAttribute(this.archRoofStyles, 1);
    octRoofGeo.setAttribute("aColorTint", this.archRoofColorAttr);
    octRoofGeo.setAttribute("aRoofStyle", this.archRoofStyleAttr);
    this.archRoofInst = new THREE.InstancedMesh(octRoofGeo, this.archRoofMat, MAX_ARCH_ROOF);
    this.archRoofInst.frustumCulled = false;
    this.archRoofInst.renderOrder = 8;
    scene.add(this.archRoofInst);

    // 5b. Hip-and-Gable Curved Hall Roofs (歇山顶 / 庑殿顶)
    const hipRoofGeo = createHipGableRoofGeometry();
    this.archHipRoofColors = new Float32Array(MAX_ARCH_HIP_ROOF * 3);
    this.archHipRoofColorAttr = new THREE.InstancedBufferAttribute(this.archHipRoofColors, 3);
    this.archHipRoofStyles = new Float32Array(MAX_ARCH_HIP_ROOF);
    this.archHipRoofStyleAttr = new THREE.InstancedBufferAttribute(this.archHipRoofStyles, 1);
    hipRoofGeo.setAttribute("aColorTint", this.archHipRoofColorAttr);
    hipRoofGeo.setAttribute("aRoofStyle", this.archHipRoofStyleAttr);
    this.archHipRoofInst = new THREE.InstancedMesh(hipRoofGeo, this.archRoofMat, MAX_ARCH_HIP_ROOF);
    this.archHipRoofInst.frustumCulled = false;
    this.archHipRoofInst.renderOrder = 8;
    scene.add(this.archHipRoofInst);

    // 6. Animated Cliffside Waterfalls
    const wfGeo = new THREE.PlaneGeometry(1, 1);
    wfGeo.translate(0, 0.5, 0);
    this.waterfallMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterColor: { value: new THREE.Color("#B8DCD8") },
      },
      vertexShader: WATERFALL_VERT,
      fragmentShader: WATERFALL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.waterfallInst = new THREE.InstancedMesh(wfGeo, this.waterfallMat, MAX_WATERFALLS);
    this.waterfallInst.frustumCulled = false;
    this.waterfallInst.renderOrder = 10;
    this.waterfallInst.visible = false;
    scene.add(this.waterfallInst);

    // 7. Glowing Arched Secret Cave Portals
    const caveGeo = new THREE.PlaneGeometry(1, 1);
    caveGeo.translate(0, 0.5, 0);
    this.caveColors = new Float32Array(MAX_CAVES * 3);
    this.caveColorAttr = new THREE.InstancedBufferAttribute(this.caveColors, 3);
    this.caveExplored = new Float32Array(MAX_CAVES);
    this.caveExploredAttr = new THREE.InstancedBufferAttribute(this.caveExplored, 1);
    caveGeo.setAttribute("aColorTint", this.caveColorAttr);
    caveGeo.setAttribute("aExplored", this.caveExploredAttr);
    this.cavePortalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: CAVE_PORTAL_VERT,
      fragmentShader: CAVE_PORTAL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cavePortalInst = new THREE.InstancedMesh(caveGeo, this.cavePortalMat, MAX_CAVES);
    this.cavePortalInst.frustumCulled = false;
    this.cavePortalInst.renderOrder = 11;
    this.cavePortalInst.visible = false;
    scene.add(this.cavePortalInst);

    // 8. Interactive 3D Treasure Chests
    const chestGeo = new THREE.BoxGeometry(1.5, 1.0, 1.1);
    chestGeo.translate(0, 0.5, 0);
    this.chestMat = new THREE.MeshLambertMaterial({ color: "#FFFFFF" });
    this.chestInst = new THREE.InstancedMesh(chestGeo, this.chestMat, MAX_CHESTS);
    this.chestInst.setColorAt(0, new THREE.Color("#FFFFFF"));
    this.chestInst.frustumCulled = false;
    this.chestInst.renderOrder = 15;
    this.chestInst.visible = false;
    scene.add(this.chestInst);

    // 9. Interactive Breakable Props
    const brkGeo = new THREE.CylinderGeometry(0.46, 0.62, 1.25, 8);
    brkGeo.translate(0, 0.62, 0);
    this.breakableMat = new THREE.MeshLambertMaterial({ color: "#FFFFFF" });
    this.breakableInst = new THREE.InstancedMesh(brkGeo, this.breakableMat, MAX_BREAKABLES);
    this.breakableInst.setColorAt(0, new THREE.Color("#FFFFFF"));
    this.breakableInst.frustumCulled = false;
    this.breakableInst.renderOrder = 14;
    this.breakableInst.visible = false;
    scene.add(this.breakableInst);

    // 10. Town-only group: 5 Interactive Song-Yuan NPCs + Swirling Mountain Gate Portal
    this.townGroup = new THREE.Group();
    scene.add(this.townGroup);

    const portalGeo = new THREE.PlaneGeometry(11.4, 11.4);
    portalGeo.rotateX(-Math.PI / 2);
    this.portalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: TAIJI_VERT,
      fragmentShader: TOWN_PORTAL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.portalDisc = new THREE.Mesh(portalGeo, this.portalMat);
    this.portalDisc.position.set(TOWN_PORTAL_POS.x, 1.01, TOWN_PORTAL_POS.z);
    this.portalDisc.renderOrder = 11;
    this.townGroup.add(this.portalDisc);

    const npcQuad = new THREE.PlaneGeometry(3.25, 3.25);
    npcQuad.translate(0, 1.56, 0);
    const ringGeo = new THREE.RingGeometry(1.15, 1.48, 28);
    ringGeo.rotateX(-Math.PI / 2);

    for (const npc of TOWN_NPCS) {
      const grp = new THREE.Group();
      const tex = npcTextures[Math.min(npcTextures.length - 1, npc.spriteTier)] ?? npcTextures[0];
      const sp = new THREE.Mesh(
        npcQuad,
        new THREE.MeshBasicMaterial({
          map: tex,
          color: new THREE.Color(npc.robeTint),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      sp.renderOrder = 18;
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(npc.color),
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      ring.position.y = 0.06;
      grp.add(ring);
      grp.add(sp);
      const baseY = npc.id === "envoy_tianshu" ? 0.96 : 0;
      grp.position.set(npc.x, baseY, npc.z);
      this.townGroup.add(grp);
      this.npcMeshes.push({ id: npc.id, group: grp, sprite: sp, ring, baseY });
    }
  }

  private pushStone(
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string,
    matType = 0
  ): number {
    if (idx >= MAX_ARCH_STONE) return idx;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archStoneInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archStoneColors[idx * 3] = this.tmpCol.r;
    this.archStoneColors[idx * 3 + 1] = this.tmpCol.g;
    this.archStoneColors[idx * 3 + 2] = this.tmpCol.b;
    this.archStoneMatTypes[idx] = matType;
    return idx + 1;
  }

  private pushPillar(
    idx: number,
    x: number,
    baseY: number,
    z: number,
    radius: number,
    height: number,
    colorHex: string,
    matType = 2
  ): number {
    if (idx >= MAX_ARCH_PILLAR) return idx;
    this.dummy.position.set(x, baseY, z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(radius, height, radius);
    this.dummy.updateMatrix();
    this.archPillarInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archPillarColors[idx * 3] = this.tmpCol.r;
    this.archPillarColors[idx * 3 + 1] = this.tmpCol.g;
    this.archPillarColors[idx * 3 + 2] = this.tmpCol.b;
    this.archPillarMatTypes[idx] = matType;
    return idx + 1;
  }

  private pushAccent(
    idx: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string,
    accentType = 0
  ): number {
    if (idx >= MAX_ARCH_ACCENT) return idx;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archAccentInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archAccentColors[idx * 3] = this.tmpCol.r;
    this.archAccentColors[idx * 3 + 1] = this.tmpCol.g;
    this.archAccentColors[idx * 3 + 2] = this.tmpCol.b;
    this.archAccentTypes[idx] = accentType;
    return idx + 1;
  }

  private pushOctRoof(
    idx: number,
    x: number,
    baseY: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string,
    roofStyle = 0
  ): number {
    if (idx >= MAX_ARCH_ROOF) return idx;
    this.dummy.position.set(x, baseY, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archRoofInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archRoofColors[idx * 3] = this.tmpCol.r;
    this.archRoofColors[idx * 3 + 1] = this.tmpCol.g;
    this.archRoofColors[idx * 3 + 2] = this.tmpCol.b;
    this.archRoofStyles[idx] = roofStyle;
    return idx + 1;
  }

  private pushHipRoof(
    idx: number,
    x: number,
    baseY: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    colorHex: string,
    roofStyle = 0
  ): number {
    if (idx >= MAX_ARCH_HIP_ROOF) return idx;
    this.dummy.position.set(x, baseY, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    this.archHipRoofInst.setMatrixAt(idx, this.dummy.matrix);
    this.tmpCol.set(colorHex);
    this.archHipRoofColors[idx * 3] = this.tmpCol.r;
    this.archHipRoofColors[idx * 3 + 1] = this.tmpCol.g;
    this.archHipRoofColors[idx * 3 + 2] = this.tmpCol.b;
    this.archHipRoofStyles[idx] = roofStyle;
    return idx + 1;
  }

  private pushShadow(
    idx: number,
    x: number,
    baseY: number,
    z: number,
    sx: number,
    sz: number,
    rotY: number,
    strength = 1.0
  ): number {
    if (idx >= MAX_ARCH_SHADOW) return idx;
    this.dummy.position.set(x, baseY + 0.06, z);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(sx, 1, sz);
    this.dummy.updateMatrix();
    this.archShadowInst.setMatrixAt(idx, this.dummy.matrix);
    this.archShadowStrengths[idx] = strength;
    return idx + 1;
  }

  syncWorld(worldMap: WorldMapSystem, stage: StageDefinition, secretTheme: SecretThemeOverride | null): void {
    this.townGroup.visible = worldMap.isTown;
    const isDark = !worldMap.isTown && (secretTheme ? secretTheme.baseDarkness > 0.45 : stage.baseDarkness > 0.45);
    const fogHex = worldMap.isTown ? "#DED7C6" : secretTheme?.tintFog ?? stage.tintFog;
    this.archStoneMat.uniforms.uFogColor.value.set(fogHex);
    this.archStoneMat.uniforms.uDarkMix.value = isDark ? 1 : 0;
    this.archRoofMat.uniforms.uFogColor.value.set(fogHex);
    this.archRoofMat.uniforms.uDarkMix.value = isDark ? 1 : 0;
    this.archShadowMat.uniforms.uDarkMix.value = isDark ? 1 : 0;

    const stoneBase = worldMap.isTown
      ? "#CFC7B4"
      : stage.world === "demon" && !secretTheme
        ? "#4C403D"
        : secretTheme?.baseDarkness && secretTheme.baseDarkness > 0.5
          ? "#434A63"
          : stage.world === "divine"
            ? "#4A5673"
            : "#CFC7B5";
    const stoneDark = worldMap.isTown
      ? "#9C927E"
      : isDark
        ? "#2D3040"
        : "#9B917E";
    const defaultRoof = worldMap.isTown
      ? "#2C6B6C"
      : stage.world === "demon" && !secretTheme
        ? "#5E2620"
        : stage.world === "divine"
          ? "#2B3F72"
          : "#346462";
    const pierWood = "#9B6D43";
    const pierDark = "#694526";
    const timberDark = "#382218";
    const vermilion = stage.world === "divine" && !worldMap.isTown ? "#4D5A82" : "#8E3526";
    const isWoodBridgeTheme = worldMap.isTown || stage.id === "bamboo" || stage.id === "jade_lotus";
    const accentHex = worldMap.isTown
      ? "#D6AE45"
      : secretTheme?.archAccentColor ?? stage.accentColor;

    // Secondary scenery billboards spread across the massive continent (excluding buildings/platforms/caves!)
    const secKey: SceneryKey = worldMap.isTown
      ? "bamboo"
      : secretTheme?.secondaryScenery ?? STAGE_SECONDARY_SCENERY[stage.id] ?? "pine";
    this.secondaryMat.map = this.sceneryTextures[secKey] ?? this.sceneryTextures.pine;
    this.secondaryMat.color.set(worldMap.isTown ? "#DFEBDF" : secretTheme ? "#FFFFFF" : stage.tintPine);
    this.secondaryMat.needsUpdate = true;

    const activeRadius = worldMap.isTown ? TOWN_RADIUS : ARENA_RADIUS;
    const rimStyle = worldMap.isTown ? 0 : secretTheme?.rimStyle ?? stage.rimStyle;
    let secCount = 0;
    for (let i = 0; i < 220 && secCount < MAX_SECONDARY_SCENERY; i++) {
      const a = i * 2.3999632 + 0.41;
      const r = Math.sqrt((i + 0.5) / 220) * (activeRadius - 18);
      if (r < (worldMap.isTown ? 36 : 32)) continue;
      const landR = getLandRadiusAtAngle(a, rimStyle, activeRadius, worldMap.hasCoastalBay) - 12;
      if (r > landR) continue;
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      if (Math.abs(sx) < 16 && Math.abs(sz) < 34) continue;
      if (worldMap.isSceneryBlocked(sx, sz)) continue;
      const size = (worldMap.isTown ? 9.0 : 12.2) + (i % 4) * 2.2;
      this.dummy.position.set(sx, -0.35, sz);
      this.dummy.rotation.set(0, Math.sin(i * 1.9) * 0.16, 0);
      this.dummy.scale.set(i % 2 === 0 ? size : -size, size, 1);
      this.dummy.updateMatrix();
      this.secondaryInst.setMatrixAt(secCount++, this.dummy.matrix);
    }
    this.secondaryInst.count = secCount;
    this.secondaryInst.instanceMatrix.needsUpdate = true;

    // 3D Platforms, Arched Bridges, Piers, Palaces, Pagodas, Pavilions, Corridors, Fortress Walls, Watchtowers, Ruins & Caves
    let sIdx = 0;
    let pIdx = 0;
    let aIdx = 0;
    let rIdx = 0;
    let hrIdx = 0;
    let shIdx = 0;

    for (const p of worldMap.platforms) {
      const isPier = p.style === "pier";
      const isBridge = p.style === "bridge";
      const trimCol = p.accentColor ?? accentHex;

      if (isPier) {
        // Elevated wooden coastal pier deck (matType 2 = timber planks) + submerged cylindrical pilings strictly UNDER deck!
        shIdx = this.pushShadow(shIdx, p.x, -1.36, p.z, p.rx * 2.25, p.rz * 2.25, 0, 0.72);
        sIdx = this.pushStone(sIdx, p.x, p.height - 0.25, p.z, p.rx * 2, 0.52, p.rz * 2, 0, pierWood, 2);
        const pilingH = p.height + 2.2;
        const pilingBaseY = p.height - 0.50 - pilingH;
        for (const ox of [-p.rx + 1.4, 0, p.rx - 1.4]) {
          for (const oz of [-p.rz + 1.4, p.rz - 1.4]) {
            pIdx = this.pushPillar(pIdx, p.x + ox, pilingBaseY, p.z + oz, 0.65, pilingH, pierDark, 2);
          }
        }
        // Slender cylindrical railing posts + gilt rails + warm hanging pier lanterns
        for (const ox of [-p.rx + 1.0, p.rx - 1.0]) {
          for (const oz of [-p.rz + 1.0, 0, p.rz - 1.0]) {
            pIdx = this.pushPillar(pIdx, p.x + ox, p.height, p.z + oz, 0.36, 1.15, pierDark, 2);
          }
        }
        aIdx = this.pushAccent(aIdx, p.x, p.height + 0.88, p.z + p.rz - 0.5, p.rx * 1.94, 0.18, 0.28, 0, trimCol, 0);
        aIdx = this.pushAccent(aIdx, p.x, p.height + 0.88, p.z - p.rz + 0.5, p.rx * 1.94, 0.18, 0.28, 0, trimCol, 0);
        aIdx = this.pushAccent(aIdx, p.x - p.rx + 1.0, p.height + 1.45, p.z + p.rz - 1.0, 0.62, 0.82, 0.62, 0, "#FFD46A", 2);
        aIdx = this.pushAccent(aIdx, p.x + p.rx - 1.0, p.height + 1.45, p.z - p.rz + 1.0, 0.62, 0.82, 0.62, 0, "#FFD46A", 2);
      } else if (isBridge) {
        const horiz = p.rx >= p.rz;
        const deckMat = isWoodBridgeTheme ? 2 : 0;
        const deckCol = isWoodBridgeTheme ? pierWood : stoneBase;
        const railCol = isWoodBridgeTheme ? pierDark : stoneDark;
        // Ground/water shadow under bridge span
        shIdx = this.pushShadow(shIdx, p.x, 0, p.z, p.rx * 2.28, p.rz * 2.28, 0, 0.78);
        // Walkable elevated bridge deck
        sIdx = this.pushStone(sIdx, p.x, p.height - 0.24, p.z, p.rx * 2, 0.48, p.rz * 2, 0, deckCol, deckMat);

        if (horiz) {
          // Stepped abutment piers cleanly inset below bridge deck underside
          for (const ox of [-p.rx * 0.74, 0, p.rx * 0.74]) {
            const pierTop = Math.max(0.1, p.height - 0.50);
            sIdx = this.pushStone(sIdx, p.x + ox, pierTop * 0.5 - 0.16, p.z, 2.6, pierTop + 0.32, p.rz * 1.76, 0, stoneDark, 0);
            sIdx = this.pushStone(sIdx, p.x + ox, pierTop * 0.65, p.z, 4.4, Math.max(0.2, pierTop * 0.36), p.rz * 1.72, 0, stoneDark, 0);
          }
          // Low carved balustrades + cylindrical marble/timber newel posts + hanging bridgehead lanterns
          sIdx = this.pushStone(sIdx, p.x, p.height + 0.36, p.z - p.rz + 0.4, p.rx * 1.96, 0.72, 0.56, 0, railCol, deckMat);
          sIdx = this.pushStone(sIdx, p.x, p.height + 0.36, p.z + p.rz - 0.4, p.rx * 1.96, 0.72, 0.56, 0, railCol, deckMat);
          aIdx = this.pushAccent(aIdx, p.x, p.height + 0.76, p.z - p.rz + 0.4, p.rx * 1.98, 0.14, 0.66, 0, trimCol, 0);
          aIdx = this.pushAccent(aIdx, p.x, p.height + 0.76, p.z + p.rz - 0.4, p.rx * 1.98, 0.14, 0.66, 0, trimCol, 0);
          const nPosts = Math.max(4, Math.floor(p.rx / 5.5) + 1);
          for (let k = 0; k < nPosts; k++) {
            const ox = -p.rx + 0.8 + (k / (nPosts - 1)) * (p.rx * 2 - 1.6);
            const isEnd = k === 0 || k === nPosts - 1;
            for (const sideZ of [-p.rz + 0.55, p.rz - 0.55]) {
              pIdx = this.pushPillar(pIdx, p.x + ox, p.height, p.z + sideZ, isEnd ? 0.62 : 0.42, isEnd ? 2.2 : 1.35, railCol, deckMat);
              if (isEnd) {
                aIdx = this.pushAccent(aIdx, p.x + ox, p.height + 2.55, p.z + sideZ, 0.72, 0.88, 0.72, 0, "#FFD46A", 2);
              }
            }
          }
        } else {
          for (const oz of [-p.rz * 0.74, 0, p.rz * 0.74]) {
            const pierTop = Math.max(0.1, p.height - 0.50);
            sIdx = this.pushStone(sIdx, p.x, pierTop * 0.5 - 0.16, p.z + oz, p.rx * 1.76, pierTop + 0.32, 2.6, 0, stoneDark, 0);
            sIdx = this.pushStone(sIdx, p.x, pierTop * 0.65, p.z + oz, p.rx * 1.72, Math.max(0.2, pierTop * 0.36), 4.4, 0, stoneDark, 0);
          }
          sIdx = this.pushStone(sIdx, p.x - p.rx + 0.4, p.height + 0.36, p.z, 0.56, 0.72, p.rz * 1.96, 0, railCol, deckMat);
          sIdx = this.pushStone(sIdx, p.x + p.rx - 0.4, p.height + 0.36, p.z, 0.56, 0.72, p.rz * 1.96, 0, railCol, deckMat);
          aIdx = this.pushAccent(aIdx, p.x - p.rx + 0.4, p.height + 0.76, p.z, 0.66, 0.14, p.rz * 1.98, 0, trimCol, 0);
          aIdx = this.pushAccent(aIdx, p.x + p.rx - 0.4, p.height + 0.76, p.z, 0.66, 0.14, p.rz * 1.98, 0, trimCol, 0);
          const nPosts = Math.max(4, Math.floor(p.rz / 5.5) + 1);
          for (let k = 0; k < nPosts; k++) {
            const oz = -p.rz + 0.8 + (k / (nPosts - 1)) * (p.rz * 2 - 1.6);
            const isEnd = k === 0 || k === nPosts - 1;
            for (const sideX of [-p.rx + 0.55, p.rx - 0.55]) {
              pIdx = this.pushPillar(pIdx, p.x + sideX, p.height, p.z + oz, isEnd ? 0.62 : 0.42, isEnd ? 2.2 : 1.35, railCol, deckMat);
              if (isEnd) {
                aIdx = this.pushAccent(aIdx, p.x + sideX, p.height + 2.55, p.z + oz, 0.72, 0.88, 0.72, 0, "#FFD46A", 2);
              }
            }
          }
        }
      } else {
        const deckMat = p.style === "cliff_terrace" ? 1 : 0;
        const deckCol = stoneBase;
        shIdx = this.pushShadow(shIdx, p.x, 0, p.z, p.rx * 2.16, p.rz * 2.16, 0, 0.55);
        sIdx = this.pushStone(sIdx, p.x, p.height * 0.5 - 0.08, p.z, p.rx * 2, p.height + 0.16, p.rz * 2, 0, deckCol, deckMat);
        // Non-coplanar proud moldings eliminating Z-fighting against stone deck edges
        aIdx = this.pushAccent(aIdx, p.x, p.height + 0.05, p.z + p.rz + 0.06, p.rx * 2 + 0.24, 0.14, 0.26, 0, trimCol, 0);
        aIdx = this.pushAccent(aIdx, p.x, p.height + 0.05, p.z - p.rz - 0.06, p.rx * 2 + 0.24, 0.14, 0.26, 0, trimCol, 0);
        const dir = p.rampDir ?? "south";
        const steps = 4;
        if (dir === "south") {
          const stairW = Math.min(p.rx * 1.35, 16.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sz = p.z + p.rz + frac * p.rampLen;
            sIdx = this.pushStone(sIdx, p.x, sh * 0.5 - 0.04, sz, stairW, sh + 0.08, p.rampLen / steps + 0.2, 0, stoneDark, 0);
          }
        } else if (dir === "north") {
          const stairW = Math.min(p.rx * 1.35, 16.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sz = p.z - p.rz - frac * p.rampLen;
            sIdx = this.pushStone(sIdx, p.x, sh * 0.5 - 0.04, sz, stairW, sh + 0.08, p.rampLen / steps + 0.2, 0, stoneDark, 0);
          }
        } else if (dir === "east") {
          const stairW = Math.min(p.rz * 1.35, 15.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sx = p.x + p.rx + frac * p.rampLen;
            sIdx = this.pushStone(sIdx, sx, sh * 0.5 - 0.04, p.z, p.rampLen / steps + 0.2, sh + 0.08, stairW, 0, stoneDark, 0);
          }
        } else if (dir === "west") {
          const stairW = Math.min(p.rz * 1.35, 15.0);
          for (let k = 0; k < steps; k++) {
            const frac = (k + 0.5) / steps;
            const sh = p.height * (1 - frac * 0.85);
            const sx = p.x - p.rx - frac * p.rampLen;
            sIdx = this.pushStone(sIdx, sx, sh * 0.5 - 0.04, p.z, p.rampLen / steps + 0.2, sh + 0.08, stairW, 0, stoneDark, 0);
          }
        }
      }
    }

    for (const ob of worldMap.obstacles) {
      const baseH = ob.kind === "boat" ? -1.18 : worldMap.getTerrainHeight(ob.x, ob.z);
      const col = ob.color ?? stoneBase;
      const roofCol = ob.roofColor ?? defaultRoof;

      if (ob.kind === "palace") {
        // Grand Song-Yuan Hall (殿宇): Sumeru plinth + facade atlas + 6 cylindrical colonnade pillars + plaque + lattice doors/windows + double Hip-and-Gable roofs
        const w = ob.width ?? 22;
        const d = ob.depth ?? 13;
        const h = ob.height;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, w + 7.5, d + 7.5, 0, 1.0);
        // Double Sumeru plinth + front entry steps
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.45, ob.z, w + 4.4, 0.9, d + 4.2, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.25, ob.z, w + 2.8, 0.72, d + 2.8, 0, stoneBase, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.42, ob.z + d * 0.5 + 2.3, Math.min(6.4, w * 0.30), 0.84, 1.6, 0, stoneBase, 0);
        // Lower & upper hall walls (matType 3 = Song-Yuan facade atlas!)
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.6 + h * 0.31, ob.z, w * 0.84, h * 0.62, d * 0.78, 0, col, 3);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.6 + h * 0.76, ob.z, w * 0.64, h * 0.28, d * 0.58, 0, col, 3);
        // Dark timber dougong eaves cornice strips under both roofs
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.6 + h * 0.58, ob.z, w * 0.94, 0.52, d * 0.88, 0, timberDark, 2);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.6 + h * 0.88, ob.z, w * 0.72, 0.46, d * 0.66, 0, timberDark, 2);
        // 6 front cylindrical veranda columns + 2 rear corner columns
        const colBaseY = baseH + 1.6;
        const colH = h * 0.57;
        for (const pxOff of [-0.42, -0.26, -0.10, 0.10, 0.26, 0.42]) {
          pIdx = this.pushPillar(pIdx, ob.x + w * pxOff, colBaseY, ob.z + d * 0.46, 0.68, colH, vermilion, 2);
        }
        pIdx = this.pushPillar(pIdx, ob.x - w * 0.42, colBaseY, ob.z - d * 0.42, 0.68, colH, vermilion, 2);
        pIdx = this.pushPillar(pIdx, ob.x + w * 0.42, colBaseY, ob.z - d * 0.42, 0.68, colH, vermilion, 2);
        // Glowing Song-Yuan lattice grand doorway & 4 flanking lattice windows (accentType 1)
        const doorW = Math.min(4.8, w * 0.22);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 3.45, ob.z + d * 0.405, doorW, 3.6, 0.34, 0, "#FFD882", 1);
        for (const wxOff of [-0.33, -0.18, 0.18, 0.33]) {
          aIdx = this.pushAccent(aIdx, ob.x + w * wxOff, baseH + 3.7, ob.z + d * 0.40, 1.85, 2.05, 0.32, 0, "#FFE090", 1);
        }
        // Black-lacquer carved plaque (匾额) with gilt border centered above grand doorway
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.6 + h * 0.48, ob.z + d * 0.47, doorW * 0.88, 1.05, 0.34, 0, "#1C1410", 2);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 1.6 + h * 0.48, ob.z + d * 0.47 + 0.19, doorW * 0.80, 0.78, 0.10, 0, "#E0B44A", 0);
        // Twin hanging palace lanterns flanking entrance veranda (accentType 2)
        aIdx = this.pushAccent(aIdx, ob.x - w * 0.12, baseH + 1.6 + h * 0.44, ob.z + d * 0.50, 0.72, 1.08, 0.72, 0, "#FF8A3E", 2);
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.12, baseH + 1.6 + h * 0.44, ob.z + d * 0.50, 0.72, 1.08, 0.72, 0, "#FF8A3E", 2);
        // Double curved Hip-and-Gable roofs (歇山重檐) + golden ridge beam (正脊) + twin chiwen finials (吻兽)
        hrIdx = this.pushHipRoof(hrIdx, ob.x, baseH + 1.6 + h * 0.56, ob.z, w * 1.16, h * 0.36, d * 1.24, 0, roofCol, 0);
        hrIdx = this.pushHipRoof(hrIdx, ob.x, baseH + 1.6 + h * 0.87, ob.z, w * 0.90, h * 0.42, d * 0.96, 0, roofCol, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 1.6 + h * 1.29, ob.z, w * 0.44, 0.48, 0.62, 0, "#E5BD52", 0);
        aIdx = this.pushAccent(aIdx, ob.x - w * 0.22, baseH + 1.6 + h * 1.33, ob.z, 0.78, 1.25, 0.72, 0, "#F2CC5C", 0);
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.22, baseH + 1.6 + h * 1.33, ob.z, 0.78, 1.25, 0.72, 0, "#F2CC5C", 0);
      } else if (ob.kind === "pagoda") {
        // 4-tier Octagonal Curved-Eave Pagoda (重檐八角宝塔) with corner columns, lattice windows & eaves lanterns
        const tiers = 4;
        const baseW = ob.radius * 1.9;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, baseW * 1.9, baseW * 1.9, 0, 1.0);
        let curY = baseH;
        sIdx = this.pushStone(sIdx, ob.x, curY + 0.45, ob.z, baseW + 2.8, 0.9, baseW + 2.8, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, curY + 1.15, ob.z, baseW + 1.4, 0.6, baseW + 1.4, 0, stoneBase, 0);
        curY += 1.45;
        const tierH = (ob.height - 3.6) / tiers;
        for (let t = 0; t < tiers; t++) {
          const shrink = 1 - t * 0.17;
          const tw = baseW * shrink;
          sIdx = this.pushStone(sIdx, ob.x, curY + tierH * 0.44, ob.z, tw, tierH * 0.88, tw, 0, col, 3);
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              pIdx = this.pushPillar(pIdx, ob.x + sx * tw * 0.49, curY, ob.z + sz * tw * 0.49, 0.34, tierH * 0.88, vermilion, 2);
            }
          }
          // Glowing lattice windows on front/sides
          aIdx = this.pushAccent(aIdx, ob.x, curY + tierH * 0.42, ob.z + tw * 0.515, tw * 0.32, tierH * 0.46, 0.28, 0, "#FFD87A", 1);
          aIdx = this.pushAccent(aIdx, ob.x - tw * 0.515, curY + tierH * 0.42, ob.z, 0.28, tierH * 0.44, tw * 0.28, 0, "#FFD87A", 1);
          aIdx = this.pushAccent(aIdx, ob.x + tw * 0.515, curY + tierH * 0.42, ob.z, 0.28, tierH * 0.44, tw * 0.28, 0, "#FFD87A", 1);
          // Octagonal curved upturned pagoda roof
          rIdx = this.pushOctRoof(rIdx, ob.x, curY + tierH * 0.76, ob.z, tw * 1.66, tierH * 0.64, tw * 1.66, 0, roofCol, 0);
          // Hanging corner eaves lanterns on lower 3 tiers
          if (t < 3) {
            aIdx = this.pushAccent(aIdx, ob.x - tw * 0.68, curY + tierH * 0.70, ob.z + tw * 0.68, 0.48, 0.66, 0.48, 0, "#FF8A3E", 2);
            aIdx = this.pushAccent(aIdx, ob.x + tw * 0.68, curY + tierH * 0.70, ob.z + tw * 0.68, 0.48, 0.66, 0.48, 0, "#FF8A3E", 2);
          }
          curY += tierH;
        }
        // Ringed golden lotus spire finial (宝刹)
        pIdx = this.pushPillar(pIdx, ob.x, curY, ob.z, 0.48, 3.6, "#E8C054", 0);
        aIdx = this.pushAccent(aIdx, ob.x, curY + 3.4, ob.z, 0.85, 0.85, 0.85, 0, "#FFE072", 0);
      } else if (ob.kind === "pavilion") {
        // Hexagonal/Octagonal Curved-Eave Pavilion (八角飞檐亭) with 6 vermilion cylindrical columns & hanging lantern
        const r = ob.radius * 0.88;
        const h = ob.height;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, r * 3.1, r * 3.1, 0, 0.92);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.35, ob.z, r * 2.4, 0.7, r * 2.4, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.78, ob.z, r * 2.05, 0.28, r * 2.05, 0, stoneBase, 0);
        // Wooden waist railings (美人靠)
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.32, ob.z - r * 0.82, r * 1.45, 0.62, 0.32, 0, vermilion, 2);
        sIdx = this.pushStone(sIdx, ob.x - r * 0.82, baseH + 1.32, ob.z, 0.32, 0.62, r * 1.35, 0, vermilion, 2);
        sIdx = this.pushStone(sIdx, ob.x + r * 0.82, baseH + 1.32, ob.z, 0.32, 0.62, r * 1.35, 0, vermilion, 2);
        // 6 vermilion cylindrical columns arranged in a hexagon ring
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
          pIdx = this.pushPillar(pIdx, ob.x + Math.cos(ang) * r * 0.88, baseH + 0.92, ob.z + Math.sin(ang) * r * 0.88, 0.44, h * 0.72, vermilion, 2);
        }
        // Dark timber eaves frieze ring
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.92 + h * 0.69, ob.z, r * 1.98, 0.42, r * 1.98, 0, timberDark, 2);
        // Octagonal curved upturned roof + hanging palace lantern + lotus spire
        rIdx = this.pushOctRoof(rIdx, ob.x, baseH + 0.92 + h * 0.70, ob.z, r * 3.15, h * 0.56, r * 3.15, 0, roofCol, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.92 + h * 0.56, ob.z, 0.86, 1.05, 0.86, 0, "#FF9442", 2);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.92 + h * 1.28, ob.z, 0.68, 0.96, 0.68, 0, "#E8C054", 0);
      } else if (ob.kind === "house") {
        // Song-Yuan Residence (宋元民居阁楼): facade atlas + porch columns + lattice door/windows + Hip-and-Gable roof
        const w = ob.width ?? 10;
        const d = ob.depth ?? 7.8;
        const h = ob.height;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, w + 4.0, d + 4.0, 0, 0.90);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.35, ob.z, w + 1.2, 0.7, d + 1.2, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.7 + h * 0.42, ob.z, w * 0.90, h * 0.84, d * 0.86, 0, col, 3);
        // 2 front porch cylindrical columns
        pIdx = this.pushPillar(pIdx, ob.x - w * 0.22, baseH + 0.7, ob.z + d * 0.47, 0.36, h * 0.74, vermilion, 2);
        pIdx = this.pushPillar(pIdx, ob.x + w * 0.22, baseH + 0.7, ob.z + d * 0.47, 0.36, h * 0.74, vermilion, 2);
        // Glowing lattice door & 2 flanking lattice windows
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 1.98, ob.z + d * 0.44, 1.95, 2.35, 0.30, 0, "#FFD882", 1);
        aIdx = this.pushAccent(aIdx, ob.x - w * 0.32, baseH + 2.45, ob.z + d * 0.44, 1.45, 1.35, 0.28, 0, "#FFE090", 1);
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.32, baseH + 2.45, ob.z + d * 0.44, 1.45, 1.35, 0.28, 0, "#FFE090", 1);
        // Hanging doorway lantern
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 3.45, ob.z + d * 0.50, 0.52, 0.72, 0.52, 0, "#FF8A3E", 2);
        // Curved Hip-and-Gable roof + ridge beam
        hrIdx = this.pushHipRoof(hrIdx, ob.x, baseH + 0.7 + h * 0.75, ob.z, w * 1.24, h * 0.56, d * 1.28, 0, roofCol, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.7 + h * 1.29, ob.z, w * 0.50, 0.34, 0.42, 0, "#D9B864", 0);
      } else if (ob.kind === "corridor") {
        // Covered Song-Yuan Gallery Corridor (飞檐游廊) with cylindrical columns & rotated Hip-and-Gable roof
        const w = ob.width ?? 5.5;
        const d = ob.depth ?? 22;
        const h = ob.height;
        const alongZ = d >= w;
        const len = alongZ ? d : w;
        const span = alongZ ? w : d;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, w + 3.4, d + 3.4, 0, 0.88);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.32, ob.z, w + 0.8, 0.64, d + 0.8, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.66, ob.z, w * 0.96, 0.24, d * 0.96, 0, pierWood, 2);
        // Low carved vermilion waist rails along both sides
        if (alongZ) {
          sIdx = this.pushStone(sIdx, ob.x - w * 0.42, baseH + 1.15, ob.z, 0.26, 0.64, d * 0.90, 0, vermilion, 2);
          sIdx = this.pushStone(sIdx, ob.x + w * 0.42, baseH + 1.15, ob.z, 0.26, 0.64, d * 0.90, 0, vermilion, 2);
        } else {
          sIdx = this.pushStone(sIdx, ob.x, baseH + 1.15, ob.z - d * 0.42, w * 0.90, 0.64, 0.26, 0, vermilion, 2);
          sIdx = this.pushStone(sIdx, ob.x, baseH + 1.15, ob.z + d * 0.42, w * 0.90, 0.64, 0.26, 0, vermilion, 2);
        }
        const colCount = Math.max(4, Math.floor(len / 5.2));
        for (let i = 0; i < colCount; i++) {
          const offset = -len * 0.44 + (i / (colCount - 1)) * len * 0.88;
          for (const side of [-1, 1]) {
            const cx = alongZ ? ob.x + side * (span * 0.41) : ob.x + offset;
            const cz = alongZ ? ob.z + offset : ob.z + side * (span * 0.41);
            pIdx = this.pushPillar(pIdx, cx, baseH + 0.78, cz, 0.40, h * 0.68, vermilion, 2);
            if (i % 2 === 1 && side === 1) {
              aIdx = this.pushAccent(aIdx, cx, baseH + 0.78 + h * 0.54, cz, 0.52, 0.74, 0.52, 0, "#FF8E3E", 2);
            }
          }
        }
        // Top timber tie-beam & rotated continuous curved Hip-and-Gable roof
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.78 + h * 0.68, ob.z, w * 0.92, 0.62, d * 0.92, 0, timberDark, 2);
        hrIdx = this.pushHipRoof(
          hrIdx,
          ob.x,
          baseH + 0.78 + h * 0.71,
          ob.z,
          alongZ ? d * 1.14 : w * 1.14,
          h * 0.44,
          alongZ ? w * 1.56 : d * 1.56,
          alongZ ? Math.PI / 2 : 0,
          roofCol,
          0
        );
        aIdx = this.pushAccent(
          aIdx,
          ob.x,
          baseH + 0.78 + h * 1.13,
          ob.z,
          alongZ ? 0.44 : len * 0.52,
          0.32,
          alongZ ? len * 0.52 : 0.44,
          0,
          "#E5BD52",
          0
        );
      } else if (ob.kind === "fortress_wall") {
        // Thick Battered Stone Rampart Wall with Crenellated Battlements (城垛) & Hanging Braziers
        const w = ob.width ?? 36;
        const d = ob.depth ?? 5.5;
        const h = ob.height;
        const alongX = w >= d;
        const len = alongX ? w : d;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, w + 4.5, d + 4.5, 0, 1.0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.44, ob.z, w, h * 0.88, d, 0, col, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.90, ob.z, w + 0.8, 0.75, d + 0.8, 0, stoneDark, 0);
        const merlons = Math.max(4, Math.floor(len / 4.2));
        for (let i = 0; i < merlons; i++) {
          const offset = -len * 0.44 + (i / (merlons - 1)) * len * 0.88;
          const mx = alongX ? ob.x + offset : ob.x;
          const mz = alongX ? ob.z : ob.z + offset;
          sIdx = this.pushStone(sIdx, mx, baseH + h + 0.55, mz, alongX ? 2.1 : d * 0.82, 1.35, alongX ? d * 0.82 : 2.1, 0, stoneDark, 0);
          if (i % 3 === 1) {
            aIdx = this.pushAccent(aIdx, mx, baseH + h + 1.5, mz, 0.84, 0.92, 0.84, 0, "#FF8238", 2);
          }
        }
      } else if (ob.kind === "watchtower") {
        // Fortified Bastion Watchtower (角楼/箭楼) with facade arrow chamber, corner pillars, double octagonal roofs & beacon
        const r = ob.radius * 1.1;
        const h = ob.height;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, r * 3.1, r * 3.1, 0, 1.0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.24, ob.z, r * 2.1, h * 0.48, r * 2.1, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.62, ob.z, r * 1.52, h * 0.34, r * 1.52, 0, col, 3);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            pIdx = this.pushPillar(pIdx, ob.x + sx * r * 0.74, baseH + h * 0.46, ob.z + sz * r * 0.74, 0.38, h * 0.34, vermilion, 2);
          }
        }
        // Glowing lattice arrow-slit windows
        aIdx = this.pushAccent(aIdx, ob.x, baseH + h * 0.62, ob.z + r * 0.79, 1.25, 1.8, 0.28, 0, "#FF9A44", 1);
        aIdx = this.pushAccent(aIdx, ob.x - r * 0.44, baseH + h * 0.62, ob.z + r * 0.79, 0.82, 1.38, 0.28, 0, "#FFD46A", 1);
        aIdx = this.pushAccent(aIdx, ob.x + r * 0.44, baseH + h * 0.62, ob.z + r * 0.79, 0.82, 1.38, 0.28, 0, "#FFD46A", 1);
        rIdx = this.pushOctRoof(rIdx, ob.x, baseH + h * 0.48, ob.z, r * 2.65, h * 0.22, r * 2.65, 0, roofCol, 0);
        rIdx = this.pushOctRoof(rIdx, ob.x, baseH + h * 0.78, ob.z, r * 2.18, h * 0.32, r * 2.18, 0, roofCol, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + h * 1.12, ob.z, 1.12, 1.72, 1.12, 0, "#FFCE5C", 0);
      } else if (ob.kind === "ruin") {
        // Shattered Ancient Ruin Complex (断壁残垣遗迹) with broken cylindrical stumps & glowing rune stele
        const w = ob.width ?? 12;
        const d = ob.depth ?? 8;
        const h = ob.height;
        const rot = ob.rotY ?? 0;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, w + 4.2, d + 4.2, rot, 0.90);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.42, ob.z, w, 0.85, d, rot, stoneDark, 1);
        sIdx = this.pushStone(sIdx, ob.x - w * 0.30, baseH + h * 0.44, ob.z - d * 0.22, w * 0.42, h * 0.88, 1.65, rot + 0.08, col, 1);
        sIdx = this.pushStone(sIdx, ob.x + w * 0.28, baseH + h * 0.28, ob.z + d * 0.16, w * 0.32, h * 0.56, 1.55, rot - 0.12, stoneDark, 1);
        pIdx = this.pushPillar(pIdx, ob.x - w * 0.05, baseH + 0.82, ob.z + d * 0.28, 0.82, h * 0.64, stoneBase, 1);
        pIdx = this.pushPillar(pIdx, ob.x - w * 0.26, baseH + 0.82, ob.z + d * 0.28, 0.80, h * 0.38, stoneDark, 1);
        sIdx = this.pushStone(sIdx, ob.x + w * 0.16, baseH + 0.95, ob.z - d * 0.18, 4.4, 1.15, 1.55, rot + 0.42, col, 1);
        aIdx = this.pushAccent(aIdx, ob.x + w * 0.08, baseH + 2.2, ob.z, 0.85, 2.8, 0.28, rot, roofCol, 0);
      } else if (ob.kind === "cliff") {
        // Song-Yuan axe-cut ink rock cliffs (matType = 1, roofStyle = 1, zero roof tiles!)
        const w = ob.width ?? ob.radius * 1.9;
        const d = ob.depth ?? ob.radius * 1.4;
        const h = ob.height;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, w * 1.35, d * 1.35, 0.14, 0.82);
        sIdx = this.pushStone(sIdx, ob.x, baseH + h * 0.34, ob.z, w, h * 0.68, d, 0.14, col, 1);
        sIdx = this.pushStone(sIdx, ob.x - w * 0.22, baseH + h * 0.52, ob.z - d * 0.12, w * 0.62, h * 0.64, d * 0.76, -0.22, stoneDark, 1);
        sIdx = this.pushStone(sIdx, ob.x + w * 0.24, baseH + h * 0.46, ob.z + d * 0.08, w * 0.52, h * 0.56, d * 0.68, 0.30, col, 1);
        rIdx = this.pushOctRoof(rIdx, ob.x, baseH + h * 0.60, ob.z - d * 0.05, w * 0.94, h * 0.86, d * 0.88, 0.25, roofCol, 1);
        rIdx = this.pushOctRoof(rIdx, ob.x + w * 0.18, baseH + h * 0.46, ob.z + d * 0.1, w * 0.58, h * 0.68, d * 0.58, -0.4, stoneDark, 1);
      } else if (ob.kind === "lighthouse") {
        // Tall tapering cylindrical coastal lighthouse tower + lattice beacon chamber + octagonal roof
        const h = ob.height;
        const r = ob.radius * 1.4;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, r * 2.8, r * 2.8, 0, 0.95);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.1, ob.z, r * 1.75, 2.2, r * 1.75, 0, stoneDark, 0);
        pIdx = this.pushPillar(pIdx, ob.x, baseH + 2.2, ob.z, r * 1.15, h * 0.76, col, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 2.2 + h * 0.74, ob.z, r * 1.62, 0.95, r * 1.62, 0, stoneDark, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 2.2 + h * 0.85, ob.z, r * 0.96, 3.8, r * 0.96, 0, "#FFD86B", 1);
        rIdx = this.pushOctRoof(rIdx, ob.x, baseH + 2.2 + h * 0.94, ob.z, r * 2.05, 5.2, r * 2.05, 0, roofCol, 0);
      } else if (ob.kind === "stele") {
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, 3.6, 2.8, 0, 0.75);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.45, ob.z, 2.2, 0.9, 1.5, 0, stoneDark, 0);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.9 + ob.height * 0.45, ob.z, 1.45, ob.height * 0.9, 0.65, 0, stoneBase, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 0.9 + ob.height * 0.55, ob.z + 0.36, 0.75, ob.height * 0.52, 0.14, 0, col, 0);
      } else if (ob.kind === "boat") {
        const rot = ob.rotY ?? 0;
        const bw = ob.width ?? 12;
        const bd = ob.depth ?? 4.5;
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.55, ob.z, bw, 1.1, bd, rot, col, 2);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 2.0, ob.z, bw * 0.52, 1.8, bd * 0.78, rot, "#D9CEB8", 3);
        hrIdx = this.pushHipRoof(hrIdx, ob.x, baseH + 2.82, ob.z, bw * 0.68, 1.95, bd * 1.12, rot, roofCol, 0);
        aIdx = this.pushAccent(
          aIdx,
          ob.x + Math.cos(rot) * bw * 0.44,
          baseH + 1.85,
          ob.z - Math.sin(rot) * bw * 0.44,
          0.72,
          0.98,
          0.72,
          rot,
          "#FF9442",
          2
        );
      } else if (ob.kind === "wall" && ob.width && ob.depth) {
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, ob.width + 2.6, ob.depth + 2.6, 0, 0.85);
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.5, ob.z, ob.width, ob.height, ob.depth, 0, stoneDark, 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + ob.height + 0.25, ob.z, ob.width + 0.5, 0.45, ob.depth + 0.5, 0, col, 0);
      } else if (ob.kind === "forge") {
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, 6.4, 5.8, 0, 0.90);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.3, ob.z, 3.8, 2.6, 3.4, 0, "#504642", 1);
        aIdx = this.pushAccent(aIdx, ob.x + 1.4, baseH + 1.4, ob.z, 1.4, 1.2, 1.6, 0, "#FF6E26", 0);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 2.8, ob.z, 4.4, 0.42, 4.0, 0, "#C86428", 0);
      } else if (ob.kind === "crag") {
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, ob.radius * 2.8, ob.radius * 2.6, 0.35, 0.78);
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.42, ob.z, ob.radius * 1.65, ob.height * 0.84, ob.radius * 1.5, 0.35, stoneDark, 1);
        rIdx = this.pushOctRoof(rIdx, ob.x + 0.4, baseH + ob.height * 0.62, ob.z - 0.2, ob.radius * 1.52, ob.height * 0.78, ob.radius * 1.42, -0.45, col, 1);
      } else {
        // Cylindrical Pillar / Paifang Arch Post (山门牌坊) with drum stone base, plaque & Hip-and-Gable roof
        const rad = ob.kind === "arch_post" ? 1.18 : 0.88;
        shIdx = this.pushShadow(shIdx, ob.x, baseH, ob.z, rad * 3.8, rad * 3.8, 0, 0.78);
        pIdx = this.pushPillar(pIdx, ob.x, baseH, ob.z, rad, ob.height, stoneBase, 0);
        if (ob.hasArch && ob.archSpan) {
          const rot = ob.archRotY ?? 0;
          const cx = ob.x + Math.cos(rot) * (ob.archSpan * 0.5);
          const cz = ob.z + Math.sin(rot) * (ob.archSpan * 0.5);
          sIdx = this.pushStone(sIdx, cx, baseH + ob.height - 0.55, cz, ob.archSpan + 3.6, 1.25, 2.05, rot, stoneDark, 0);
          sIdx = this.pushStone(sIdx, cx, baseH + ob.height + 0.25, cz, ob.archSpan + 4.4, 0.62, 2.45, rot, timberDark, 2);
          // Central carved black-lacquer plaque (匾额) with gilt frame tucked beneath eaves beam
          sIdx = this.pushStone(sIdx, cx, baseH + ob.height - 0.55, cz, 3.6, 1.10, 2.25, rot, "#1A1310", 2);
          aIdx = this.pushAccent(aIdx, cx, baseH + ob.height - 0.55, cz, 3.2, 0.78, 2.48, rot, "#E5B94C", 0);
          hrIdx = this.pushHipRoof(hrIdx, cx, baseH + ob.height + 0.56, cz, ob.archSpan + 7.2, 2.75, 5.2, rot, roofCol, 0);
        }
        if (ob.hasLantern) {
          aIdx = this.pushAccent(aIdx, ob.x, baseH + ob.height * 0.72, ob.z + 1.18, 0.78, 1.12, 0.78, 0, "#FF8A3E", 2);
        }
      }
    }

    // Build organic axe-cut jagged rocky cave archways around each interactive MapCave (matType = 1, roofStyle = 1!)
    let cIdx = 0;
    for (const cave of worldMap.caves) {
      if (cIdx >= MAX_CAVES) break;
      const rot = cave.facingAngle;
      const fx = Math.sin(rot);
      const fz = Math.cos(rot);
      const rx = Math.cos(rot);
      const rz = -Math.sin(rot);
      shIdx = this.pushShadow(shIdx, cave.x - fx * 2.0, cave.y, cave.z - fz * 2.0, 17.5, 13.0, rot, 0.90);
      // Backing jagged mountain cliff & stepped crag archway boulders
      sIdx = this.pushStone(sIdx, cave.x - fx * 4.2, cave.y + 5.2, cave.z - fz * 4.2, 14.2, 11.4, 5.8, rot + 0.08, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x - rx * 4.6 - fx * 0.8, cave.y + 3.9, cave.z - rz * 4.6 - fz * 0.8, 4.4, 8.2, 5.0, rot - 0.14, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x + rx * 4.6 - fx * 0.8, cave.y + 3.9, cave.z + rz * 4.6 - fz * 0.8, 4.4, 8.2, 5.0, rot + 0.16, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x - rx * 2.4 - fx * 0.6, cave.y + 7.2, cave.z - rz * 2.4 - fz * 0.6, 5.6, 3.2, 4.8, rot - 0.18, stoneDark, 1);
      sIdx = this.pushStone(sIdx, cave.x + rx * 2.4 - fx * 0.6, cave.y + 7.2, cave.z + rz * 2.4 - fz * 0.6, 5.6, 3.2, 4.8, rot + 0.22, stoneDark, 1);
      // Mossy rocky spire crags crowning the grotto entrance (roofStyle = 1!)
      rIdx = this.pushOctRoof(rIdx, cave.x - fx * 2.8, cave.y + 8.2, cave.z - fz * 2.8, 15.0, 10.6, 9.4, rot + 0.18, "#4A524F", 1);
      rIdx = this.pushOctRoof(rIdx, cave.x - rx * 5.2 - fx * 1.4, cave.y + 5.8, cave.z - rz * 5.2 - fz * 1.4, 7.6, 7.2, 6.8, rot - 0.35, stoneDark, 1);
      rIdx = this.pushOctRoof(rIdx, cave.x + rx * 5.2 - fx * 1.4, cave.y + 5.4, cave.z + rz * 5.2 - fz * 1.4, 7.2, 6.8, 6.4, rot + 0.42, stoneDark, 1);
      // Twin glowing spirit lanterns flanking cave mouth (accentType 2)
      aIdx = this.pushAccent(aIdx, cave.x - rx * 3.6 + fx * 1.4, cave.y + 2.4, cave.z - rz * 3.6 + fz * 1.4, 0.88, 1.24, 0.88, rot, cave.color, 2);
      aIdx = this.pushAccent(aIdx, cave.x + rx * 3.6 + fx * 1.4, cave.y + 2.4, cave.z + rz * 3.6 + fz * 1.4, 0.88, 1.24, 0.88, rot, cave.color, 2);

      // Portal energy plane inside the arch mouth
      this.dummy.position.set(cave.x + fx * 0.45, cave.y + 0.02, cave.z + fz * 0.45);
      this.dummy.rotation.set(0, rot, 0);
      this.dummy.scale.set(6.2, 6.6, 1);
      this.dummy.updateMatrix();
      this.cavePortalInst.setMatrixAt(cIdx, this.dummy.matrix);
      this.tmpCol.set(cave.color);
      this.caveColors[cIdx * 3] = this.tmpCol.r;
      this.caveColors[cIdx * 3 + 1] = this.tmpCol.g;
      this.caveColors[cIdx * 3 + 2] = this.tmpCol.b;
      this.caveExplored[cIdx] = cave.explored ? 1 : 0;
      cIdx += 1;
    }
    this.cavePortalInst.visible = cIdx > 0;
    if (cIdx > 0) {
      this.cavePortalInst.count = cIdx;
      this.cavePortalInst.instanceMatrix.needsUpdate = true;
      this.caveColorAttr.needsUpdate = true;
      this.caveExploredAttr.needsUpdate = true;
    }

    // Animated Cliffside Waterfalls
    let wIdx = 0;
    for (const wf of worldMap.waterfalls) {
      if (wIdx >= MAX_WATERFALLS) break;
      this.dummy.position.set(wf.x, wf.y, wf.z);
      this.dummy.rotation.set(0, wf.rotY, 0);
      this.dummy.scale.set(wf.width, wf.height, 1);
      this.dummy.updateMatrix();
      this.waterfallInst.setMatrixAt(wIdx++, this.dummy.matrix);
      this.waterfallMat.uniforms.uWaterColor.value.set(wf.color);
    }
    this.waterfallInst.visible = wIdx > 0;
    if (wIdx > 0) {
      this.waterfallInst.count = wIdx;
      this.waterfallInst.instanceMatrix.needsUpdate = true;
    }

    // North Boss Summon Bell Altar in campaigns (cylindrical frame + Hip-and-Gable bell roof)
    if (worldMap.bossAltarPos) {
      const { x, z } = worldMap.bossAltarPos;
      const by = worldMap.getTerrainHeight(x, z);
      shIdx = this.pushShadow(shIdx, x, by, z, 11.2, 6.2, 0, 0.90);
      pIdx = this.pushPillar(pIdx, x - 3.2, by, z, 0.72, 6.8, vermilion, 2);
      pIdx = this.pushPillar(pIdx, x + 3.2, by, z, 0.72, 6.8, vermilion, 2);
      sIdx = this.pushStone(sIdx, x, by + 6.9, z, 8.2, 0.95, 1.35, 0, timberDark, 2);
      hrIdx = this.pushHipRoof(hrIdx, x, by + 7.2, z, 10.6, 2.85, 4.8, 0, defaultRoof, 0);
      aIdx = this.pushAccent(aIdx, x, by + 3.8, z, 2.5, 3.2, 2.5, 0, "#E5B94C", 0);
    }

    this.archStoneInst.count = sIdx;
    this.archStoneInst.instanceMatrix.needsUpdate = true;
    this.archStoneColorAttr.needsUpdate = true;
    this.archStoneMatTypeAttr.needsUpdate = true;

    this.archPillarInst.count = pIdx;
    this.archPillarInst.instanceMatrix.needsUpdate = true;
    this.archPillarColorAttr.needsUpdate = true;
    this.archPillarMatTypeAttr.needsUpdate = true;

    this.archAccentInst.count = aIdx;
    this.archAccentInst.instanceMatrix.needsUpdate = true;
    this.archAccentColorAttr.needsUpdate = true;
    this.archAccentTypeAttr.needsUpdate = true;

    this.archRoofInst.count = rIdx;
    this.archRoofInst.instanceMatrix.needsUpdate = true;
    this.archRoofColorAttr.needsUpdate = true;
    this.archRoofStyleAttr.needsUpdate = true;

    this.archHipRoofInst.count = hrIdx;
    this.archHipRoofInst.instanceMatrix.needsUpdate = true;
    this.archHipRoofColorAttr.needsUpdate = true;
    this.archHipRoofStyleAttr.needsUpdate = true;

    this.archShadowInst.count = shIdx;
    this.archShadowInst.instanceMatrix.needsUpdate = true;
    this.archShadowStrengthAttr.needsUpdate = true;

    // Update NPC base heights inside town
    if (worldMap.isTown) {
      for (const entry of this.npcMeshes) {
        const def = TOWN_NPCS.find((n) => n.id === entry.id);
        if (def) {
          entry.baseY = worldMap.getTerrainHeight(def.x, def.z);
          entry.group.position.set(def.x, entry.baseY, def.z);
        }
      }
    }
  }

  update(
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    worldMap: WorldMapSystem,
    camera: THREE.PerspectiveCamera
  ): void {
    this.archStoneMat.uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
    this.archAccentMat.uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
    this.archAccentMat.uniforms.uTime.value = elapsed;
    this.archRoofMat.uniforms.uPlayerPos.value.set(playerX, playerY, playerZ);
    this.waterfallMat.uniforms.uTime.value = elapsed;
    this.cavePortalMat.uniforms.uTime.value = elapsed;

    // Update explored glow state on cave portals live
    if (worldMap.caves.length > 0) {
      let dirty = false;
      for (let i = 0; i < worldMap.caves.length && i < MAX_CAVES; i++) {
        const v = worldMap.caves[i].explored ? 1 : 0;
        if (this.caveExplored[i] !== v) {
          this.caveExplored[i] = v;
          dirty = true;
        }
      }
      if (dirty) this.caveExploredAttr.needsUpdate = true;
    }

    if (worldMap.isTown) {
      this.portalMat.uniforms.uTime.value = elapsed;
      this.portalDisc.rotation.y = elapsed * 0.25;
      for (let i = 0; i < this.npcMeshes.length; i++) {
        const n = this.npcMeshes[i];
        n.sprite.quaternion.copy(camera.quaternion);
        n.sprite.position.y = Math.sin(elapsed * 2.2 + i * 1.4) * 0.08;
        const pulse = 0.94 + 0.08 * Math.sin(elapsed * 3.1 + i);
        n.ring.scale.set(pulse, pulse, 1);
      }
    }

    // Chests
    let cCount = 0;
    for (let i = 0; i < worldMap.chests.length && cCount < MAX_CHESTS; i++) {
      const c = worldMap.chests[i];
      this.dummy.position.set(c.x, c.y + (c.opened ? 0.0 : Math.sin(elapsed * 3.0 + i) * 0.06), c.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, c.opened ? 0.42 : 1.0, 1);
      this.dummy.updateMatrix();
      this.chestInst.setMatrixAt(cCount, this.dummy.matrix);
      this.chestColors.set(c.opened ? "#5A554E" : c.color);
      this.chestInst.setColorAt(cCount, this.chestColors);
      cCount += 1;
    }
    this.chestInst.visible = cCount > 0;
    if (cCount > 0) {
      this.chestInst.count = cCount;
      this.chestInst.instanceMatrix.needsUpdate = true;
      if (this.chestInst.instanceColor) this.chestInst.instanceColor.needsUpdate = true;
    }

    // Breakable Props
    let bCount = 0;
    for (let i = 0; i < worldMap.breakables.length && bCount < MAX_BREAKABLES; i++) {
      const b = worldMap.breakables[i];
      if (b.broken) continue;
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(0, i * 0.85, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.breakableInst.setMatrixAt(bCount, this.dummy.matrix);
      this.chestColors.set(b.color);
      this.breakableInst.setColorAt(bCount, this.chestColors);
      bCount += 1;
    }
    this.breakableInst.visible = bCount > 0;
    if (bCount > 0) {
      this.breakableInst.count = bCount;
      this.breakableInst.instanceMatrix.needsUpdate = true;
      if (this.breakableInst.instanceColor) this.breakableInst.instanceColor.needsUpdate = true;
    }
  }
}
