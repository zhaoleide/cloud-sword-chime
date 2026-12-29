import * as THREE from "three";
import { ARENA_RADIUS } from "../data/realmsData";
import { getLandRadiusAtAngle, getStageDef } from "../data/stagesData";
import { TOWN_RADIUS } from "../data/worldContentData";
import type { RealmDefinition, SceneryKey, SecretThemeOverride, StageDefinition } from "../types";
import {
  CLOUD_FRAG,
  CLOUD_VERT,
  GROUND_FRAG,
  GROUND_VERT,
  MOUNTAIN_FRAG,
  MOUNTAIN_VERT,
  OCEAN_FRAG,
  OCEAN_VERT,
} from "./shaders/inkShaders";

export class EnvironmentRenderer {
  private readonly groundMat: THREE.ShaderMaterial;
  private readonly oceanMat: THREE.ShaderMaterial;
  private readonly cloudMatA: THREE.ShaderMaterial;
  private readonly cloudMatB: THREE.ShaderMaterial;
  private readonly mountainMats: THREE.ShaderMaterial[] = [];
  private readonly mountainPlanes: Array<{ mesh: THREE.Mesh; px: number; baseZ: number }> = [];
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyMesh: THREE.Mesh;
  private readonly inkSize = 1024;
  private readonly inkCanvas: HTMLCanvasElement;
  private readonly inkCtx: CanvasRenderingContext2D;
  private readonly inkTex: THREE.CanvasTexture;
  private fadeTimer = 0;
  private inkActiveTicks = 0;

  private readonly rainLines: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  private readonly rainCount = 380;
  private readonly pineMatNear: THREE.MeshBasicMaterial;
  private readonly pineMatFar: THREE.MeshBasicMaterial;
  private readonly innerInst: THREE.InstancedMesh;
  private readonly outerInst: THREE.InstancedMesh;
  private readonly sceneryTextures: Record<SceneryKey, THREE.Texture>;
  private stageDef: StageDefinition = getStageDef("terrace");
  private secretTheme: SecretThemeOverride | null = null;
  private townAtmosphere = false;
  private activeRadius = ARENA_RADIUS;
  private hasCoastalBay = true;
  private sceneryBlockedFn: ((x: number, z: number) => boolean) | null = null;
  private readonly cPine = new THREE.Color("#FFFFFF");
  private readonly cPineFar = new THREE.Color("#CFC8B8");
  private readonly cSecondary = new THREE.Color("#C8CEBE");
  private readonly cRain = new THREE.Color("#9AAAB0");
  private readonly cOceanDeep = new THREE.Color("#255A6B");
  private readonly cOceanShallow = new THREE.Color("#4B8B8E");
  private readonly cFoam = new THREE.Color("#DCE8E5");
  private lastDarkMix = 0;
  inCombat = false;

  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly dustPoints: THREE.Points;
  private readonly dustPositions: Float32Array;
  private readonly dustCount = 210;
  private readonly dustMat: THREE.PointsMaterial;

