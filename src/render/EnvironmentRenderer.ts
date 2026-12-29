import * as THREE from "three";
import { ARENA_RADIUS } from "../data/realmsData";
import { getArenaRadiusAtAngle, getStageDef } from "../data/stagesData";
import type { RealmDefinition, SceneryKey, SecretThemeOverride, StageDefinition } from "../types";
import {
  CLOUD_FRAG,
  CLOUD_VERT,
  GROUND_FRAG,
  GROUND_VERT,
  MOUNTAIN_FRAG,
  MOUNTAIN_VERT,
} from "./shaders/inkShaders";

export class EnvironmentRenderer {
  private readonly groundMat: THREE.ShaderMaterial;
  private readonly cloudMatA: THREE.ShaderMaterial;
  private readonly cloudMatB: THREE.ShaderMaterial;
  private readonly mountainMats: THREE.ShaderMaterial[] = [];
  private readonly mountainPlanes: Array<{ mesh: THREE.Mesh; px: number }> = [];
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyMesh: THREE.Mesh;
  private readonly inkSize = 2048;
  private readonly inkCanvas: HTMLCanvasElement;
  private readonly inkCtx: CanvasRenderingContext2D;
  private readonly inkTex: THREE.CanvasTexture;
  private fadeTimer = 0;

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
  private readonly cPine = new THREE.Color("#FFFFFF");
  private readonly cPineFar = new THREE.Color("#CFC8B8");
  private readonly cSecondary = new THREE.Color("#C8CEBE");
  private readonly cRain = new THREE.Color("#9AAAB0");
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

