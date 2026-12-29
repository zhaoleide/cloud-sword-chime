import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { InkPostShader } from "./shaders/postShaders";

class DrawCallProbePass extends Pass {
  lastCalls = 0;
  private readonly info: THREE.WebGLInfo;
  constructor(info: THREE.WebGLInfo) {
    super();
    this.needsSwap = false;
    this.info = info;
  }
  render(): void {
    this.lastCalls = this.info.render.calls;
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

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    const width = Math.max(320, window.innerWidth);
    const height = Math.max(240, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#DED7C6");
    this.scene.fog = new THREE.FogExp2("#DED7C6", 0.011);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 620);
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
      new THREE.Vector2(width, height),
      0.27,
      0.44,
      1.00
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.postPass = new ShaderPass(InkPostShader);
    this.postPass.uniforms.uShockCenter.value = new THREE.Vector2(0.5, 0.5);
    this.composer.addPass(this.postPass);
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

  resize(width: number, height: number): void {
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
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
    bossActive = false
  ): void {
    if (menuOrbit) {
      // Sweeping low-horizon Song-Yuan scroll vista revealing floating terrace, cliff pines, cloud sea & misty peaks
      const a = elapsed * 0.048;
      this.desiredCamPos.set(Math.sin(a) * 24, 14.5, 52 + Math.cos(a) * 4.5);
      this.desiredTarget.set(0, 4.2, -32);
    } else if (bossActive) {
      // Frame the towering boss centered on player without drifting off-screen across the grand realm
      this.desiredCamPos.set(playerX, 25.0, playerZ + 35.5);
      this.desiredTarget.set(playerX, 3.0, playerZ - 7.0);
    } else {
      // Closer commercial 2.5D action camera (~1.42x larger silhouettes) while retaining full combat radius readability
      const sink = meditating ? 0.35 + swordIntent * 0.65 : 0;
      const offsetY = 15.8 - sink * 1.8;
      const offsetZ = 23.2 - sink * 1.6;
      this.desiredCamPos.set(playerX, offsetY, playerZ + offsetZ);
      this.desiredTarget.set(playerX, 1.30, playerZ - 5.2);
    }

    const follow = Math.min(1, dt * (meditating ? 3.2 : 5.2));
    this.camera.position.lerp(this.desiredCamPos, follow);
    this.camTarget.lerp(this.desiredTarget, follow);

    // Damped directional recoil kick & subtle FOV punch on impactful cleaves
    const kickDecay = Math.pow(0.0025, dt);
    this.kickX *= kickDecay;
    this.kickZ *= kickDecay;
    this.fovPunch *= Math.pow(0.002, dt);
    const desiredFov = 46 - this.fovPunch;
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

  dispose(): void {
    this.composer.dispose();
    this.renderer.dispose();
  }

  screenToGround(ndcX: number, ndcY: number): { x: number; z: number } | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(groundPlane, hit)) {
      return { x: hit.x, z: hit.z };
    }
    return null;
  }
}
