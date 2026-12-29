import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { CAMERA_PITCH_ORDER, CAMERA_PITCH_PRESETS } from "../data/worldContentData";
import type { CameraPitchMode, QualityPreset } from "../types";
import { InkPostShader } from "./shaders/postShaders";

export const QUALITY_PRESET_ORDER: QualityPreset[] = ["performance", "balanced", "ultra"];

export const QUALITY_PRESET_META: Record<
  QualityPreset,
  { label: string; maxDpr: number; bloom: boolean; bloomScale: number; msaa: number }
> = {
  performance: { label: "流畅", maxDpr: 1.0, bloom: false, bloomScale: 0.5, msaa: 0 },
  balanced: { label: "均衡", maxDpr: 1.25, bloom: true, bloomScale: 0.5, msaa: 4 },
  ultra: { label: "极致", maxDpr: 1.75, bloom: true, bloomScale: 0.75, msaa: 4 },
};

/** Dynamic-resolution bounds: scale multiplies the preset DPR when the GPU can't hold frame rate. */
const MIN_RENDER_SCALE = 0.6;
const RENDER_SCALE_STEP = 0.1;

class DrawCallProbePass extends Pass {
  lastCalls = 0;
  lastTriangles = 0;
  private readonly info: THREE.WebGLInfo;
  constructor(info: THREE.WebGLInfo) {
    super();
    this.needsSwap = false;
    this.info = info;
  }
  render(): void {
    this.lastCalls = this.info.render.calls;
    this.lastTriangles = this.info.render.triangles;
  }
}

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;
  readonly postPass: ShaderPass;
  private readonly probePass: DrawCallProbePass;
  readonly ambientLight: THREE.AmbientLight;
  readonly dirLight: THREE.DirectionalLight;

  pitchMode: CameraPitchMode = "scroll";
  zoom = 1.0;
  private qualityPreset: QualityPreset = "balanced";
  private viewW = 1280;
  private viewH = 720;
  private smoothPlayerY = 0;

  private readonly camTarget = new THREE.Vector3(0, 0.8, -1.2);
  private readonly desiredCamPos = new THREE.Vector3(0, 26, 22);
  private readonly desiredTarget = new THREE.Vector3(0, 0.8, -1.2);
  private readonly screenVec = new THREE.Vector3();

  private shakeTimer = 0;
  private shakeAmp = 0;
  private kickX = 0;
  private kickZ = 0;
  private fovPunch = 0;
  private shockTime = -1;
  private shockAmp = 0;
  private shockCenterX = 0.5;
  private shockCenterY = 0.5;
  private thunderFlash = 0;
  private cinemaDim = 0;
  private cinemaTarget = 0;
  private cinemaTimer = 0;
  private monoMix = 0;
  private monoTarget = 0;
  private camRight = new THREE.Vector3(1, 0, 0);
  private camUp = new THREE.Vector3(0, 1, 0);

  // Allocation-free mouse → ground picking (was 4 allocations per frame)
  private readonly pickRaycaster = new THREE.Raycaster();
  private readonly pickNdc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly pickHit = new THREE.Vector3();
  private readonly pickResult = { x: 0, z: 0 };

  // Dynamic resolution: keeps frame pacing smooth on Retina / weaker GPUs.
  // Disabled under automation so verification screenshots stay deterministic.
  private renderScale = 1;
  private frameMsAvg = 16.7;
  private scaleCooldown = 2.5;
  private sinceUpscale = 999;
  private appliedMsaa = -1;
  readonly adaptiveEnabled: boolean =
    typeof navigator === "undefined" || !(navigator as Navigator & { webdriver?: boolean }).webdriver;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    const width = Math.max(320, window.innerWidth);
    const height = Math.max(240, window.innerHeight);
    this.viewW = width;
    this.viewH = height;
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#DED7C6");
    this.scene.fog = new THREE.FogExp2("#DED7C6", 0.011);

    // Tighter near/far ratio yields ~5x better Z-buffer precision across the world
    this.camera = new THREE.PerspectiveCamera(46, width / height, 2.5, 1650);
    this.camera.position.set(0, 15.8, 23.2);
    this.camera.lookAt(this.camTarget);

    this.ambientLight = new THREE.AmbientLight("#EFEADF", 1.05);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight("#FFF8E8", 1.15);
    this.dirLight.position.set(16, 36, 18);
    this.scene.add(this.dirLight);

    // Fixed post-processing order: RenderPass -> restrained UnrealBloomPass -> OutputPass -> InkPostShader
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.probePass = new DrawCallProbePass(this.renderer.info);
    this.composer.addPass(this.probePass);

    // Selective silk bloom: threshold stays above Xuan paper ground so ONLY luminous sword/thunder/lotus cores glow
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(160, Math.round(width * 0.5)), Math.max(90, Math.round(height * 0.5))),
      0.27,
      0.44,
      1.00
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.postPass = new ShaderPass(InkPostShader);
    this.postPass.uniforms.uShockCenter.value = new THREE.Vector2(0.5, 0.5);
    this.composer.addPass(this.postPass);
    this.applyQuality();
  }

  get cameraRight(): THREE.Vector3 {
    return this.camRight;
  }

  get cameraUp(): THREE.Vector3 {
    return this.camUp;
  }

  get drawCalls(): number {
    return this.probePass.lastCalls;
  }

  get cinemaDimValue(): number {
    return this.cinemaDim;
  }

  setPitchMode(mode: CameraPitchMode): void {
    this.pitchMode = mode;
  }

  cyclePitchMode(): CameraPitchMode {
    const idx = CAMERA_PITCH_ORDER.indexOf(this.pitchMode);
    this.pitchMode = CAMERA_PITCH_ORDER[(idx + 1) % CAMERA_PITCH_ORDER.length];
    return this.pitchMode;
  }

  setZoom(z: number): number {
    this.zoom = Math.max(0.72, Math.min(1.48, z));
    return this.zoom;
  }

  adjustZoom(delta: number): number {
    return this.setZoom(this.zoom + delta);
  }

  getQualityPreset(): QualityPreset {
    return this.qualityPreset;
  }

  setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    this.resetAdaptiveScale();
    this.applyQuality();
  }

  cycleQualityPreset(): QualityPreset {
    const idx = QUALITY_PRESET_ORDER.indexOf(this.qualityPreset);
    this.qualityPreset = QUALITY_PRESET_ORDER[(idx + 1) % QUALITY_PRESET_ORDER.length];
    this.resetAdaptiveScale();
    this.applyQuality();
    return this.qualityPreset;
  }

  private resetAdaptiveScale(): void {
    this.renderScale = 1;
    this.frameMsAvg = 16.7;
    this.scaleCooldown = 3;
    this.sinceUpscale = 999;
  }

  private applyQuality(): void {
    const cfg = QUALITY_PRESET_META[this.qualityPreset];
    const effDpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, cfg.maxDpr) * this.renderScale);
    // Real scene MSAA (composer targets); clamp to GPU limit, 0 on the performance preset
    const samples = Math.min(cfg.msaa, this.renderer.capabilities.maxSamples || 0);
    if (samples !== this.appliedMsaa) {
      this.appliedMsaa = samples;
      for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
        rt.samples = samples;
        rt.dispose();
      }
    }
    this.renderer.setPixelRatio(effDpr);
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.composer.setPixelRatio(effDpr);
    this.composer.setSize(this.viewW, this.viewH);
    this.bloomPass.enabled = cfg.bloom;
    this.bloomPass.setSize(
      Math.max(160, Math.round(this.viewW * cfg.bloomScale * this.renderScale)),
      Math.max(90, Math.round(this.viewH * cfg.bloomScale * this.renderScale))
    );
  }

  get currentRenderScale(): number {
    return this.renderScale;
  }

  /**
   * Feed the real (unclamped) frame delta. Drops resolution in 10% steps when the
   * average frame time stays above ~24ms (< ~42 FPS) and restores it once frames
   * are back at vsync. Hysteresis + cooldowns avoid visible resolution pumping.
   */
  noteFrameTime(rawDtSec: number): void {
    if (!this.adaptiveEnabled) return;
    if (!(rawDtSec > 0)) return;
    const ms = Math.min(50, rawDtSec * 1000);
    this.frameMsAvg += (ms - this.frameMsAvg) * 0.06;
    this.scaleCooldown -= rawDtSec;
    this.sinceUpscale += rawDtSec;
    if (this.scaleCooldown > 0) return;
    if (this.frameMsAvg > 24 && this.renderScale > MIN_RENDER_SCALE + 0.001) {
      this.renderScale = Math.max(MIN_RENDER_SCALE, this.renderScale - RENDER_SCALE_STEP);
      // Bounced right after an upscale → hold this level much longer before retrying
      this.scaleCooldown = this.sinceUpscale < 8 ? 20 : 2.5;
      this.applyQuality();
    } else if (this.frameMsAvg < 18.2 && this.renderScale < 0.999) {
      this.renderScale = Math.min(1, this.renderScale + RENDER_SCALE_STEP);
      this.scaleCooldown = 6;
      this.sinceUpscale = 0;
      this.applyQuality();
    }
  }

  snapCamera(playerX: number, playerY: number, playerZ: number): void {
    this.smoothPlayerY = playerY;
    const preset = CAMERA_PITCH_PRESETS[this.pitchMode];
    const zScale = this.zoom;
    this.camera.position.set(playerX, playerY + preset.offsetY * zScale, playerZ + preset.offsetZ * zScale);
    this.camTarget.set(playerX, playerY + preset.lookY, playerZ + preset.lookZ);
    this.desiredCamPos.copy(this.camera.position);
    this.desiredTarget.copy(this.camTarget);
    this.camera.lookAt(this.camTarget);
    this.camera.updateMatrixWorld();
  }

  resize(width: number, height: number): void {
    this.viewW = Math.max(320, width);
    this.viewH = Math.max(240, height);
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    this.applyQuality();
  }

  triggerShockwave(worldX: number, worldZ: number, amp = 0.03): void {
    this.screenVec.set(worldX, 0.5, worldZ).project(this.camera);
    this.shockCenterX = (this.screenVec.x + 1) * 0.5;
    this.shockCenterY = (this.screenVec.y + 1) * 0.5;
    this.shockTime = 0;
    this.shockAmp = Math.max(this.shockAmp, amp);
    this.shakeTimer = Math.max(this.shakeTimer, amp > 0.025 ? 0.32 : 0.16);
    this.shakeAmp = Math.max(this.shakeAmp, amp > 0.025 ? 0.42 : 0.18);
  }

  triggerThunderFlash(strength = 0.28): void {
    this.thunderFlash = Math.max(this.thunderFlash, Math.min(0.32, strength));
    this.shakeTimer = Math.max(this.shakeTimer, 0.22);
    this.shakeAmp = Math.max(this.shakeAmp, 0.24);
  }

  triggerCinemaClimax(strength = 0.35, duration = 0.52): void {
    const s = Math.max(0.1, Math.min(1, strength));
    this.cinemaTarget = Math.max(this.cinemaTarget, Math.min(0.92, s * 2.15));
    this.cinemaDim = Math.max(this.cinemaDim, Math.min(0.86, s * 1.65));
    this.cinemaTimer = Math.max(this.cinemaTimer, duration);
  }

  triggerCameraKick(dirX: number, dirZ: number, strength = 0.55): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.kickX += (dirX / len) * strength * 1.15;
    this.kickZ += (dirZ / len) * strength * 0.85;
    this.fovPunch = Math.min(1.8, this.fovPunch + strength * 1.45);
    this.shakeTimer = Math.max(this.shakeTimer, 0.14);
    this.shakeAmp = Math.max(this.shakeAmp, 0.18 + strength * 0.28);
  }

  setMonoInvert(target: number): void {
    this.monoTarget = Math.max(0, Math.min(1, target));
  }

  updateCamera(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    meditating: boolean,
    swordIntent: number,
    menuOrbit: boolean,
    bossActive = false,
    playerY = 0,
    isTown = false,
    swordFlight = false
  ): void {
    const preset = CAMERA_PITCH_PRESETS[this.pitchMode];
    const zScale = this.zoom * (swordFlight ? 1.10 : 1.0);
    let baseFov = preset.fov + (swordFlight ? 2.5 : 0);

    // Smooth vertical player height so grazing stairs or platform rims never jolts the camera
    this.smoothPlayerY += (playerY - this.smoothPlayerY) * (1 - Math.exp(-5.0 * dt));
    const camY = this.smoothPlayerY;

    if (menuOrbit) {
      // Sweeping low-horizon Song-Yuan scroll vista revealing floating terrace, cliff pines, cloud sea & misty peaks
      const a = elapsed * 0.048;
      this.desiredCamPos.set(Math.sin(a) * 24, 14.5, 52 + Math.cos(a) * 4.5);
      this.desiredTarget.set(0, 4.2, -32);
      baseFov = 46;
    } else if (isTown) {
      // Welcoming town perspective framing Paifang, NPCs & North Portal Dais clearly
      this.desiredCamPos.set(playerX, camY + preset.offsetY * 0.96 * zScale, playerZ + preset.offsetZ * 1.04 * zScale);
      this.desiredTarget.set(playerX, camY + 1.5, playerZ - 6.2);
    } else if (bossActive) {
      // Frame the towering boss centered on player without drifting off-screen across the grand realm
      this.desiredCamPos.set(playerX, camY + preset.bossY * zScale, playerZ + preset.bossZ * zScale);
      this.desiredTarget.set(playerX, camY + 2.8, playerZ - 6.6);
    } else {
      // Adjustable 3-tier pitch + smooth mouse wheel zoom
      const sink = meditating ? 0.35 + swordIntent * 0.65 : 0;
      const offsetY = (preset.offsetY - sink * 1.6) * zScale;
      const offsetZ = (preset.offsetZ - sink * 1.4) * zScale;
      this.desiredCamPos.set(playerX, camY + offsetY, playerZ + offsetZ);
      this.desiredTarget.set(playerX, camY + preset.lookY, playerZ + preset.lookZ);
    }

    // Frame-rate-independent exponential damping eliminates choppy camera pursuit under variable FPS
    const follow = 1 - Math.exp(-(meditating ? 4.2 : 8.5) * dt);
    this.camera.position.lerp(this.desiredCamPos, follow);
    this.camTarget.lerp(this.desiredTarget, follow);

    // Damped directional recoil kick & subtle FOV punch on impactful cleaves
    const kickDecay = Math.pow(0.0025, dt);
    this.kickX *= kickDecay;
    this.kickZ *= kickDecay;
    this.fovPunch *= Math.pow(0.002, dt);
    const desiredFov = baseFov - this.fovPunch;
    if (Math.abs(this.camera.fov - desiredFov) > 0.02) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.x += this.kickX;
    this.camera.position.z += this.kickZ;
    this.camTarget.x += this.kickX * 0.45;
    this.camTarget.z += this.kickZ * 0.45;

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const decay = Math.max(0, this.shakeTimer / 0.32);
      const sx = (Math.random() - 0.5) * this.shakeAmp * decay;
      const sy = (Math.random() - 0.5) * this.shakeAmp * decay * 0.7;
      this.camera.position.x += sx;
      this.camera.position.y += sy;
    }

    this.camera.lookAt(this.camTarget);
    this.camera.updateMatrixWorld();

    // Extract camera basis vectors for camera-aligned billboards
    const e = this.camera.matrixWorld.elements;
    this.camRight.set(e[0], e[1], e[2]).normalize();
    this.camUp.set(e[4], e[5], e[6]).normalize();

    // Update post uniforms
    this.postPass.uniforms.uTime.value = elapsed;
    if (this.shockTime >= 0) {
      this.shockTime += dt;
      const p = this.shockTime / 0.58;
      if (p >= 1) {
        this.shockTime = -1;
        this.shockAmp = 0;
        this.postPass.uniforms.uShockAmp.value = 0;
      } else {
        this.postPass.uniforms.uShockCenter.value.set(this.shockCenterX, this.shockCenterY);
        this.postPass.uniforms.uShockRadius.value = p * 0.85;
        this.postPass.uniforms.uShockAmp.value = this.shockAmp * (1 - p) * (1 - p);
      }
    }

    this.thunderFlash = Math.max(0, this.thunderFlash - dt * 3.5);
    if (this.cinemaTimer > 0) {
      this.cinemaTimer -= dt;
      this.cinemaDim += (this.cinemaTarget - this.cinemaDim) * Math.min(1, dt * 10.0);
    } else {
      this.cinemaTarget = 0;
      this.cinemaDim += (0 - this.cinemaDim) * Math.min(1, dt * 2.8);
      if (this.cinemaDim < 0.002) this.cinemaDim = 0;
    }
    this.monoMix += (this.monoTarget - this.monoMix) * Math.min(1, dt * 2.8);
    this.postPass.uniforms.uMonoMix.value = this.monoMix;
    this.postPass.uniforms.uFlashMix.value = this.thunderFlash;
    this.postPass.uniforms.uCinemaDim.value = this.cinemaDim;
  }

  render(): void {
    this.composer.render();
  }

  getRenderStats(): { triangles: number; programs: number; geometries: number; textures: number; renderScale: number; msaa: number } {
    const info = this.renderer.info;
    return {
      triangles: this.probePass.lastTriangles,
      programs: info.programs?.length ?? 0,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      renderScale: Number(this.renderScale.toFixed(2)),
      msaa: Math.max(0, this.appliedMsaa),
    };
  }

  /**
   * Warm every material in the scene graph (incl. hidden combat/VFX meshes) so shaders are
   * compiled up-front — in parallel where KHR_parallel_shader_compile exists — instead of
   * stalling the first frame a monster, skill or boss appears.
   */
  precompile(): void {
    // renderer.compile() only walks *visible* objects, but nearly every combat
    // pool (monster batches, VFX, bolts, boss) is hidden at boot. Reveal them
    // for the synchronous program-gathering pass, then restore. Lights are left
    // untouched so the light-count part of program keys matches real frames.
    const revealed: THREE.Object3D[] = [];
    this.scene.traverse((o) => {
      if (!o.visible && !(o as THREE.Light).isLight) {
        o.visible = true;
        revealed.push(o);
      }
    });
    // The scene is always drawn by RenderPass into the composer's render target,
    // where three keys programs with NoToneMapping + linear output. Compiling
    // against the canvas would build *different* (never used) variants.
    const prevTarget = this.renderer.getRenderTarget();
    try {
      this.renderer.setRenderTarget(this.composer.readBuffer);
      this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
    } catch {
      // Non-fatal: shaders will simply compile lazily on first use
    } finally {
      this.renderer.setRenderTarget(prevTarget);
      for (const o of revealed) o.visible = false;
    }
  }

  dispose(): void {
    this.composer.dispose();
    this.renderer.dispose();
  }

  screenToGround(ndcX: number, ndcY: number): { x: number; z: number } | null {
    this.pickNdc.set(ndcX, ndcY);
    this.pickRaycaster.setFromCamera(this.pickNdc, this.camera);
    if (this.pickRaycaster.ray.intersectPlane(this.groundPlane, this.pickHit)) {
      this.pickResult.x = this.pickHit.x;
      this.pickResult.z = this.pickHit.z;
      return this.pickResult;
    }
    return null;
  }
}