    // 2. Floating Daoist terrace (终南古观)
    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uArenaRadius: { value: ARENA_RADIUS },
        uGroundStyle: { value: 0 },
        uRimStyle: { value: 0 },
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
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 16), this.skyMat);
    scene.add(this.skyMesh);

    // 4. Two layered rolling 3D ink-cloud seas beneath the expanded terrace
    const cloudGeo = new THREE.PlaneGeometry(620, 620, 72, 72);
    cloudGeo.rotateX(-Math.PI / 2);
    this.cloudMatA = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDrift: { value: 1.0 },
        uOpacity: { value: 0.72 },
        uColorA: { value: new THREE.Color("#DFD8C8") },
        uColorB: { value: new THREE.Color("#BEB8AA") },
      },
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const cloudA = new THREE.Mesh(cloudGeo, this.cloudMatA);
    cloudA.position.y = -1.75;
    scene.add(cloudA);

    this.cloudMatB = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDrift: { value: -0.58 },
        uOpacity: { value: 0.9 },
        uColorA: { value: new THREE.Color("#CFC8B8") },
        uColorB: { value: new THREE.Color("#A8A294") },
      },
      vertexShader: CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const cloudB = new THREE.Mesh(cloudGeo.clone(), this.cloudMatB);
    cloudB.position.y = -4.6;
    scene.add(cloudB);

    // 5. Three distant Mi-Fu misty mountain silhouette layers positioned beyond the north cliff with horizontal parallax
    const layerSpecs = [
      { z: -162, y: 15.5, w: 380, h: 46, op: 0.72, seed: 1.7, px: 0.22 },
      { z: -196, y: 21.0, w: 470, h: 60, op: 0.56, seed: 4.3, px: 0.36 },
      { z: -236, y: 27.5, w: 560, h: 76, op: 0.38, seed: 7.9, px: 0.50 },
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
      this.mountainPlanes.push({ mesh: plane, px: s.px });
      scene.add(plane);
    }

    // 6. De-symmetrized staggered realm & horizon scenery batched into 2 InstancedMesh (only 2 drawCalls total!)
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

    this.innerInst = new THREE.InstancedMesh(baseSceneryGeo, this.pineMatNear, 44);
    this.innerInst.renderOrder = 13;
    this.innerInst.frustumCulled = false;
    scene.add(this.innerInst);

    this.outerInst = new THREE.InstancedMesh(baseSceneryGeo, this.pineMatFar, 28);
    this.outerInst.frustumCulled = false;
    scene.add(this.outerInst);
    this.rebuildSceneryLayout(this.stageDef);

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

  private rebuildSceneryLayout(stage: StageDefinition): void {
    const dummy = new THREE.Object3D();
    const innerCount = 44;
    const mode = stage.layoutMode;

    const place = (i: number, x: number, z: number, size: number, yOff = -0.35) => {
      dummy.position.set(x, yOff + ((i % 3) * 0.14), z);
      dummy.rotation.set(0, Math.sin(i * 1.7) * 0.16, 0);
      dummy.scale.set(i % 2 === 0 ? size : -size, size, 1);
      dummy.updateMatrix();
      this.innerInst.setMatrixAt(i, dummy.matrix);
    };

    if (mode === "winding_grove") {
      // Organic groves framing winding bamboo trails / shattered abyss islands
      for (let i = 0; i < innerCount; i++) {
        const t = (i / innerCount) * 2 - 1;
        const lane = i % 2 === 0 ? -1 : 1;
        const ring = 26 + ((i * 17) % 78);
        const a = t * Math.PI + lane * 0.25 + Math.sin(i * 2.9) * 0.18;
        const x = Math.cos(a) * ring;
        const z = Math.sin(a) * ring;
        const nudge = Math.abs(x) < 12 && Math.abs(z) < 22 ? 22 * lane : 0;
        place(i, x + nudge, z, 6.2 + ((i * 5) % 5) * 1.05);
      }
    } else if (mode === "rift_flanks") {
      // Flank the diagonal sword chasms / magma caldera ring dramatically
      for (let i = 0; i < innerCount; i++) {
        const band = i % 3;
        const side = i % 2 === 0 ? 1 : -1;
        if (band === 0) {
          const d = -96 + ((i / 3) / (innerCount / 3)) * 192;
          const ox = d * 0.57 + side * (16 + ((i * 7) % 18));
          const oz = -d * 0.82 + side * 8;
          place(i, ox, oz, 7.2 + (i % 4) * 1.25, -0.4);
        } else {
          const a = (i / innerCount) * Math.PI * 2 + 0.3;
          const r = 34 + (i % 4) * 19;
          place(i, Math.cos(a) * r, Math.sin(a) * r, 6.6 + (i % 3) * 1.6);
        }
      }
    } else if (mode === "bridge_corridor") {
      // Sentinels lining the 4 causeways over the Blood Sea
      for (let i = 0; i < innerCount; i++) {
        const arm = i % 4;
        const side = Math.floor(i / 4) % 2 === 0 ? 1 : -1;
        const step = 28 + Math.floor(i / 8) * 17;
        const lat = 10.5 * side;
        let x = 0;
        let z = 0;
        if (arm === 0) { x = lat; z = -step; }
        else if (arm === 1) { x = lat; z = step; }
        else if (arm === 2) { x = -step; z = lat; }
        else { x = step; z = lat; }
        place(i, x, z, 7.8 + (i % 3) * 1.4, -0.35);
      }
    } else if (mode === "nine_palace") {
      // Symmetrical palace colonnade framing octagonal jade courts (kept clear of center combat!)
      for (let i = 0; i < innerCount; i++) {
        if (i < 8) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          place(i, Math.cos(a) * 44, Math.sin(a) * 44, 7.6, -0.3);
        } else if (i < 24) {
          const a = ((i - 8) / 16) * Math.PI * 2;
          place(i, Math.cos(a) * 72, Math.sin(a) * 72, 8.6 + (i % 2) * 1.2, -0.35);
        } else {
          const a = ((i - 24) / 20) * Math.PI * 2 + 0.14;
          place(i, Math.cos(a) * 104, Math.sin(a) * 104, 9.4 + (i % 3) * 1.1, -0.4);
        }
      }
    } else if (mode === "cross_avenue") {
      // Towering astrolabe / chaos monoliths framing the 4-way celestial cross (well clear of player)
      for (let i = 0; i < innerCount; i++) {
        if (i < 16) {
          const arm = i % 4;
          const pair = Math.floor(i / 4) % 2 === 0 ? 1 : -1;
          const d = 44 + Math.floor(i / 8) * 34;
          const off = 14.5 * pair;
          const x = arm < 2 ? off : (arm === 2 ? -d : d);
          const z = arm < 2 ? (arm === 0 ? -d : d) : off;
          place(i, x, z, 7.4 + (i % 2) * 1.2, -0.35);
        } else {
          const q = (i - 16) % 4;
          const k = Math.floor((i - 16) / 4);
          const a = q * (Math.PI / 2) + 0.36 + (k * 0.14);
          const r = 62 + (k % 3) * 18;
          place(i, Math.cos(a) * r, Math.sin(a) * r, 7.0 + (k % 3) * 1.2, -0.35);
        }
      }
    } else {
      // ring_roads (default classic Song-Yuan clustered horizon)
      const clusters: Array<{ sector: number; dist: number; count: number }> = [
        { sector: 5.5, dist: 36, count: 3 },
        { sector: 6.5, dist: 36, count: 3 },
        { sector: 1.5, dist: 36, count: 3 },
        { sector: 3.5, dist: 36, count: 3 },
        { sector: 0.5, dist: 68, count: 3 },
        { sector: 2.5, dist: 68, count: 3 },
        { sector: 4.5, dist: 68, count: 3 },
        { sector: 7.5, dist: 68, count: 3 },
        { sector: 3.45, dist: 70, count: 4 },
        { sector: 1.45, dist: 104, count: 3 },
        { sector: 3.55, dist: 104, count: 3 },
        { sector: 5.45, dist: 104, count: 3 },
        { sector: 6.55, dist: 104, count: 3 },
        { sector: 7.45, dist: 102, count: 4 },
      ];
      let idx = 0;
      for (let c = 0; c < clusters.length; c++) {
        const cl = clusters[c];
        const baseAng = cl.sector * (Math.PI / 4) + Math.sin(c * 2.3) * 0.04;
        const cx = Math.cos(baseAng) * cl.dist;
        const cz = Math.sin(baseAng) * cl.dist;
        for (let j = 0; j < cl.count && idx < innerCount; j++) {
          const subAng = j * 2.15 + c * 1.3;
          const spread = j === 0 ? 0 : 2.3 + ((c + j) % 3) * 1.1;
          const size = 5.8 + (((c * 5 + j * 3) % 5) / 4) * 3.8;
          place(idx, cx + Math.cos(subAng) * spread, cz + Math.sin(subAng) * spread, size);
          idx++;
        }
      }
    }
    this.innerInst.instanceMatrix.needsUpdate = true;

    const outerCount = 28;
    for (let i = 0; i < outerCount; i++) {
      const jitter = Math.cos(i * 2.7) * 0.045;
      const ang = -Math.PI * 1.12 + (i / (outerCount - 1)) * Math.PI * 1.24 + jitter;
      const rimR = getArenaRadiusAtAngle(ang, stage.rimStyle, ARENA_RADIUS);
      const dist = rimR - 4.0 + (i % 3) * 4.5;
      const size = 13.5 + ((i * 3) % 4) * 1.65;
      dummy.position.set(Math.cos(ang) * dist, -0.75 + ((i * 2) % 3) * 0.45, Math.sin(ang) * dist);
      dummy.rotation.set(0, Math.cos(i * 2.1) * 0.16, 0);
      dummy.scale.set(i % 2 === 1 ? size : -size, size, 1);
      dummy.updateMatrix();
      this.outerInst.setMatrixAt(i, dummy.matrix);
    }
    this.outerInst.instanceMatrix.needsUpdate = true;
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
    this.inkTex.needsUpdate = true;
  }

  clearInkMap(): void {
    this.inkCtx.clearRect(0, 0, this.inkSize, this.inkSize);
    this.inkTex.needsUpdate = true;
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
      this.groundMat.uniforms.uGroundStyle.value = override.groundStyle ?? this.stageDef.groundStyle;
      this.groundMat.uniforms.uRimStyle.value = override.rimStyle ?? this.stageDef.rimStyle;
      this.groundMat.uniforms.uSecondaryColor.value.set(override.tintSecondary);
      this.rebuildSceneryLayout({
        ...this.stageDef,
        layoutMode: override.layoutMode ?? this.stageDef.layoutMode,
        rimStyle: override.rimStyle ?? this.stageDef.rimStyle,
      });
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
      this.groundMat.uniforms.uRimStyle.value = 0;
      this.groundMat.uniforms.uSecondaryColor.value.set("#CBD2BF");
      this.rebuildSceneryLayout(getStageDef("terrace"));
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
    this.groundMat.uniforms.uRimStyle.value = stage.rimStyle;
    this.groundMat.uniforms.uSecondaryColor.value.set(stage.tintSecondary);
    this.rebuildSceneryLayout(stage);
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
    this.cloudMatA.uniforms.uTime.value = elapsed;
    this.cloudMatB.uniforms.uTime.value = elapsed;
    this.skyMesh.position.set(playerX, 0, playerZ);
    for (const mp of this.mountainPlanes) {
      mp.mesh.position.x = playerX * mp.px;
    }

    // Gradually fade ink splatter on Xuan paper to preserve quiet negative space
    this.fadeTimer += dt;
    if (this.fadeTimer >= 0.45) {
      this.fadeTimer = 0;
      const ctx = this.inkCtx;
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.035)";
      ctx.fillRect(0, 0, this.inkSize, this.inkSize);
      ctx.restore();
      this.inkTex.needsUpdate = true;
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
        ? 0.0044
        : sr
          ? sr.baseDarkness > 0.4 ? 0.0072 : 0.0056
          : st.world === "divine"
            ? 0.0056
            : st.world === "demon"
              ? 0.0074
              : THREE.MathUtils.lerp(realm.fogDensity, nextRealm.fogDensity, blend);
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