  private readonly cBase = new THREE.Color();
  private readonly cAccent = new THREE.Color();
  private readonly cCloudA = new THREE.Color();
  private readonly cCloudB = new THREE.Color();
  private readonly cFog = new THREE.Color();
  private readonly cSkyTop = new THREE.Color();
  private readonly cSkyHor = new THREE.Color();
  private readonly tmpA = new THREE.Color();
  private readonly tmpB = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    sceneryTextures: Record<SceneryKey, THREE.Texture>,
    lightPositions?: THREE.Vector4[],
    lightColors?: THREE.Vector3[]
  ) {
    this.sceneryTextures = sceneryTextures;
    const pineTexture = sceneryTextures.pine;
    const fallbackPos = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 0));
    const fallbackCol = Array.from({ length: 12 }, () => new THREE.Vector3(0, 0, 0));
    // 1. Dynamic fading ink splatter canvas over the grand floating realm (2048px)
    this.inkCanvas = document.createElement("canvas");
    this.inkCanvas.width = this.inkSize;
    this.inkCanvas.height = this.inkSize;
    this.inkCtx = this.inkCanvas.getContext("2d")!;
    this.inkCtx.clearRect(0, 0, this.inkSize, this.inkSize);
    this.inkTex = new THREE.CanvasTexture(this.inkCanvas);
    this.inkTex.minFilter = THREE.LinearFilter;
    this.inkTex.magFilter = THREE.LinearFilter;

    // 2. Grand continent terrain (840u diameter combat / 370u town)
    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uArenaRadius: { value: ARENA_RADIUS },
        uGroundStyle: { value: 0 },
        uRimStyle: { value: 0 },
        uHasBay: { value: 1.0 },
        uCombatCalm: { value: 0.0 },
        uBaseColor: { value: new THREE.Color("#E5DEC9") },
        uSecondaryColor: { value: new THREE.Color("#C8CEBE") },
        uAccentColor: { value: new THREE.Color("#8F8A7B") },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uInkMap: { value: this.inkTex },
        uLightPos: { value: lightPositions ?? fallbackPos },
        uLightCol: { value: lightColors ?? fallbackCol },
      },
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      transparent: true,
      depthWrite: true,
    });
    const groundGeo = new THREE.PlaneGeometry(ARENA_RADIUS * 2.45, ARENA_RADIUS * 2.45, 1, 1);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMesh = new THREE.Mesh(groundGeo, this.groundMat);
    groundMesh.position.y = 0;
    scene.add(groundMesh);

    // 2b. Vast 3D Song-Yuan Ocean surrounding the continent & filling the southeast coastal bay (1 Draw Call!)
    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uArenaRadius: { value: ARENA_RADIUS },
        uRimStyle: { value: 0 },
        uHasBay: { value: 1.0 },
        uOceanDeep: { value: new THREE.Color("#255A6B") },
        uOceanShallow: { value: new THREE.Color("#4B8B8E") },
        uFoamColor: { value: new THREE.Color("#DCE8E5") },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
      },
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const oceanGeo = new THREE.PlaneGeometry(2200, 2200, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    oceanMesh.position.y = -1.42;
    oceanMesh.renderOrder = 2;
    scene.add(oceanMesh);

    // 3. Sky gradient dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color("#CFC7B6") },
        uBottom: { value: new THREE.Color("#EAE4D7") },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBottom;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.45 + 0.12, 0.0, 1.0);
          vec3 col = mix(uBottom, uTop, h);
          gl_FragColor = vec4(min(col, vec3(0.81)), 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1450, 24, 16), this.skyMat);
    scene.add(this.skyMesh);

    // 4. Two layered rolling outer-sea cloud seas framing the horizon without covering coastal surf
    const cloudGeo = new THREE.PlaneGeometry(2100, 2100, 64, 64);
    cloudGeo.rotateX(-Math.PI / 2);
    this.cloudMatA = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDrift: { value: 1.0 },
        uOpacity: { value: 0.68 },
        uArenaRadius: { value: ARENA_RADIUS },
        uColorA: { value: new THREE.Color("#DFD8C8") },
        uColorB: { value: new THREE.Color("#BEB8AA") },
      },
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const cloudA = new THREE.Mesh(cloudGeo, this.cloudMatA);
    cloudA.position.y = -0.65;
    scene.add(cloudA);

    this.cloudMatB = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDrift: { value: -0.58 },
        uOpacity: { value: 0.85 },
        uArenaRadius: { value: ARENA_RADIUS },
        uColorA: { value: new THREE.Color("#CFC8B8") },
        uColorB: { value: new THREE.Color("#A8A294") },
      },
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const cloudB = new THREE.Mesh(cloudGeo.clone(), this.cloudMatB);
    cloudB.position.y = -4.8;
    scene.add(cloudB);

    // 5. Three towering distant Mi-Fu misty mountain ranges well beyond the playable continent
    const layerSpecs = [
      { z: -520, y: 42, w: 1500, h: 140, op: 0.72, seed: 1.7, px: 0.20 },
      { z: -610, y: 62, w: 1850, h: 190, op: 0.56, seed: 4.3, px: 0.34 },
      { z: -710, y: 84, w: 2250, h: 250, op: 0.40, seed: 7.9, px: 0.48 },
    ];
    for (const s of layerSpecs) {
      const mMat = new THREE.ShaderMaterial({
        uniforms: {
          uInkColor: { value: new THREE.Color("#73797A") },
          uMistColor: { value: new THREE.Color("#DED7C6") },
          uOpacity: { value: s.op },
          uSeed: { value: s.seed },
        },
        vertexShader: MOUNTAIN_VERT,
        fragmentShader: MOUNTAIN_FRAG,
        transparent: true,
        depthWrite: false,
      });
      this.mountainMats.push(mMat);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mMat);
      plane.position.set(0, s.y, s.z);
      this.mountainPlanes.push({ mesh: plane, px: s.px, baseZ: s.z });
      scene.add(plane);
    }

    // 6. Grand-world staggered flora & landmarks batched into 2 InstancedMesh (150 near + 64 horizon = 2 drawCalls!)
    this.pineMatNear = new THREE.MeshBasicMaterial({
      map: pineTexture,
      color: new THREE.Color("#FFFFFF"),
      transparent: true,
      depthWrite: false,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    this.pineMatFar = new THREE.MeshBasicMaterial({
      map: pineTexture,
      color: new THREE.Color("#CFC8B8"),
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });
    const baseSceneryGeo = new THREE.PlaneGeometry(1, 1);
    baseSceneryGeo.translate(0, 0.44, 0);

    this.innerInst = new THREE.InstancedMesh(baseSceneryGeo, this.pineMatNear, 150);
    this.innerInst.renderOrder = 13;
    this.innerInst.frustumCulled = false;
    scene.add(this.innerInst);

    this.outerInst = new THREE.InstancedMesh(baseSceneryGeo, this.pineMatFar, 64);
    this.outerInst.frustumCulled = false;
    scene.add(this.outerInst);
    this.rebuildSceneryLayout(this.stageDef, ARENA_RADIUS, true);

    // 7. 3D slanted soft misty rain streaks (subtle ink-wash rainfall)
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 76;
      const ry = Math.random() * 24;
      const rz = (Math.random() - 0.5) * 76;
      const len = 0.85 + Math.random() * 1.1;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.22 * len;
      this.rainPositions[i * 6 + 4] = ry - len;
      this.rainPositions[i * 6 + 5] = rz + 0.08 * len;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: "#9AAAB0",
      transparent: true,
      opacity: 0.0,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);

    // 8. Soft circular spirit motes (CanvasTexture circle eliminates square point sprites!)
    const dotCanvas = document.createElement("canvas");
    dotCanvas.width = 64;
    dotCanvas.height = 64;
    const dctx = dotCanvas.getContext("2d")!;
    const dg = dctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    dg.addColorStop(0, "rgba(255,255,255,1)");
    dg.addColorStop(0.45, "rgba(255,255,255,0.55)");
    dg.addColorStop(1, "rgba(255,255,255,0)");
    dctx.fillStyle = dg;
    dctx.fillRect(0, 0, 64, 64);
    const dotTex = new THREE.CanvasTexture(dotCanvas);

    this.dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 76;
      this.dustPositions[i * 3 + 1] = 0.6 + Math.random() * 14;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 76;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      map: dotTex,
      color: "#2B7A78",
      size: 0.34,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    scene.add(this.dustPoints);
  }

  get isDarkScene(): boolean {
    return this.lastDarkMix > 0.45;
  }

  get darkMix(): number {
    return this.lastDarkMix;
  }

  private rebuildSceneryLayout(stage: StageDefinition, activeRadius = this.activeRadius, hasBay = this.hasCoastalBay): void {
    this.activeRadius = activeRadius;
    this.hasCoastalBay = hasBay;
    const dummy = new THREE.Object3D();
    const innerCount = 150;
    const isTown = activeRadius <= TOWN_RADIUS + 5;
    const rim = isTown ? 0 : stage.rimStyle;
    const scaleFactor = activeRadius / 420;
    const mode = stage.layoutMode;

    let placed = 0;
    const tryPlace = (x: number, z: number, size: number, yOff = -0.35, idx = placed) => {
      if (placed >= innerCount) return;
      const dist = Math.hypot(x, z);
      if (dist < (isTown ? 32 : 28)) return;
      const ang = Math.atan2(z, x);
      const landLim = getLandRadiusAtAngle(ang, rim, activeRadius, hasBay) - 10;
      if (dist > landLim) return;
      // Avoid blocking north main avenue near central dais/spawns
      if (Math.abs(x) < 15 && z > -24 && z < 24) return;
      if (this.sceneryBlockedFn && this.sceneryBlockedFn(x, z)) return;
      dummy.position.set(x, yOff + ((idx % 3) * 0.14), z);
      dummy.rotation.set(0, Math.sin(idx * 1.7) * 0.18, 0);
      dummy.scale.set(idx % 2 === 0 ? size : -size, size, 1);
      dummy.updateMatrix();
      this.innerInst.setMatrixAt(placed++, dummy.matrix);
    };

    for (let i = 0; i < 320 && placed < innerCount; i++) {
      const golden = i * 2.3999632;
      const t = (i + 0.5) / 320;
      let rBase = Math.sqrt(t) * (activeRadius - 14);
      let ang = golden;
      if (mode === "bridge_corridor" || mode === "cross_avenue") {
        // Cluster slightly away from central cross roads
        const armMod = Math.abs(Math.sin(ang * 2.0));
        if (armMod < 0.14) ang += 0.22;
      } else if (mode === "nine_palace") {
        rBase = (0.18 + ((i % 7) / 7) * 0.78) * (activeRadius - 18);
      } else if (mode === "rift_flanks") {
        rBase = (0.16 + ((i % 9) / 9) * 0.80) * (activeRadius - 16);
      }
      const x = Math.cos(ang) * rBase;
      const z = Math.sin(ang) * rBase;
      const baseSize = isTown ? 8.2 : 10.5;
      const size = (baseSize + (i % 5) * 1.85) * (isTown ? 1.0 : Math.max(0.75, scaleFactor * 0.95 + 0.18));
      tryPlace(x, z, size, -0.35, i);
    }
    this.innerInst.count = placed;
    this.innerInst.instanceMatrix.needsUpdate = true;

    const outerCount = 64;
    let oPlaced = 0;
    for (let i = 0; i < outerCount; i++) {
      const jitter = Math.cos(i * 2.7) * 0.04;
      const ang = -Math.PI + (i / outerCount) * Math.PI * 2 + jitter;
      const landR = getLandRadiusAtAngle(ang, rim, activeRadius, hasBay);
      const dist = landR - 6.0 - (i % 3) * 8.0;
      if (dist < 24) continue;
      const ox = Math.cos(ang) * dist;
      const oz = Math.sin(ang) * dist;
      if (this.sceneryBlockedFn && this.sceneryBlockedFn(ox, oz)) continue;
      const size = (isTown ? 15.0 : 22.0) + ((i * 3) % 4) * 3.5;
      dummy.position.set(ox, -0.65 + ((i * 2) % 3) * 0.5, oz);
      dummy.rotation.set(0, Math.cos(i * 2.1) * 0.18, 0);
      dummy.scale.set(i % 2 === 1 ? size : -size, size, 1);
      dummy.updateMatrix();
      this.outerInst.setMatrixAt(oPlaced++, dummy.matrix);
    }
    this.outerInst.count = oPlaced;
    this.outerInst.instanceMatrix.needsUpdate = true;
  }

  syncSceneryWithMap(worldMap: { isSceneryBlocked: (x: number, z: number) => boolean }): void {
    this.sceneryBlockedFn = (x, z) => worldMap.isSceneryBlocked(x, z);
    this.rebuildSceneryLayout(this.stageDef, this.activeRadius, this.hasCoastalBay);
  }

  paintSplatter(worldX: number, worldZ: number, radius: number, color: string): void {
    const u = worldX / (ARENA_RADIUS * 2.25) + 0.5;
    const v = worldZ / (ARENA_RADIUS * 2.25) + 0.5;
    const cx = u * this.inkSize;
    const cy = v * this.inkSize;
    const r = (radius / (ARENA_RADIUS * 2.25)) * this.inkSize;

    const ctx = this.inkCtx;
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, color);
    grad.addColorStop(0.65, color.replace(/[\d.]+\)$/, "0.14)"));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.inkActiveTicks = 36;
    this.inkTex.needsUpdate = true;
  }

  clearInkMap(): void {
    this.inkCtx.clearRect(0, 0, this.inkSize, this.inkSize);
    this.inkActiveTicks = 0;
    this.inkTex.needsUpdate = true;
  }

  private syncWorldRadiusUniforms(radius: number, rimStyle: number, hasBay: boolean): void {
    this.activeRadius = radius;
    this.hasCoastalBay = hasBay;
    const bayF = hasBay ? 1.0 : 0.0;
    this.groundMat.uniforms.uArenaRadius.value = radius;
    this.groundMat.uniforms.uRimStyle.value = rimStyle;
    this.groundMat.uniforms.uHasBay.value = bayF;
    this.oceanMat.uniforms.uArenaRadius.value = radius;
    this.oceanMat.uniforms.uRimStyle.value = rimStyle;
    this.oceanMat.uniforms.uHasBay.value = bayF;
    this.cloudMatA.uniforms.uArenaRadius.value = radius;
    this.cloudMatB.uniforms.uArenaRadius.value = radius;
  }

  applySecretTheme(override: SecretThemeOverride | null): void {
    this.secretTheme = override;
    if (override) {
      this.townAtmosphere = false;
      const tex = this.sceneryTextures[override.sceneryKey] ?? this.sceneryTextures.pine;
      this.pineMatNear.map = tex;
      this.pineMatNear.needsUpdate = true;
      this.pineMatFar.map = tex;
      this.pineMatFar.needsUpdate = true;
      const rim = override.rimStyle ?? this.stageDef.rimStyle;
      this.groundMat.uniforms.uGroundStyle.value = override.groundStyle ?? this.stageDef.groundStyle;
      this.groundMat.uniforms.uSecondaryColor.value.set(override.tintSecondary);
      this.syncWorldRadiusUniforms(ARENA_RADIUS, rim, true);
      this.rebuildSceneryLayout(
        {
          ...this.stageDef,
          layoutMode: override.layoutMode ?? this.stageDef.layoutMode,
          rimStyle: rim,
        },
        ARENA_RADIUS,
        true
      );
      this.lastDarkMix = override.baseDarkness;
      if (
        override.weatherStyle === "snowflakes" ||
        override.weatherStyle === "rising_embers" ||
        override.weatherStyle === "ghost_wisps" ||
        override.weatherStyle === "lotus_petals"
      ) {
        this.rainMat.opacity = 0;
        this.rainLines.visible = false;
      }
    }
  }

  setTownAtmosphere(isTown: boolean): void {
    this.townAtmosphere = isTown;
    if (isTown) {
      this.secretTheme = null;
      const tex = this.sceneryTextures.pine;
      this.pineMatNear.map = tex;
      this.pineMatNear.needsUpdate = true;
      this.pineMatFar.map = tex;
      this.pineMatFar.needsUpdate = true;
      this.groundMat.uniforms.uGroundStyle.value = 0;
      this.groundMat.uniforms.uSecondaryColor.value.set("#CBD2BF");
      this.syncWorldRadiusUniforms(TOWN_RADIUS, 0, true);
      this.rebuildSceneryLayout(getStageDef("terrace"), TOWN_RADIUS, true);
      this.rainMat.opacity = 0;
      this.rainLines.visible = false;
      this.lastDarkMix = 0;
      this.clearInkMap();
    } else {
      this.setStage(this.stageDef);
    }
  }

  setStage(stage: StageDefinition): void {
    this.stageDef = stage;
    this.townAtmosphere = false;
    this.secretTheme = null;
    const tex = this.sceneryTextures[stage.sceneryKey] ?? this.sceneryTextures.pine;
    this.pineMatNear.map = tex;
    this.pineMatNear.needsUpdate = true;
    this.pineMatFar.map = tex;
    this.pineMatFar.needsUpdate = true;
    this.groundMat.uniforms.uGroundStyle.value = stage.groundStyle;
    this.groundMat.uniforms.uSecondaryColor.value.set(stage.tintSecondary);
    this.syncWorldRadiusUniforms(ARENA_RADIUS, stage.rimStyle, true);
    this.rebuildSceneryLayout(stage, ARENA_RADIUS, true);
    this.lastDarkMix = stage.baseDarkness;
    // Reset stale rain tint/opacity cleanly on particle-only weather styles
    if (stage.weatherStyle === "snowflakes" || stage.weatherStyle === "rising_embers" || stage.weatherStyle === "ghost_wisps" || stage.weatherStyle === "lotus_petals") {
      this.rainMat.opacity = 0;
      this.rainLines.visible = false;
    }
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    realm: RealmDefinition,
    nextRealm: RealmDefinition,
    blend: number,
    scene: THREE.Scene,
    ambientLight: THREE.AmbientLight,
    dirLight: THREE.DirectionalLight
  ): number {
    this.groundMat.uniforms.uTime.value = elapsed;
    this.oceanMat.uniforms.uTime.value = elapsed;
    this.oceanMat.uniforms.uPlayerPos.value.set(playerX, 0, playerZ);
    this.cloudMatA.uniforms.uTime.value = elapsed;
    this.cloudMatB.uniforms.uTime.value = elapsed;
    this.skyMesh.position.set(playerX, 0, playerZ);
    for (const mp of this.mountainPlanes) {
      mp.mesh.position.x = playerX * mp.px;
      mp.mesh.position.z = mp.baseZ + playerZ * 0.25;
    }

    // Gradually fade ink splatter only while active (0 CPU fills & 0 GPU uploads when idle / in Town)
    if (this.inkActiveTicks > 0) {
      this.fadeTimer += dt;
      if (this.fadeTimer >= 0.45) {
        this.fadeTimer = 0;
        this.inkActiveTicks -= 1;
        if (this.inkActiveTicks === 0) {
          this.inkCtx.clearRect(0, 0, this.inkSize, this.inkSize);
        } else {
          const ctx = this.inkCtx;
          ctx.save();
          ctx.globalCompositeOperation = "destination-out";
          ctx.fillStyle = "rgba(0,0,0,0.08)";
          ctx.fillRect(0, 0, this.inkSize, this.inkSize);
          ctx.restore();
        }
        this.inkTex.needsUpdate = true;
      }
    }

    // World-locked palette: town uses warm Song-Yuan morning mist; secret realms use override themes!
    const st = this.stageDef;
    const sr = this.secretTheme;
    const lerpCol = (out: THREE.Color, a: string, b: string) => {
      this.tmpA.set(a);
      this.tmpB.set(b);
      out.copy(this.tmpA).lerp(this.tmpB, blend);
      return out;
    };

    const gBase = this.cBase.set(this.townAtmosphere ? "#EAE2CC" : sr ? sr.tintGround : st.tintGround);
    const gAcc = this.cAccent.set(this.townAtmosphere ? "#8E8774" : sr ? sr.tintAccent : st.tintAccent);
    const clA = this.cCloudA.set(this.townAtmosphere ? "#EFE8D5" : sr ? sr.tintCloudA : st.tintCloudA);
    const clB = this.cCloudB.set(this.townAtmosphere ? "#C9C0AB" : sr ? sr.tintCloudB : st.tintCloudB);
    const fog = this.cFog.set(this.townAtmosphere ? "#E6DEC9" : sr ? sr.tintFog : st.tintFog);
    const skyT = this.cSkyTop.set(this.townAtmosphere ? "#C9D0CE" : sr ? sr.tintSky : st.tintSky);
    const skyH = this.cSkyHor.set(this.townAtmosphere ? "#F1E9D7" : sr ? sr.tintHorizon : st.tintHorizon);
    this.cSecondary.set(this.townAtmosphere ? "#CBD2BF" : sr ? sr.tintSecondary : st.tintSecondary);

    // Biome-specific ocean palette (沧溟青蓝 / 赤海血浪 / 寒潭玄冰 / 星陨星海)
    if (this.townAtmosphere) {
      this.cOceanDeep.set("#285D6E");
      this.cOceanShallow.set("#57989C");
      this.cFoam.set("#E4ECE9");
    } else if (sr?.groundStyle === 4) {
      this.cOceanDeep.set("#360F16");
      this.cOceanShallow.set("#72202B");
      this.cFoam.set("#CF8E8A");
    } else if (sr?.groundStyle === 7) {
      this.cOceanDeep.set("#1F6B66");
      this.cOceanShallow.set("#52A69A");
      this.cFoam.set("#E4F4EE");
    } else if (st.world === "demon" && !sr) {
      this.cOceanDeep.set(st.id === "lava_hell" ? "#4A180E" : st.id === "blood_sea" ? "#3B1018" : "#18142E");
      this.cOceanShallow.set(st.id === "lava_hell" ? "#9C3414" : st.id === "blood_sea" ? "#7C202D" : "#38285E");
      this.cFoam.set(st.id === "lava_hell" ? "#F0AA5E" : "#CCA2A6");
    } else if (st.world === "divine" || (sr?.groundStyle ?? -1) >= 9) {
      this.cOceanDeep.set("#121B3A");
      this.cOceanShallow.set("#2C457A");
      this.cFoam.set("#CFDFF2");
    } else if (st.id === "frost_abyss") {
      this.cOceanDeep.set("#1B3F56");
      this.cOceanShallow.set("#4C88A8");
      this.cFoam.set("#E6F2F8");
    } else {
      this.cOceanDeep.set("#235568");
      this.cOceanShallow.set("#4D8E92");
      this.cFoam.set("#DCE8E5");
    }

    // Cultivation realm modulates mood/storm contrast instead of washing every map into identical grey
    if (!this.townAtmosphere && !sr) {
      if (realm.id === "ascension") {
        gBase.lerp(this.tmpA.set(realm.groundTint), 0.35);
        fog.lerp(this.tmpA.set(realm.fogColor), 0.45);
        skyT.lerp(this.tmpA.set(realm.skyTop), 0.42);
        skyH.lerp(this.tmpA.set(realm.skyHorizon), 0.55);
        clA.lerp(this.tmpA.set(realm.cloudColorA), 0.48);
      } else if (st.world === "mortal") {
        const mMix = st.id === "terrace" ? 0.85 : 0.30;
        gBase.lerp(lerpCol(this.tmpA, realm.groundTint, nextRealm.groundTint), mMix * (realm.id === "qi" ? 0.25 : 0.65));
        fog.lerp(lerpCol(this.tmpA, realm.fogColor, nextRealm.fogColor), mMix * 0.62);
        skyT.lerp(lerpCol(this.tmpA, realm.skyTop, nextRealm.skyTop), mMix * 0.72);
        skyH.lerp(lerpCol(this.tmpA, realm.skyHorizon, nextRealm.skyHorizon), mMix * 0.55);
        clA.lerp(lerpCol(this.tmpA, realm.cloudColorA, nextRealm.cloudColorA), mMix * 0.5);
        clB.lerp(lerpCol(this.tmpA, realm.cloudColorB, nextRealm.cloudColorB), mMix * 0.5);
        if (st.id === "terrace") {
          gAcc.lerp(lerpCol(this.tmpA, realm.groundAccent, nextRealm.groundAccent), 0.75);
        }
      } else {
        // Demon / Immortal / Divine: preserve 88%+ of signature world palette!
        const subtleStorm = realm.id === "core" ? 0.14 : realm.id === "nascent" ? 0.18 : 0.0;
        if (subtleStorm > 0) {
          skyT.lerp(this.tmpA.set("#0E111A"), subtleStorm);
          fog.lerp(this.tmpA.set("#161A26"), subtleStorm * 0.75);
        }
      }
    }

    const smooth = Math.min(1, dt * 2.2);
    this.groundMat.uniforms.uBaseColor.value.lerp(gBase, smooth);
    this.groundMat.uniforms.uSecondaryColor.value.lerp(this.cSecondary, smooth);
    this.groundMat.uniforms.uAccentColor.value.lerp(gAcc, smooth);
    this.groundMat.uniforms.uFogColor.value.lerp(fog, smooth);
    this.oceanMat.uniforms.uOceanDeep.value.lerp(this.cOceanDeep, smooth);
    this.oceanMat.uniforms.uOceanShallow.value.lerp(this.cOceanShallow, smooth);
    this.oceanMat.uniforms.uFoamColor.value.lerp(this.cFoam, smooth);
    this.oceanMat.uniforms.uFogColor.value.lerp(fog, smooth);
    const targetCalm = this.inCombat ? 1.0 : 0.0;
    this.groundMat.uniforms.uCombatCalm.value +=
      (targetCalm - this.groundMat.uniforms.uCombatCalm.value) * Math.min(1, dt * 4.0);

    const gLum =
      0.299 * this.groundMat.uniforms.uBaseColor.value.r +
      0.587 * this.groundMat.uniforms.uBaseColor.value.g +
      0.114 * this.groundMat.uniforms.uBaseColor.value.b;
    const baseDark = this.townAtmosphere ? 0.0 : sr ? sr.baseDarkness : st.baseDarkness;
    const targetDark =
      !this.townAtmosphere && !sr && realm.id === "ascension"
        ? 0.0
        : Math.max(baseDark, gLum < 0.25 ? 0.85 : gLum < 0.36 ? 0.52 : 0.0);
    this.lastDarkMix += (targetDark - this.lastDarkMix) * smooth;

    this.cloudMatA.uniforms.uColorA.value.lerp(clA, smooth);
    this.cloudMatA.uniforms.uColorB.value.lerp(clB, smooth);
    this.cloudMatB.uniforms.uColorA.value.lerp(clA, smooth);
    this.cloudMatB.uniforms.uColorB.value.lerp(clB, smooth);

    this.skyMat.uniforms.uTop.value.lerp(skyT, smooth);
    this.skyMat.uniforms.uBottom.value.lerp(skyH, smooth);

    if (scene.background instanceof THREE.Color) scene.background.lerp(fog, smooth);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerp(fog, smooth);
      const baseFogD = this.townAtmosphere
        ? 0.0019
        : sr
          ? sr.baseDarkness > 0.4 ? 0.0031 : 0.0023
          : st.world === "divine"
            ? 0.0022
            : st.world === "demon"
              ? 0.0032
              : 0.0024;
      scene.fog.density += (baseFogD - scene.fog.density) * smooth;
    }

    const baseAmb = this.townAtmosphere
      ? 1.08
      : sr
        ? sr.baseDarkness > 0.4 ? 0.88 : 1.0
        : st.world === "demon"
          ? 0.88
          : st.world === "divine"
            ? 0.96
            : THREE.MathUtils.lerp(realm.ambientIntensity, nextRealm.ambientIntensity, blend);
    const baseDir = this.townAtmosphere
      ? 1.24
      : sr
        ? sr.baseDarkness > 0.4 ? 1.06 : 1.18
        : st.world === "demon"
          ? 1.05
          : st.world === "divine"
            ? 1.18
            : THREE.MathUtils.lerp(realm.dirIntensity, nextRealm.dirIntensity, blend);
    ambientLight.intensity += (baseAmb - ambientLight.intensity) * smooth;
    dirLight.intensity += (baseDir - dirLight.intensity) * smooth;

    for (let i = 0; i < this.mountainMats.length; i++) {
      this.mountainMats[i].uniforms.uMistColor.value.lerp(fog, smooth);
      const darkTone = i === 0 ? 0.58 : i === 1 ? 0.72 : 0.84;
      this.tmpA.copy(gAcc).multiplyScalar(darkTone);
      this.mountainMats[i].uniforms.uInkColor.value.lerp(this.tmpA, smooth);
    }

    const pineTarget = this.townAtmosphere
      ? "#DCE2D6"
      : sr
        ? "#E6E0D6"
        : realm.id === "ascension"
          ? "#E6D2A8"
          : st.world === "mortal" && st.id === "terrace" && (realm.id === "core" || realm.id === "nascent")
            ? "#3B4754"
            : st.tintPine;
    this.pineMatNear.color.lerp(this.cPine.set(pineTarget), smooth);
    this.cPineFar.set(pineTarget).lerp(fog, 0.42);
    this.pineMatFar.color.lerp(this.cPineFar, smooth);

    // 9 distinct weather particle styles per map!
    const ws = this.townAtmosphere ? "lotus_petals" : sr ? sr.weatherStyle : st.weatherStyle;
    let rainTarget = 0;
    let rainColorHex = "#9AAAB0";
    let wantAdditive = false;
    if (ws === "crimson_rain") {
      rainTarget = 0.13;
      rainColorHex = "#D6485A";
    } else if (ws === "bamboo_leaves") {
      rainTarget = 0.08;
      rainColorHex = "#B6D4C2";
    } else if (ws === "starlight_rain") {
      rainTarget = 0.16;
      rainColorHex = "#FFE8A8";
      wantAdditive = true;
    } else if (ws === "divine_lightning") {
      rainTarget = 0.12;
      rainColorHex = "#C8A0FF";
      wantAdditive = true;
    } else if (ws === "snowflakes" || ws === "rising_embers" || ws === "ghost_wisps" || ws === "lotus_petals") {
      rainTarget = 0;
    } else {
      rainTarget = Math.min(
        0.16,
        (realm.weather === "night_rain" ? 0.11 : realm.weather === "rain" ? 0.09 : 0.0) + st.extraRainBias * 0.8
      );
    }
    const targetBlending = wantAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
    if (this.rainMat.blending !== targetBlending) {
      this.rainMat.blending = targetBlending;
      this.rainMat.needsUpdate = true;
    }
    this.cRain.set(rainColorHex);
    this.rainMat.color.lerp(this.cRain, smooth);
    this.rainMat.opacity += (rainTarget - this.rainMat.opacity) * smooth;
    this.rainLines.visible = this.rainMat.opacity > 0.01;
    if (this.rainLines.visible) {
      this.rainLines.position.set(playerX, 0, playerZ);
      const speedY = ws === "starlight_rain" ? 36.0 : ws === "crimson_rain" ? 29.0 : 25.0;
      const speedX = ws === "starlight_rain" ? -14.0 : ws === "bamboo_leaves" ? -9.5 : -6.0;
      const streakLen = ws === "starlight_rain" ? 2.8 : 1.5;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPositions[idx] += speedX * dt;
        this.rainPositions[idx + 1] -= speedY * dt;
        this.rainPositions[idx + 2] += 2.2 * dt;
        if (this.rainPositions[idx + 1] < 0) {
          this.rainPositions[idx] = (Math.random() - 0.5) * 76;
          this.rainPositions[idx + 1] = 20 + Math.random() * 10;
          this.rainPositions[idx + 2] = (Math.random() - 0.5) * 76;
        }
        this.rainPositions[idx + 3] = this.rainPositions[idx] + speedX * (streakLen / speedY);
        this.rainPositions[idx + 4] = this.rainPositions[idx + 1] - streakLen;
        this.rainPositions[idx + 5] = this.rainPositions[idx + 2] + 0.14;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Floating / rising / fluttering motes per WeatherStyle
    this.dustPoints.position.set(playerX, 0, playerZ);
    const dustColor = this.townAtmosphere
      ? "#F0DFB0"
      : sr
        ? sr.dustColor
        : realm.id === "ascension"
          ? "#F2CF78"
          : st.dustColor;
    this.dustMat.color.lerp(this.tmpA.set(dustColor), smooth);
    const targetSize =
      ws === "ghost_wisps" ? 0.62 : ws === "snowflakes" ? 0.48 : ws === "lotus_petals" ? 0.52 : ws === "rising_embers" ? 0.42 : 0.36;
    const targetOp =
      ws === "snowflakes" || ws === "ghost_wisps" || ws === "lotus_petals" || ws === "rising_embers" ? 0.72 : 0.46;
    this.dustMat.size += (targetSize - this.dustMat.size) * smooth;
    this.dustMat.opacity += (targetOp - this.dustMat.opacity) * smooth;

    for (let i = 0; i < this.dustCount; i++) {
      const idx = i * 3;
      if (ws === "rising_embers") {
        this.dustPositions[idx] += Math.sin(elapsed * 1.4 + i) * 1.2 * dt;
        this.dustPositions[idx + 1] += (2.4 + (i % 3) * 0.9) * dt;
        if (this.dustPositions[idx + 1] > 16) this.dustPositions[idx + 1] = 0.4;
      } else if (ws === "ghost_wisps") {
        this.dustPositions[idx] += Math.sin(elapsed * 0.7 + i * 1.1) * 0.95 * dt;
        this.dustPositions[idx + 1] += (0.8 + Math.sin(elapsed * 0.9 + i) * 0.45) * dt;
        if (this.dustPositions[idx + 1] > 14) this.dustPositions[idx + 1] = 0.6;
      } else if (ws === "snowflakes") {
        this.dustPositions[idx] += Math.sin(elapsed * 0.9 + i) * 1.1 * dt;
        this.dustPositions[idx + 1] -= (2.8 + (i % 3) * 0.65) * dt;
        if (this.dustPositions[idx + 1] < 0.3) this.dustPositions[idx + 1] = 15.5;
      } else if (ws === "bamboo_leaves" || ws === "lotus_petals") {
        this.dustPositions[idx] += (-4.2 + Math.sin(elapsed * 1.1 + i) * 1.4) * dt;
        this.dustPositions[idx + 1] -= (1.5 + (i % 3) * 0.35) * dt;
        if (this.dustPositions[idx] < -38) this.dustPositions[idx] = 38;
        if (this.dustPositions[idx + 1] < 0.3) this.dustPositions[idx + 1] = 14.5;
      } else {
        this.dustPositions[idx] += Math.sin(elapsed * 0.6 + i) * 0.45 * dt;
        this.dustPositions[idx + 1] += Math.cos(elapsed * 0.45 + i * 0.7) * 0.32 * dt;
        if (this.dustPositions[idx + 1] > 14) this.dustPositions[idx + 1] = 1;
        if (this.dustPositions[idx + 1] < 0.5) this.dustPositions[idx + 1] = 12;
      }
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;

    return rainTarget;
  }
}
