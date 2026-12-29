import * as THREE from "three";
import { MAX_MONSTERS, MAX_ORBS } from "../combat/HordeManager";
import type { HordeManager } from "../combat/HordeManager";
import type { PlayerController } from "../combat/PlayerController";
import type { TribulationState } from "../types";
import { uploadInstancePrefix } from "./gpuUpload";
import {
  ASCENSION_PILLAR_FRAG,
  ASCENSION_PILLAR_VERT,
  IMMORTAL_FRAG,
  IMMORTAL_HALO_FRAG,
  IMMORTAL_HALO_VERT,
  IMMORTAL_PEDESTAL_FRAG,
  IMMORTAL_VERT,
  MONSTER_FRAG,
  MONSTER_VERT,
  SHADOW_VERT,
  SHADOW_FRAG,
  SOFT_DISC_VERT,
  SOFT_ORB_FRAG,
  TAIJI_VERT,
} from "./shaders/inkShaders";

const TINT_STORM = new THREE.Color("#66747E");
const TINT_CLEAR = new THREE.Color("#F3EDE0");

interface MonsterBatch {
  mesh: THREE.Mesh;
  offsets: Float32Array;
  states: Float32Array;
  extras: Float32Array;
  deathColors: Float32Array;
  tilts: Float32Array;
  anims: Float32Array;
  attrOffset: THREE.InstancedBufferAttribute;
  attrState: THREE.InstancedBufferAttribute;
  attrExtra: THREE.InstancedBufferAttribute;
  attrDeath: THREE.InstancedBufferAttribute;
  attrTilt: THREE.InstancedBufferAttribute;
  attrAnim: THREE.InstancedBufferAttribute;
  uniforms: Record<string, THREE.IUniform>;
  count: number;
}

interface AfterimageSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  age: number;
  maxAge: number;
}

const MAX_AFTERIMAGES = 6;

