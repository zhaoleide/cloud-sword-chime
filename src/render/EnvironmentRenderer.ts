import * as THREE from "three";
import { ARENA_RADIUS } from "../data/realmsData";
import { getStageDef } from "../data/stagesData";
import type { RealmDefinition, StageDefinition } from "../types";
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
  private readonly sceneryTextures: Record<"pine" | "bamboo" | "swords" | "frost", THREE.Texture>;
  private stageDef: StageDefinition = getStageDef("terrace");
  private readonly cPine = new THREE.Color("#FFFFFF");
  private readonly cPineFar = new THREE.Color("#CFC8B8");

  private readonly rainMat: THREE.LineBasicMaterial;
  private readonly dustPoints: THREE.Points;
  private readonly dustPositions: Float32Array;
  private readonly dustCount = 180;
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
    sceneryTextures: { pine: THREE.Texture; bamboo: THREE.Texture; swords: THREE.Texture; frost: THREE.Texture }
  ) {
    this.sceneryTextures = sceneryTextures;
    const pineTexture = sceneryTextures.pine;
    // 1. Dynamic fading ink splatter canvas over the Xuan paper terrace (2048px for expansive 280u realm)
    this.inkCanvas = document.createElement("canvas");
    this.inkCanvas.width = this.inkSize;
    this.inkCanvas.height = this.inkSize;
    this.inkCtx = this.inkCanvas.getContext("2d")!;
    this.inkCtx.clearRect(0, 0, this.inkSize, this.inkSize);
    this.inkTex = new THREE.CanvasTexture(this.inkCanvas);
    this.inkTex.minFilter = THREE.LinearFilter;
    this.inkTex.magFilter = THREE.LinearFilter;

    // 2. Floating Daoist terrace (问道仙台)
    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uArenaRadius: { value: ARENA_RADIUS },
        uBaseColor: { value: new THREE.Color("#E5DEC9") },
        uAccentColor: { value: new THREE.Color("#A6A092") },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uInkMap: { value: this.inkTex },
      },
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      transparent: true,
      depthWrite: true,
    });
    const groundGeo = new THREE.PlaneGeometry(ARENA_RADIUS * 2.35, ARENA_RADIUS * 2.35, 1, 1);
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
    const dummy = new THREE.Object3D();

    // 14 off-road landmark clusters (44 instances total) across 36u / 68u / 104u rings
    const clusters: Array<{ sector: number; dist: number; count: number }> = [
      // Inner 36u ring (12 instances) — keeps 0-26u Taiji altar wide open & frames spawn horizon NNW/NNE
      { sector: 5.5, dist: 36, count: 3 },
      { sector: 6.5, dist: 36, count: 3 },
      { sector: 1.5, dist: 36, count: 3 },
      { sector: 3.5, dist: 36, count: 3 },
      // Mid 68u ring (16 instances)
      { sector: 0.5, dist: 68, count: 3 },
      { sector: 2.5, dist: 68, count: 3 },
      { sector: 4.5, dist: 68, count: 3 },
      { sector: 7.5, dist: 68, count: 3 },
      { sector: 3.45, dist: 70, count: 4 },
      // Outer 104u ring (16 instances)
      { sector: 1.45, dist: 104, count: 3 },
      { sector: 3.55, dist: 104, count: 3 },
      { sector: 5.45, dist: 104, count: 3 },
      { sector: 6.55, dist: 104, count: 3 },
      { sector: 7.45, dist: 102, count: 4 },
    ];
    const innerCount = 44;
    const innerInst = new THREE.InstancedMesh(baseSceneryGeo, this.pineMatNear, innerCount);
    innerInst.renderOrder = 13;
    innerInst.frustumCulled = false;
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
        dummy.position.set(
          cx + Math.cos(subAng) * spread,
          -0.35 + ((idx % 3) * 0.14),
          cz + Math.sin(subAng) * spread
        );
        dummy.rotation.set(0, Math.sin(idx * 1.7) * 0.16, 0);
        dummy.scale.set(idx % 2 === 0 ? size : -size, size, 1);
        dummy.updateMatrix();
        innerInst.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    innerInst.instanceMatrix.needsUpdate = true;
    scene.add(innerInst);

    const outerCount = 28;
    const outerInst = new THREE.InstancedMesh(baseSceneryGeo, this.pineMatFar, outerCount);
    outerInst.frustumCulled = false;
    for (let i = 0; i < outerCount; i++) {
      const jitter = Math.cos(i * 2.7) * 0.045;
      const ang = -Math.PI * 1.12 + (i / (outerCount - 1)) * Math.PI * 1.24 + jitter;
      const dist = 133 + (i % 3) * 5.8;
      const size = 13.5 + ((i * 3) % 4) * 1.65;
      dummy.position.set(Math.cos(ang) * dist, -0.75 + ((i * 2) % 3) * 0.45, Math.sin(ang) * dist);
      dummy.rotation.set(0, Math.cos(i * 2.1) * 0.16, 0);
      dummy.scale.set(i % 2 === 1 ? size : -size, size, 1);
      dummy.updateMatrix();
      outerInst.setMatrixAt(i, dummy.matrix);
    }
    outerInst.instanceMatrix.needsUpdate = true;
    scene.add(outerInst);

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

  paintSplatter(worldX: number, worldZ: number, radius: number, color: string): void {
    const u = worldX / (ARENA_RADIUS * 2.15) + 0.5;
    const v = worldZ / (ARENA_RADIUS * 2.15) + 0.5;
    const cx = u * this.inkSize;
    const cy = v * this.inkSize;
    const r = (radius / (ARENA_RADIUS * 2.15)) * this.inkSize;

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

  setStage(stage: StageDefinition): void {
    this.stageDef = stage;
    const texKey = stage.sceneryKey === "pine_frost" ? "frost" : stage.sceneryKey;
    this.pineMatNear.map = this.sceneryTextures[texKey];
    this.pineMatNear.needsUpdate = true;
    this.pineMatFar.map = this.sceneryTextures[texKey];
    this.pineMatFar.needsUpdate = true;
    // Reset lingering rain opacity immediately so dry stages never inherit bamboo rain streaks
    if (stage.extraRainBias === 0) {
      this.rainMat.opacity = 0;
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

    // Smooth atmospheric interpolation across the 4 cultivation realms
    const lerpCol = (out: THREE.Color, a: string, b: string) => {
      this.tmpA.set(a);
      this.tmpB.set(b);
      out.copy(this.tmpA).lerp(this.tmpB, blend);
      return out;
    };

    const gBase = lerpCol(this.cBase, realm.groundTint, nextRealm.groundTint);
    const gAcc = lerpCol(this.cAccent, realm.groundAccent, nextRealm.groundAccent);
    const clA = lerpCol(this.cCloudA, realm.cloudColorA, nextRealm.cloudColorA);
    const clB = lerpCol(this.cCloudB, realm.cloudColorB, nextRealm.cloudColorB);
    const fog = lerpCol(this.cFog, realm.fogColor, nextRealm.fogColor);
    const skyT = lerpCol(this.cSkyTop, realm.skyTop, nextRealm.skyTop);
    const skyH = lerpCol(this.cSkyHor, realm.skyHorizon, nextRealm.skyHorizon);

    // Clearly infuse the selected stage's regional palette (bamboo celadon / sword sunset ochre / frost ice-blue)
    const stageMix = this.stageDef.id === "terrace" || realm.id === "ascension" ? 0 : 0.68;
    if (stageMix > 0) {
      gBase.lerp(this.tmpA.set(this.stageDef.tintGround), stageMix);
      gAcc.lerp(this.tmpA.set(this.stageDef.accentColor), stageMix * 0.48);
      fog.lerp(this.tmpA.set(this.stageDef.tintFog), stageMix * 0.92);
      skyT.lerp(this.tmpA.set(this.stageDef.tintSky), stageMix * 0.88);
      skyH.lerp(this.tmpA.set(this.stageDef.tintFog), stageMix * 0.78);
      clA.lerp(this.tmpA.set(this.stageDef.tintGround), stageMix * 0.7);
    }

    const smooth = Math.min(1, dt * 1.4);
    this.groundMat.uniforms.uBaseColor.value.lerp(gBase, smooth);
    this.groundMat.uniforms.uAccentColor.value.lerp(gAcc, smooth);
    this.groundMat.uniforms.uFogColor.value.lerp(fog, smooth);

    this.cloudMatA.uniforms.uColorA.value.lerp(clA, smooth);
    this.cloudMatA.uniforms.uColorB.value.lerp(clB, smooth);
    this.cloudMatB.uniforms.uColorA.value.lerp(clA, smooth);
    this.cloudMatB.uniforms.uColorB.value.lerp(clB, smooth);

    this.skyMat.uniforms.uTop.value.lerp(skyT, smooth);
    this.skyMat.uniforms.uBottom.value.lerp(skyH, smooth);

    if (scene.background instanceof THREE.Color) scene.background.lerp(fog, smooth);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerp(fog, smooth);
      scene.fog.density += (THREE.MathUtils.lerp(realm.fogDensity, nextRealm.fogDensity, blend) - scene.fog.density) * smooth;
    }

    ambientLight.intensity += (THREE.MathUtils.lerp(realm.ambientIntensity, nextRealm.ambientIntensity, blend) - ambientLight.intensity) * smooth;
    dirLight.intensity += (THREE.MathUtils.lerp(realm.dirIntensity, nextRealm.dirIntensity, blend) - dirLight.intensity) * smooth;

    for (let i = 0; i < this.mountainMats.length; i++) {
      this.mountainMats[i].uniforms.uMistColor.value.lerp(fog, smooth);
      const darkTone = i === 0 ? 0.56 : i === 1 ? 0.68 : 0.8;
      this.tmpA.copy(gAcc).multiplyScalar(darkTone);
      this.mountainMats[i].uniforms.uInkColor.value.lerp(this.tmpA, smooth);
    }

    // Smoothly darken cliff pines/bamboo/steles into deep slate-ink silhouettes on dark storm realms
    const pineTarget =
      realm.id === "core" || realm.id === "nascent"
        ? "#2A343E"
        : realm.id === "foundation"
          ? "#A8B4B8"
          : realm.id === "ascension"
            ? "#D8C69F"
            : this.stageDef.tintPine;
    this.pineMatNear.color.lerp(this.cPine.set(pineTarget), smooth);
    this.cPineFar.set(pineTarget).lerp(fog, 0.42);
    this.pineMatFar.color.lerp(this.cPineFar, smooth);

    // Weather particles: breeze -> rain -> night_rain -> astral -> golden
    const rainTarget = Math.min(
      0.20,
      (realm.weather === "night_rain"
        ? 0.11
        : realm.weather === "rain"
          ? 0.09
          : realm.weather === "astral"
            ? 0.03
            : 0.0) + this.stageDef.extraRainBias * 0.8
    );
    this.rainMat.opacity += (rainTarget - this.rainMat.opacity) * smooth;
    this.rainLines.visible = this.rainMat.opacity > 0.01;
    if (this.rainLines.visible) {
      this.rainLines.position.set(playerX, 0, playerZ);
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        this.rainPositions[idx] -= 6.0 * dt;
        this.rainPositions[idx + 1] -= 26.0 * dt;
        this.rainPositions[idx + 2] += 2.2 * dt;
        if (this.rainPositions[idx + 1] < 0) {
          this.rainPositions[idx] = (Math.random() - 0.5) * 74;
          this.rainPositions[idx + 1] = 20 + Math.random() * 8;
          this.rainPositions[idx + 2] = (Math.random() - 0.5) * 74;
        }
        this.rainPositions[idx + 3] = this.rainPositions[idx] - 0.36;
        this.rainPositions[idx + 4] = this.rainPositions[idx + 1] - 1.5;
        this.rainPositions[idx + 5] = this.rainPositions[idx + 2] + 0.14;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // Floating serene motes
    this.dustPoints.position.set(playerX, 0, playerZ);
    const dustColor =
      realm.weather === "golden"
        ? "#F2CF78"
        : realm.weather === "astral"
          ? "#B8A6FF"
          : this.stageDef.dustColor;
    this.dustMat.color.lerp(this.tmpA.set(dustColor), smooth);
    for (let i = 0; i < this.dustCount; i++) {
      const idx = i * 3;
      this.dustPositions[idx] += Math.sin(elapsed * 0.6 + i) * 0.4 * dt;
      this.dustPositions[idx + 1] += Math.cos(elapsed * 0.45 + i * 0.7) * 0.28 * dt;
      if (this.dustPositions[idx + 1] > 14) this.dustPositions[idx + 1] = 1;
      if (this.dustPositions[idx + 1] < 0.5) this.dustPositions[idx + 1] = 12;
    }
    this.dustPoints.geometry.attributes.position.needsUpdate = true;

    return rainTarget;
  }
}