const AFTERIMAGE_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute vec3 aScaleAge; // x: sx, y: sy, z: alpha
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = vec2(aScaleAge.x < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vAlpha = aScaleAge.z;
  vec3 worldPos = aOffset
    + uCameraRight * (position.x * abs(aScaleAge.x))
    + uCameraUp * (position.y * aScaleAge.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const AFTERIMAGE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uColor;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.08) discard;
  float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  vec3 col = mix(vec3(0.06, 0.09, 0.12), uColor * 1.15, clamp(0.35 + lum * 0.65, 0.0, 1.0));
  gl_FragColor = vec4(col, tex.a * vAlpha);
}
`;

export interface EntityTexturePack {
  immortal: THREE.Texture;
  immortalTiers?: THREE.Texture[];
  immortalMeditate?: THREE.Texture;
  immortalCleave?: THREE.Texture;
  crow: THREE.Texture;
  wolf: THREE.Texture;
  golem: THREE.Texture;
  fox: THREE.Texture;
  imp: THREE.Texture;
  wraith: THREE.Texture;
  mantis: THREE.Texture;
  toad: THREE.Texture;
  bronze: THREE.Texture;
  warden: THREE.Texture;
  dragon: THREE.Texture;
  swordDemon: THREE.Texture;
  innerDemon: THREE.Texture;
  bambooSpirit: THREE.Texture;
  frostSerpent: THREE.Texture;
}

export class EntityRenderer {
  private readonly immortalTiers: THREE.Texture[];
  private readonly immortalMeditateTex: THREE.Texture;
  private readonly immortalCleaveTex: THREE.Texture;
  private readonly immortalMat: THREE.ShaderMaterial;
  private readonly immortalMesh: THREE.Mesh;
  private readonly immortalShadow: THREE.Mesh;
  private readonly immortalBackHaloMat: THREE.ShaderMaterial;
  private readonly immortalBackHaloMesh: THREE.Mesh;
  private readonly immortalPedestalMat: THREE.ShaderMaterial;
  private readonly immortalPedestalMesh: THREE.Mesh;
  private readonly ascensionPillarMat: THREE.ShaderMaterial;
  private readonly ascensionPillarMesh: THREE.Mesh;

  private readonly afterimageMesh: THREE.Mesh;
  private readonly afterimageMat: THREE.ShaderMaterial;
  private readonly afterimages: AfterimageSlot[] = [];
  private readonly ghostOffsets = new Float32Array(MAX_AFTERIMAGES * 3);
  private readonly ghostScaleAge = new Float32Array(MAX_AFTERIMAGES * 3);
  private readonly ghostAttrOffset: THREE.InstancedBufferAttribute;
  private readonly ghostAttrScaleAge: THREE.InstancedBufferAttribute;
  private ghostCursor = 0;
  private ghostSpawnAccum = 0;
  private lastElapsed = 0;
  private actionBlend = 0;
  private activeActionPose: "tier" | "meditate" | "cleave" = "tier";

  private readonly lightPositions: THREE.Vector4[];
  private readonly lightColors: THREE.Vector3[];

  private readonly bossMat: THREE.ShaderMaterial;
  private readonly bossMesh: THREE.Mesh;
  private readonly bossShadow: THREE.Mesh;

  private readonly crowBatch: MonsterBatch;
  private readonly wolfBatch: MonsterBatch;
  private readonly golemBatch: MonsterBatch;
  private readonly foxBatch: MonsterBatch;
  private readonly impBatch: MonsterBatch;
  private readonly wraithBatch: MonsterBatch;
  private readonly mantisBatch: MonsterBatch;
  private readonly toadBatch: MonsterBatch;
  private readonly bronzeBatch: MonsterBatch;
  private readonly wardenBatch: MonsterBatch;

  private readonly shadowMesh: THREE.Mesh;
  private readonly shadowOffsets: Float32Array;
  private readonly shadowScales: Float32Array;
  private readonly shadowAttrOffset: THREE.InstancedBufferAttribute;
  private readonly shadowAttrScale: THREE.InstancedBufferAttribute;

  private readonly orbMesh: THREE.InstancedMesh;
  private readonly orbMat: THREE.ShaderMaterial;
  private readonly orbDummy = new THREE.Object3D();
  private readonly orbColor = new THREE.Color();

  get currentActionPose(): "tier" | "meditate" | "cleave" {
    return this.activeActionPose;
  }

  constructor(
    scene: THREE.Scene,
    textures: EntityTexturePack,
    lightPositions?: THREE.Vector4[],
    lightColors?: THREE.Vector3[]
  ) {
    this.lightPositions =
      lightPositions ?? Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.lightColors =
      lightColors ?? Array.from({ length: 12 }, () => new THREE.Vector3(0, 0, 0));

    this.immortalTiers =
      textures.immortalTiers && textures.immortalTiers.length >= 5
        ? textures.immortalTiers
        : [
            textures.immortal,
            textures.immortal,
            textures.immortal,
            textures.immortal,
            textures.immortal,
          ];
    this.immortalMeditateTex = textures.immortalMeditate ?? this.immortalTiers[0];
    this.immortalCleaveTex = textures.immortalCleave ?? this.immortalTiers[0];

    // 1. Player white-robed / evolved sword immortal (bottom-anchored billboard + action poses)
    const immGeo = new THREE.PlaneGeometry(3.2, 3.2, 8, 12);
    immGeo.translate(0, 1.56, 0);
    this.immortalMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.immortalTiers[0] },
        uMapPrev: { value: this.immortalTiers[0] },
        uActionMap: { value: this.immortalTiers[0] },
        uActionBlend: { value: 0 },
        uTierBlend: { value: 0 },
        uTime: { value: 0 },
        uMoveAmt: { value: 0 },
        uBossRecoilX: { value: 0 },
        uHitFlash: { value: 0 },
        uMeditate: { value: 0 },
        uAuraColor: { value: new THREE.Color("#2B7A78") },
        uEnvTint: { value: new THREE.Color("#FFFFFF") },
        uEnvMix: { value: 0 },
        uDemonSilhouette: { value: 0 },
        uFormTier: { value: 0 },
        uSchoolColor: { value: new THREE.Color("#2B7A78") },
        uLevelBurst: { value: 0 },
        uSwordIntent: { value: 0 },
        uLightPos: { value: this.lightPositions },
        uLightCol: { value: this.lightColors },
      },
      vertexShader: IMMORTAL_VERT,
      fragmentShader: IMMORTAL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.immortalMesh = new THREE.Mesh(immGeo, this.immortalMat);
    this.immortalMesh.frustumCulled = false;
    this.immortalMesh.renderOrder = 20;
    scene.add(this.immortalMesh);

    const pShadowGeo = new THREE.PlaneGeometry(2.85, 2.85);
    pShadowGeo.rotateX(-Math.PI / 2);
    this.immortalShadow = new THREE.Mesh(
      pShadowGeo,
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: SHADOW_FRAG,
        transparent: true,
        depthWrite: false,
      })
    );
    this.immortalShadow.position.y = 0.03;
    scene.add(this.immortalShadow);

    // 1a. Dash/cleave ink-wash afterimage ghost trail (0 draw calls when inactive!)
    const ghostGeo = new THREE.InstancedBufferGeometry();
    const ghostQuad = new THREE.PlaneGeometry(3.2, 3.2);
    ghostQuad.translate(0, 1.56, 0);
    ghostGeo.index = ghostQuad.index;
    ghostGeo.setAttribute("position", ghostQuad.getAttribute("position"));
    ghostGeo.setAttribute("uv", ghostQuad.getAttribute("uv"));
    this.ghostAttrOffset = new THREE.InstancedBufferAttribute(this.ghostOffsets, 3);
    this.ghostAttrScaleAge = new THREE.InstancedBufferAttribute(this.ghostScaleAge, 3);
    ghostGeo.setAttribute("aOffset", this.ghostAttrOffset);
    ghostGeo.setAttribute("aScaleAge", this.ghostAttrScaleAge);
    ghostGeo.instanceCount = 0;
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      this.afterimages.push({ active: false, x: 0, y: 0, z: 0, sx: 1, sy: 1, age: 0, maxAge: 0.28 });
    }
    this.afterimageMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.immortalCleaveTex },
        uColor: { value: new THREE.Color("#2B7A78") },
        uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
        uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: AFTERIMAGE_VERT,
      fragmentShader: AFTERIMAGE_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.afterimageMesh = new THREE.Mesh(ghostGeo, this.afterimageMat);
    this.afterimageMesh.visible = false;
    this.afterimageMesh.frustumCulled = false;
    this.afterimageMesh.renderOrder = 19;
    scene.add(this.afterimageMesh);

    // 1b. v3.4 Back Regalia Billboard (elemental aura / Dharma ring / 16 god-rays / light plumes)
    const haloGeo = new THREE.PlaneGeometry(7.6, 7.2);
    haloGeo.translate(0.20, 2.24, -0.04);
    this.immortalBackHaloMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFormTier: { value: 0 },
        uMoveAmt: { value: 0 },
        uLevelBurst: { value: 0 },
        uSchoolColor: { value: new THREE.Color("#2B7A78") },
      },
      vertexShader: IMMORTAL_HALO_VERT,
      fragmentShader: IMMORTAL_HALO_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    this.immortalBackHaloMesh = new THREE.Mesh(haloGeo, this.immortalBackHaloMat);
    this.immortalBackHaloMesh.visible = false;
    this.immortalBackHaloMesh.frustumCulled = false;
    this.immortalBackHaloMesh.renderOrder = 19;
    scene.add(this.immortalBackHaloMesh);

    // 1c. v3.4 Grounded Immortal Pedestal (compass ring -> lotus -> nine-palace ring + pulse wave)
    const pedGeo = new THREE.PlaneGeometry(5.6, 5.6);
    pedGeo.rotateX(-Math.PI / 2);
    this.immortalPedestalMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFormTier: { value: 0 },
        uSchoolColor: { value: new THREE.Color("#2B7A78") },
        uLevelBurst: { value: 0 },
      },
      vertexShader: TAIJI_VERT,
      fragmentShader: IMMORTAL_PEDESTAL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.immortalPedestalMesh = new THREE.Mesh(pedGeo, this.immortalPedestalMat);
    this.immortalPedestalMesh.visible = false;
    this.immortalPedestalMesh.frustumCulled = false;
    this.immortalPedestalMesh.position.y = 0.065;
    this.immortalPedestalMesh.renderOrder = 6;
    scene.add(this.immortalPedestalMesh);

    // 1d. v3.4 Level-Up & Breakthrough Skyward Ascension Pillar
    const pillarGeo = new THREE.PlaneGeometry(5.8, 18.0);
    pillarGeo.translate(0, 9.0, 0);
    this.ascensionPillarMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBurst: { value: 0 },
        uSchoolColor: { value: new THREE.Color("#2B7A78") },
      },
      vertexShader: ASCENSION_PILLAR_VERT,
      fragmentShader: ASCENSION_PILLAR_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    this.ascensionPillarMesh = new THREE.Mesh(pillarGeo, this.ascensionPillarMat);
    this.ascensionPillarMesh.visible = false;
    this.ascensionPillarMesh.frustumCulled = false;
    this.ascensionPillarMesh.renderOrder = 28;
    scene.add(this.ascensionPillarMesh);

    // 2. Boss billboard with bespoke textures per BossKind
    const bossGeo = new THREE.PlaneGeometry(1, 1);
    bossGeo.translate(0, 0.48, 0);
    this.bossMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: textures.dragon },
        uMapPrev: { value: textures.dragon },
        uActionMap: { value: textures.dragon },
        uActionBlend: { value: 0 },
        uTierBlend: { value: 0 },
        uTime: { value: 0 },
        uMoveAmt: { value: 0.6 },
        uBossRecoilX: { value: 0 },
        uHitFlash: { value: 0 },
        uMeditate: { value: 0.35 },
        uAuraColor: { value: new THREE.Color("#6D5AA8") },
        uEnvTint: { value: new THREE.Color("#C6CBD4") },
        uEnvMix: { value: 0.16 },
        uDemonSilhouette: { value: 0 },
        uFormTier: { value: 0 },
        uSchoolColor: { value: new THREE.Color("#6D5AA8") },
        uLevelBurst: { value: 0 },
        uSwordIntent: { value: 0 },
        uLightPos: { value: this.lightPositions },
        uLightCol: { value: this.lightColors },
      },
      vertexShader: IMMORTAL_VERT,
      fragmentShader: IMMORTAL_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.bossMesh = new THREE.Mesh(bossGeo, this.bossMat);
    this.bossMesh.visible = false;
    this.bossMesh.frustumCulled = false;
    this.bossMesh.renderOrder = 24;
    this.bossMesh.userData = {
      dragon: textures.dragon,
      swordDemon: textures.swordDemon,
      innerDemon: textures.innerDemon,
      bambooSpirit: textures.bambooSpirit,
      frostSerpent: textures.frostSerpent,
    };
    scene.add(this.bossMesh);

    this.bossShadow = new THREE.Mesh(pShadowGeo.clone(), this.immortalShadow.material);
    this.bossShadow.visible = false;
    this.bossShadow.position.y = 0.03;
    scene.add(this.bossShadow);

    // 3. Instanced monster batches (frustumCulled MUST be false; hidden batches cost 0 drawCalls!)
    this.crowBatch = this.createMonsterBatch(scene, textures.crow, MAX_MONSTERS, 0);
    this.wolfBatch = this.createMonsterBatch(scene, textures.wolf, MAX_MONSTERS, 1);
    this.golemBatch = this.createMonsterBatch(scene, textures.golem, MAX_MONSTERS, 2);
    this.foxBatch = this.createMonsterBatch(scene, textures.fox, 800, 3);
    this.impBatch = this.createMonsterBatch(scene, textures.imp, 800, 4);
    this.wraithBatch = this.createMonsterBatch(scene, textures.wraith, 800, 5);
    this.mantisBatch = this.createMonsterBatch(scene, textures.mantis, 800, 6);
    this.toadBatch = this.createMonsterBatch(scene, textures.toad, 800, 7);
    this.bronzeBatch = this.createMonsterBatch(scene, textures.bronze, 800, 8);
    this.wardenBatch = this.createMonsterBatch(scene, textures.warden, 160, 9);

    // 4. Instanced grounded directional ink shadows
    const shGeo = new THREE.InstancedBufferGeometry();
    const baseQuad = new THREE.PlaneGeometry(1.3, 1.3);
    shGeo.index = baseQuad.index;
    shGeo.setAttribute("position", baseQuad.getAttribute("position"));
    shGeo.setAttribute("uv", baseQuad.getAttribute("uv"));
    this.shadowOffsets = new Float32Array(MAX_MONSTERS * 3);
    this.shadowScales = new Float32Array(MAX_MONSTERS);
    this.shadowAttrOffset = new THREE.InstancedBufferAttribute(this.shadowOffsets, 3);
    this.shadowAttrScale = new THREE.InstancedBufferAttribute(this.shadowScales, 1);
    shGeo.setAttribute("aOffset", this.shadowAttrOffset);
    shGeo.setAttribute("aScale", this.shadowAttrScale);
    shGeo.instanceCount = 0;

    const shMat = new THREE.ShaderMaterial({
      vertexShader: SHADOW_VERT,
      fragmentShader: SHADOW_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(shGeo, shMat);
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 2;
    scene.add(this.shadowMesh);

    // 5. Instanced soft glowing radial jade pearls
    const orbGeo = new THREE.PlaneGeometry(0.62, 0.62);
    this.orbMat = new THREE.ShaderMaterial({
      uniforms: {
        uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
        uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: SOFT_DISC_VERT,
      fragmentShader: SOFT_ORB_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.orbMesh = new THREE.InstancedMesh(orbGeo, this.orbMat, MAX_ORBS);
    this.orbMesh.frustumCulled = false;
    this.orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbMesh.setColorAt(0, this.orbColor.setRGB(0.24, 0.68, 0.66));
    this.orbMesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    this.orbMesh.count = 0;
    this.orbMesh.visible = false;
    this.orbMesh.renderOrder = 12;
    scene.add(this.orbMesh);
  }

  private createMonsterBatch(
    scene: THREE.Scene,
    tex: THREE.Texture,
    maxCount: number,
    archetypeId: number
  ): MonsterBatch {
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    geo.index = quad.index;
    geo.setAttribute("position", quad.getAttribute("position"));
    geo.setAttribute("uv", quad.getAttribute("uv"));

    const offsets = new Float32Array(maxCount * 3);
    const states = new Float32Array(maxCount * 4);
    const extras = new Float32Array(maxCount * 4);
    const deathColors = new Float32Array(maxCount * 3);
    const tilts = new Float32Array(maxCount);
    const anims = new Float32Array(maxCount * 2);

    const attrOffset = new THREE.InstancedBufferAttribute(offsets, 3);
    const attrState = new THREE.InstancedBufferAttribute(states, 4);
    const attrExtra = new THREE.InstancedBufferAttribute(extras, 4);
    const attrDeath = new THREE.InstancedBufferAttribute(deathColors, 3);
    const attrTilt = new THREE.InstancedBufferAttribute(tilts, 1);
    const attrAnim = new THREE.InstancedBufferAttribute(anims, 2);

    geo.setAttribute("aOffset", attrOffset);
    geo.setAttribute("aState", attrState);
    geo.setAttribute("aExtra", attrExtra);
    geo.setAttribute("aDeathColor", attrDeath);
    geo.setAttribute("aHitTilt", attrTilt);
    geo.setAttribute("aAnim", attrAnim);
    geo.instanceCount = 0;

    const uniforms: Record<string, THREE.IUniform> = {
      uMap: { value: tex },
      uCameraRight: { value: new THREE.Vector3(1, 0, 0) },
      uCameraUp: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      uArchetype: { value: archetypeId },
      uEnvTint: { value: new THREE.Color("#FFFFFF") },
      uEnvMix: { value: 0.0 },
      uDarkMode: { value: 0.0 },
      uLightPos: { value: this.lightPositions },
      uLightCol: { value: this.lightColors },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: MONSTER_VERT,
      fragmentShader: MONSTER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 14;
    scene.add(mesh);

    return {
      mesh,
      offsets,
      states,
      extras,
      deathColors,
      tilts,
      anims,
      attrOffset,
      attrState,
      attrExtra,
      attrDeath,
      attrTilt,
      attrAnim,
      uniforms,
      count: 0,
    };
  }

  private pushBatch(
    batch: MonsterBatch,
    x: number,
    y: number,
    z: number,
    hpRatio: number,
    hitFlash: number,
    dissolve: number,
    scale: number,
    seed: number,
    facing: number,
    marks: number,
    burn: number,
    dr: number,
    dg: number,
    db: number,
    tilt: number,
    animState: number,
    bisectAngle: number
  ): void {
    const i = batch.count;
    if (i >= batch.attrOffset.count) return;
    batch.offsets[i * 3] = x;
    batch.offsets[i * 3 + 1] = y;
    batch.offsets[i * 3 + 2] = z;

    batch.states[i * 4] = hpRatio;
    batch.states[i * 4 + 1] = hitFlash;
    batch.states[i * 4 + 2] = dissolve;
    batch.states[i * 4 + 3] = scale;

    batch.extras[i * 4] = seed;
    batch.extras[i * 4 + 1] = facing;
    batch.extras[i * 4 + 2] = marks;
    batch.extras[i * 4 + 3] = burn;

    batch.deathColors[i * 3] = dr;
    batch.deathColors[i * 3 + 1] = dg;
    batch.deathColors[i * 3 + 2] = db;

    batch.tilts[i] = tilt;
    batch.anims[i * 2] = animState;
    batch.anims[i * 2 + 1] = bisectAngle;
    batch.count += 1;
  }

  private finalizeBatch(batch: MonsterBatch, elapsed: number, camRight: THREE.Vector3, camUp: THREE.Vector3): void {
    const geo = batch.mesh.geometry as THREE.InstancedBufferGeometry;
    geo.instanceCount = batch.count;
    batch.mesh.visible = batch.count > 0;
    if (batch.count === 0) return;
    uploadInstancePrefix(
      batch.count,
      batch.attrOffset,
      batch.attrState,
      batch.attrExtra,
      batch.attrDeath,
      batch.attrTilt,
      batch.attrAnim
    );
    batch.uniforms.uTime.value = elapsed;
    batch.uniforms.uCameraRight.value.copy(camRight);
    batch.uniforms.uCameraUp.value.copy(camUp);
  }

  update(
    elapsed: number,
    player: PlayerController,
    horde: HordeManager,
    tribulation: TribulationState,
    camera: THREE.PerspectiveCamera,
    camRight: THREE.Vector3,
    camUp: THREE.Vector3,
    darkStormMix = 0,
    isMenu = false
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, elapsed - this.lastElapsed || 0.016));
    this.lastElapsed = elapsed;

    // 1. Player immortal sprite + v4.0 multi-pose switching + 4-school dyeing
    const tierVal = Math.max(0, Math.min(4, player.formTierSmooth));
    const burst = player.levelUpBurst;
    const tierScales = [1.0, 1.10, 1.22, 1.34, 1.46];
    const lowIdx = Math.min(4, Math.floor(tierVal));
    const tierFrac = tierVal - lowIdx;
    const highIdx = tierFrac < 0.001 ? lowIdx : Math.min(4, lowIdx + 1);
    const baseFormScale = tierScales[lowIdx] + (tierScales[highIdx] - tierScales[lowIdx]) * tierFrac;
    const formScale = baseFormScale * (1 + burst * 0.06);
    const baseHover = tierVal >= 2.5 ? 0.14 + (tierVal - 2.5) * 0.12 : tierVal * 0.04;

    const wantsCleave = !isMenu && (player.cleaveFlashTimer > 0.02 || player.dashTimer > 0);
    const wantsMeditate =
      !isMenu && !wantsCleave && player.state === "meditating" && player.meditateProgress > 0.60 && burst < 0.35;
    let targetActionBlend = 0;
    let actionTex = this.immortalTiers[highIdx];
    if (wantsCleave) {
      targetActionBlend = 1;
      actionTex = this.immortalCleaveTex;
      this.activeActionPose = "cleave";
      this.actionBlend = Math.min(1, Math.max(this.actionBlend + dt * 18, 0.92));
    } else if (wantsMeditate) {
      targetActionBlend = 1;
      actionTex = this.immortalMeditateTex;
      this.activeActionPose = "meditate";
      if (player.meditateProgress >= 0.99) this.actionBlend = 1;
      else this.actionBlend = Math.min(1, this.actionBlend + dt * 9);
    } else {
      targetActionBlend = 0;
      this.activeActionPose = "tier";
      this.actionBlend = Math.max(0, this.actionBlend - dt * 10);
      if (this.actionBlend > 0.02) {
        actionTex = this.immortalMat.uniforms.uActionMap.value as THREE.Texture;
      }
    }
    void targetActionBlend;

    const poseScaleBoost = this.activeActionPose === "cleave" ? 1.09 : this.activeActionPose === "meditate" ? 1.03 : 1.0;
    const hoverY =
      player.y +
      (this.activeActionPose === "meditate" ? baseHover + 0.18 : baseHover) +
      Math.sin(elapsed * 2.5) * (0.08 + tierVal * 0.022);
    const moveAmt = player.state === "moving" || player.state === "dashing" ? 1 : 0;

    this.immortalMesh.position.set(player.x, hoverY, player.z);
    this.immortalMesh.quaternion.copy(camera.quaternion);
    this.immortalMesh.scale.set(player.facingSign * formScale * poseScaleBoost, formScale * poseScaleBoost, 1);
    this.immortalMat.uniforms.uMapPrev.value = this.immortalTiers[lowIdx];
    this.immortalMat.uniforms.uMap.value = this.immortalTiers[highIdx];
    this.immortalMat.uniforms.uActionMap.value = actionTex;
    this.immortalMat.uniforms.uActionBlend.value = this.actionBlend;
    this.immortalMat.uniforms.uTierBlend.value = tierFrac;
    this.immortalMat.uniforms.uTime.value = elapsed;
    this.immortalMat.uniforms.uMoveAmt.value = moveAmt;
    this.immortalMat.uniforms.uHitFlash.value = player.hitFlash;
    this.immortalMat.uniforms.uMeditate.value = player.meditateProgress;
    this.immortalMat.uniforms.uAuraColor.value.set(player.schoolAuraHex);
    this.immortalMat.uniforms.uEnvTint.value.set(darkStormMix > 0.3 ? "#D3DCE0" : "#FFFFFF");
    this.immortalMat.uniforms.uEnvMix.value = darkStormMix * 0.25;
    this.immortalMat.uniforms.uFormTier.value = tierVal;
    this.immortalMat.uniforms.uSchoolColor.value.set(player.schoolAuraHex);
    this.immortalMat.uniforms.uLevelBurst.value = burst;
    this.immortalMat.uniforms.uSwordIntent.value = player.swordIntent;

    const shadowScale = 1 + tierVal * 0.07;
    this.immortalShadow.position.set(player.x - 0.16 * shadowScale, player.y + 0.03, player.z - 0.18 * shadowScale);
    this.immortalShadow.scale.set(shadowScale, shadowScale, 1);

    // 1a. Dash / cleave afterimage ghost trail (0 draw calls when inactive!)
    if (!isMenu && (player.dashTimer > 0 || player.cleaveFlashTimer > 0.04)) {
      this.ghostSpawnAccum += dt;
      if (this.ghostSpawnAccum >= 0.036) {
        this.ghostSpawnAccum = 0;
        const g = this.afterimages[this.ghostCursor];
        this.ghostCursor = (this.ghostCursor + 1) % MAX_AFTERIMAGES;
        g.active = true;
        g.x = player.x;
        g.y = hoverY;
        g.z = player.z;
        g.sx = player.facingSign * formScale * poseScaleBoost;
        g.sy = formScale * poseScaleBoost;
        g.age = 0;
        g.maxAge = 0.28;
      }
    } else {
      this.ghostSpawnAccum = 0.04;
    }
    let ghostCount = 0;
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      const g = this.afterimages[i];
      if (!g.active) continue;
      g.age += dt;
      if (g.age >= g.maxAge) {
        g.active = false;
        continue;
      }
      const alpha = (1 - g.age / g.maxAge) * 0.46;
      this.ghostOffsets[ghostCount * 3] = g.x;
      this.ghostOffsets[ghostCount * 3 + 1] = g.y;
      this.ghostOffsets[ghostCount * 3 + 2] = g.z;
      this.ghostScaleAge[ghostCount * 3] = g.sx;
      this.ghostScaleAge[ghostCount * 3 + 1] = g.sy;
      this.ghostScaleAge[ghostCount * 3 + 2] = alpha;
      ghostCount += 1;
    }
    (this.afterimageMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = ghostCount;
    this.afterimageMesh.visible = ghostCount > 0;
    if (ghostCount > 0) {
      this.ghostAttrOffset.needsUpdate = true;
      this.ghostAttrScaleAge.needsUpdate = true;
      this.afterimageMat.uniforms.uMap.value =
        this.activeActionPose === "cleave" ? this.immortalCleaveTex : this.immortalTiers[highIdx];
      this.afterimageMat.uniforms.uColor.value.set(player.schoolAuraHex);
      this.afterimageMat.uniforms.uCameraRight.value.copy(camRight);
      this.afterimageMat.uniforms.uCameraUp.value.copy(camUp);
    }

    const showEvolution = tierVal > 0.02 || burst > 0.02;
    this.immortalBackHaloMesh.visible = showEvolution;
    if (showEvolution) {
      const haloScale = (0.94 + tierVal * 0.055) * (1 + burst * 0.06);
      this.immortalBackHaloMesh.position.set(player.x, hoverY, player.z);
      this.immortalBackHaloMesh.quaternion.copy(camera.quaternion);
      this.immortalBackHaloMesh.scale.set(player.facingSign * haloScale, haloScale, 1);
      this.immortalBackHaloMat.uniforms.uTime.value = elapsed;
      this.immortalBackHaloMat.uniforms.uFormTier.value = tierVal;
      this.immortalBackHaloMat.uniforms.uMoveAmt.value = moveAmt;
      this.immortalBackHaloMat.uniforms.uLevelBurst.value = burst;
      this.immortalBackHaloMat.uniforms.uSchoolColor.value.set(player.schoolAuraHex);
    }

    this.immortalPedestalMesh.visible = showEvolution;
    if (showEvolution) {
      const pedScale = 0.95 + tierVal * 0.11 + burst * 0.12;
      this.immortalPedestalMesh.position.set(player.x, player.y + 0.065, player.z);
      this.immortalPedestalMesh.scale.setScalar(pedScale);
      this.immortalPedestalMat.uniforms.uTime.value = elapsed;
      this.immortalPedestalMat.uniforms.uFormTier.value = tierVal;
      this.immortalPedestalMat.uniforms.uSchoolColor.value.set(player.schoolAuraHex);
      this.immortalPedestalMat.uniforms.uLevelBurst.value = burst;
    }

    const showPillar = burst > 0.015;
    this.ascensionPillarMesh.visible = showPillar;
    if (showPillar) {
      this.ascensionPillarMesh.position.set(player.x, player.y + 0.02, player.z);
      this.ascensionPillarMesh.rotation.set(
        0,
        Math.atan2(camera.position.x - player.x, camera.position.z - player.z),
        0
      );
      this.ascensionPillarMat.uniforms.uTime.value = elapsed;
      this.ascensionPillarMat.uniforms.uBurst.value = burst;
      this.ascensionPillarMat.uniforms.uSchoolColor.value.set(player.schoolAuraHex);
    }

    // 2. Boss billboard using bespoke Song-Yuan ink sprites
    if (tribulation.active && tribulation.bossKind !== "none") {
      this.bossMesh.visible = true;
      this.bossShadow.visible = true;
      const bk = tribulation.bossKind;
      let tex = this.bossMesh.userData.dragon;
      let scale = 14.4;
      let aura = "#D6AE45";
      let envTint = "#E0D6BA";
      let envMix = 0.12;
      let yBase = 1.65;

      if (bk === "heart_sword") {
        tex = this.bossMesh.userData.swordDemon;
        scale = 7.4;
        aura = "#8A6AD8";
        envTint = "#C8CBD4";
        envMix = 0.16;
        yBase = 0.3;
      } else if (bk === "inner_demon") {
        tex = this.bossMesh.userData.innerDemon;
        scale = 8.4;
        aura = "#B83B2A";
        envTint = "#D2D6DC";
        envMix = 0.18;
        yBase = 0.55;
      } else if (bk === "bamboo_spirit") {
        tex = this.bossMesh.userData.bambooSpirit;
        scale = 13.2;
        aura = "#4F9B7D";
        envTint = "#D4E8DA";
        envMix = 0.1;
        yBase = 1.1;
      } else if (bk === "sword_colossus") {
        tex = this.bossMesh.userData.swordDemon;
        scale = 13.8;
        aura = "#C67B3E";
        envTint = "#E3C0A2";
        envMix = 0.2;
        yBase = 0.9;
      } else if (bk === "frost_serpent") {
        tex = this.bossMesh.userData.frostSerpent;
        scale = 13.6;
        aura = "#6FA8CC";
        envTint = "#D2E4F2";
        envMix = 0.12;
        yBase = 1.45;
      } else if (bk === "flame_dragon") {
        tex = this.bossMesh.userData.dragon;
        scale = 14.8;
        aura = "#FF6E2B";
        envTint = "#FF8B4A";
        envMix = 0.52;
        yBase = 1.65;
      } else if (bk === "blood_asura") {
        tex = this.bossMesh.userData.swordDemon;
        scale = 14.0;
        aura = "#E03248";
        envTint = "#E05060";
        envMix = 0.56;
        yBase = 1.0;
      } else if (bk === "abyss_lord") {
        tex = this.bossMesh.userData.innerDemon;
        scale = 13.8;
        aura = "#9E6BFF";
        envTint = "#B58CFF";
        envMix = 0.48;
        yBase = 1.0;
      } else if (bk === "lotus_immortal") {
        tex = this.bossMesh.userData.bambooSpirit;
        scale = 13.6;
        aura = "#58DFC8";
        envTint = "#E2FAF4";
        envMix = 0.36;
        yBase = 1.25;
      } else if (bk === "celestial_general") {
        tex = this.bossMesh.userData.swordDemon;
        scale = 14.2;
        aura = "#F2CA6B";
        envTint = "#FFE4A6";
        envMix = 0.48;
        yBase = 1.1;
      } else if (bk === "astral_dragon") {
        tex = this.bossMesh.userData.frostSerpent;
        scale = 14.6;
        aura = "#8BC2FF";
        envTint = "#A8C8FF";
        envMix = 0.52;
        yBase = 1.5;
      } else if (bk === "thunder_deity") {
        tex = this.bossMesh.userData.innerDemon;
        scale = 14.4;
        aura = "#CA9CFF";
        envTint = "#D9BDFF";
        envMix = 0.5;
        yBase = 1.1;
      } else if (bk === "chaos_progenitor") {
        tex = this.bossMesh.userData.dragon;
        scale = 15.6;
        aura = "#F5D77A";
        envTint = "#F2DA94";
        envMix = 0.46;
        yBase = 1.8;
      }

      this.bossMat.uniforms.uMap.value = tex;
      this.bossMat.uniforms.uTime.value = elapsed;
      this.bossMat.uniforms.uBossRecoilX.value = tribulation.bossRecoilX;
      this.bossMat.uniforms.uHitFlash.value = tribulation.bossHitFlash;
      this.bossMat.uniforms.uDemonSilhouette.value = 0.0;
      this.bossMat.uniforms.uAuraColor.value.set(aura);
      this.bossMat.uniforms.uMeditate.value = 0.65;
      this.bossMat.uniforms.uEnvTint.value.set(envTint);
      this.bossMat.uniforms.uEnvMix.value = envMix;
      this.bossMesh.position.set(
        tribulation.bossX,
        yBase + Math.sin(elapsed * 1.9) * 0.26,
        tribulation.bossZ
      );
      this.bossMesh.quaternion.copy(camera.quaternion);
      this.bossMesh.scale.set(scale, scale, 1);
      this.bossShadow.position.set(tribulation.bossX, 0.03, tribulation.bossZ);
      this.bossShadow.scale.set(scale * 0.42, scale * 0.42, 1);
    } else {
      this.bossMesh.visible = false;
      this.bossShadow.visible = false;
    }

    // Atmospheric tinting (v7.3: preparsed colors, no per-frame hex parsing)
    const envTint = darkStormMix > 0.25 ? TINT_STORM : TINT_CLEAR;
    for (const b of [
      this.crowBatch,
      this.wolfBatch,
      this.golemBatch,
      this.foxBatch,
      this.impBatch,
      this.wraithBatch,
      this.mantisBatch,
      this.toadBatch,
      this.bronzeBatch,
      this.wardenBatch,
    ]) {
      b.uniforms.uEnvTint.value.copy(envTint);
      b.uniforms.uEnvMix.value = darkStormMix > 0.25 ? 0.62 * darkStormMix : 0.0;
      b.uniforms.uDarkMode.value =
        b === this.golemBatch || b === this.bronzeBatch ? darkStormMix * 0.88 : darkStormMix * 0.8;
    }

    // 3. Populate instanced monster batches & ground shadows
    this.crowBatch.count = 0;
    this.wolfBatch.count = 0;
    this.golemBatch.count = 0;
    this.foxBatch.count = 0;
    this.impBatch.count = 0;
    this.wraithBatch.count = 0;
    this.mantisBatch.count = 0;
    this.toadBatch.count = 0;
    this.bronzeBatch.count = 0;
    this.wardenBatch.count = 0;
    let shCount = 0;

    const list = horde.monsters;
    for (let i = 0; i < MAX_MONSTERS; i++) {
      const m = list[i];
      if (!m.active) continue;
      const hpRatio = m.hp / Math.max(1, m.maxHp);
      // Volatile ember_imp carries persistent subtle cinnabar ember glow so danger reads immediately!
      const burnFlag = m.kind === "ember_imp" ? 1 : m.burnTimer > 0 ? 1 : 0;
      let batch = this.golemBatch;
      if (m.kind === "crow") batch = this.crowBatch;
      else if (m.kind === "ink_archer") batch = this.foxBatch;
      else if (m.kind === "wolf" || m.kind === "lunge_wolf" || m.kind === "shadow_clone") batch = this.wolfBatch;
      else if (m.kind === "ember_imp") batch = this.impBatch;
      else if (m.kind === "sword_wraith") batch = this.wraithBatch;
      else if (m.kind === "bamboo_mantis") batch = this.mantisBatch;
      else if (m.kind === "frost_toad") batch = this.toadBatch;
      else if (m.kind === "shield_guard") batch = this.bronzeBatch;
      else if (m.kind === "elite_warden" || m.kind === "banner_monk") batch = this.wardenBatch;

      const yOffset =
        m.kind === "crow"
          ? 0.35 + Math.sin(elapsed * 5 + m.seed) * 0.14
          : m.kind === "ink_archer"
            ? 0.14 + Math.sin(elapsed * 3.4 + m.seed) * 0.07
            : m.kind === "frost_toad"
              ? Math.max(0, Math.sin(horde.animClock * 4.2 + m.seed)) * 0.38
              : 0;
      // Telegraphing lunge wolf / sword wraith flashes faint crimson warning pulse
      const displayFlash =
        m.lungeState === "telegraph" ? Math.max(m.hitFlash, 0.42 + 0.22 * Math.sin(elapsed * 22)) : m.hitFlash;
      const animState =
        m.lungeState === "telegraph" ? 1 : m.lungeState === "lunging" ? 2 : 0;
      const bisectAngle = m.bisect ? m.killAngle : -10.0;

      this.pushBatch(
        batch,
        m.x,
        yOffset,
        m.z,
        hpRatio,
        displayFlash,
        m.dissolve,
        m.scale,
        m.seed,
        m.facing,
        m.thunderMarks,
        burnFlag,
        m.deathColorR,
        m.deathColorG,
        m.deathColorB,
        m.hitTiltX,
        animState,
        bisectAngle
      );

      if (m.dissolve < 0.7 && shCount < MAX_MONSTERS) {
        this.shadowOffsets[shCount * 3] = m.x;
        this.shadowOffsets[shCount * 3 + 1] = 0;
        this.shadowOffsets[shCount * 3 + 2] = m.z;
        this.shadowScales[shCount] = m.scale * 0.78;
        shCount += 1;
      }
    }

    this.finalizeBatch(this.crowBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.wolfBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.golemBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.foxBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.impBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.wraithBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.mantisBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.toadBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.bronzeBatch, elapsed, camRight, camUp);
    this.finalizeBatch(this.wardenBatch, elapsed, camRight, camUp);

    (this.shadowMesh.geometry as THREE.InstancedBufferGeometry).instanceCount = shCount;
    this.shadowMesh.visible = shCount > 0;
    uploadInstancePrefix(shCount, this.shadowAttrOffset, this.shadowAttrScale);

    // 4. Populate spirit orbs
    this.orbMat.uniforms.uCameraRight.value.copy(camRight);
    this.orbMat.uniforms.uCameraUp.value.copy(camUp);
    let orbCount = 0;
    for (let i = 0; i < MAX_ORBS; i++) {
      const o = horde.orbs[i];
      if (!o.active) continue;
      this.orbDummy.position.set(o.x, o.y, o.z);
      const s = o.healAmount > 0 ? 1.4 : 0.72 + Math.min(0.38, o.value * 0.03);
      this.orbDummy.scale.set(s, s, s);
      this.orbDummy.rotation.set(0, 0, 0);
      this.orbDummy.updateMatrix();
      this.orbMesh.setMatrixAt(orbCount, this.orbDummy.matrix);
      if (o.healAmount > 0) {
        this.orbColor.setRGB(0.88, 0.28, 0.22);
      } else {
        this.orbColor.setRGB(0.24, 0.68, 0.66);
      }
      this.orbMesh.setColorAt(orbCount, this.orbColor);
      orbCount += 1;
    }
    this.orbMesh.count = orbCount;
    this.orbMesh.visible = orbCount > 0;
    uploadInstancePrefix(orbCount, this.orbMesh.instanceMatrix, this.orbMesh.instanceColor);
  }
}
