import * as THREE from "three";
import { STAGE_SECONDARY_SCENERY, TOWN_NPCS, TOWN_PORTAL_POS } from "../data/worldContentData";
import type { SceneryKey, SecretThemeOverride, StageDefinition } from "../types";
import type { WorldMapSystem } from "../world/WorldMapSystem";
import {
  ARCH_ACCENT_FRAG,
  ARCH_ACCENT_VERT,
  ARCH_STONE_FRAG,
  ARCH_STONE_VERT,
  TAIJI_VERT,
  TOWN_PORTAL_FRAG,
} from "./shaders/inkShaders";

const MAX_SECONDARY_SCENERY = 32;
const MAX_ARCH_STONE = 160;
const MAX_ARCH_ACCENT = 104;
const MAX_CHESTS = 8;
const MAX_BREAKABLES = 24;

export class WorldPropsRenderer {
  private readonly sceneryTextures: Record<SceneryKey, THREE.Texture>;
  private readonly secondaryMat: THREE.MeshBasicMaterial;
  private readonly secondaryInst: THREE.InstancedMesh;

  private readonly archStoneMat: THREE.ShaderMaterial;
  private readonly archStoneInst: THREE.InstancedMesh;
  private readonly archStoneColors: Float32Array;
  private readonly archStoneColorAttr: THREE.InstancedBufferAttribute;

  private readonly archAccentMat: THREE.ShaderMaterial;
  private readonly archAccentInst: THREE.InstancedMesh;
  private readonly archAccentColors: Float32Array;
  private readonly archAccentColorAttr: THREE.InstancedBufferAttribute;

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
    this.sceneryTextures = sceneryTextures;

    // 1. Secondary scenery billboard layer (adds multi-species flora/landmarks!)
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

    // 2. 3D Carved Stone Architecture (platforms, stairs, paifang pillars, beams, walls, crags)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.archStoneColors = new Float32Array(MAX_ARCH_STONE * 3);
    this.archStoneColorAttr = new THREE.InstancedBufferAttribute(this.archStoneColors, 3);
    boxGeo.setAttribute("aColorTint", this.archStoneColorAttr);
    this.archStoneMat = new THREE.ShaderMaterial({
      uniforms: {
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
        uFogColor: { value: new THREE.Color("#DED7C6") },
        uDarkMix: { value: 0 },
      },
      vertexShader: ARCH_STONE_VERT,
      fragmentShader: ARCH_STONE_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.archStoneInst = new THREE.InstancedMesh(boxGeo, this.archStoneMat, MAX_ARCH_STONE);
    this.archStoneInst.frustumCulled = false;
    this.archStoneInst.renderOrder = 6;
    scene.add(this.archStoneInst);

    // 3. 3D Gilt Accents (eaves, lantern cores, boss bell frame, forge fire core)
    const accentGeo = new THREE.BoxGeometry(1, 1, 1);
    this.archAccentColors = new Float32Array(MAX_ARCH_ACCENT * 3);
    this.archAccentColorAttr = new THREE.InstancedBufferAttribute(this.archAccentColors, 3);
    accentGeo.setAttribute("aColorTint", this.archAccentColorAttr);
    this.archAccentMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
      },
      vertexShader: ARCH_ACCENT_VERT,
      fragmentShader: ARCH_ACCENT_FRAG,
      transparent: true,
      depthWrite: true,
    });
    this.archAccentInst = new THREE.InstancedMesh(accentGeo, this.archAccentMat, MAX_ARCH_ACCENT);
    this.archAccentInst.frustumCulled = false;
    this.archAccentInst.renderOrder = 7;
    scene.add(this.archAccentInst);

    // 4. Interactive 3D Treasure Chests
    const chestGeo = new THREE.BoxGeometry(1.45, 0.95, 1.05);
    chestGeo.translate(0, 0.48, 0);
    this.chestMat = new THREE.MeshLambertMaterial({ color: "#FFFFFF" });
    this.chestInst = new THREE.InstancedMesh(chestGeo, this.chestMat, MAX_CHESTS);
    this.chestInst.frustumCulled = false;
    this.chestInst.renderOrder = 15;
    this.chestInst.visible = false;
    scene.add(this.chestInst);

    // 5. Interactive Breakable Props (alchemy urns / sword casks / crystals)
    const brkGeo = new THREE.CylinderGeometry(0.46, 0.62, 1.25, 8);
    brkGeo.translate(0, 0.62, 0);
    this.breakableMat = new THREE.MeshLambertMaterial({ color: "#FFFFFF" });
    this.breakableInst = new THREE.InstancedMesh(brkGeo, this.breakableMat, MAX_BREAKABLES);
    this.breakableInst.frustumCulled = false;
    this.breakableInst.renderOrder = 14;
    this.breakableInst.visible = false;
    scene.add(this.breakableInst);

    // 6. Town-only group: 5 Interactive Song-Yuan NPCs + Swirling Mountain Gate Portal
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

  private pushStone(idx: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY: number, colorHex: string): number {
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
    return idx + 1;
  }

  private pushAccent(idx: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY: number, colorHex: string): number {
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
    return idx + 1;
  }

  syncWorld(worldMap: WorldMapSystem, stage: StageDefinition, secretTheme: SecretThemeOverride | null): void {
    this.townGroup.visible = worldMap.isTown;
    const isDark = !worldMap.isTown && (secretTheme ? secretTheme.baseDarkness > 0.45 : stage.baseDarkness > 0.45);
    const fogHex = worldMap.isTown ? "#DED7C6" : secretTheme?.tintFog ?? stage.tintFog;
    this.archStoneMat.uniforms.uFogColor.value.set(fogHex);
    this.archStoneMat.uniforms.uDarkMix.value = isDark ? 1 : 0;

    // Palette tuned to each biome (warm Song-Yuan stone vs obsidian basalt vs white jade)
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
    const accentHex = worldMap.isTown
      ? "#D6AE45"
      : secretTheme?.archAccentColor ?? stage.accentColor;

    // Secondary scenery texture pairing
    const secKey: SceneryKey = worldMap.isTown
      ? "bamboo"
      : secretTheme?.secondaryScenery ?? STAGE_SECONDARY_SCENERY[stage.id] ?? "pine";
    this.secondaryMat.map = this.sceneryTextures[secKey] ?? this.sceneryTextures.pine;
    this.secondaryMat.color.set(worldMap.isTown ? "#DFEBDF" : secretTheme ? "#FFFFFF" : stage.tintPine);
    this.secondaryMat.needsUpdate = true;

    let secCount = 0;
    const secRing = worldMap.isTown ? 35 : 46;
    const secTotal = worldMap.isTown ? 16 : 24;
    for (let i = 0; i < secTotal && secCount < MAX_SECONDARY_SCENERY; i++) {
      const a = (i / secTotal) * Math.PI * 2 + 0.24;
      const r = secRing + (i % 3) * (worldMap.isTown ? 6.5 : 22);
      const sx = Math.cos(a) * r;
      const sz = Math.sin(a) * r;
      if (worldMap.isTown && Math.abs(sx) < 10 && sz > 12) continue;
      if (!worldMap.isTown && Math.hypot(sx, sz) < 24) continue;
      const size = (worldMap.isTown ? 8.2 : 9.4) + (i % 3) * 2.1;
      this.dummy.position.set(sx, -0.35, sz);
      this.dummy.rotation.set(0, Math.sin(i * 1.9) * 0.14, 0);
      this.dummy.scale.set(i % 2 === 0 ? size : -size, size, 1);
      this.dummy.updateMatrix();
      this.secondaryInst.setMatrixAt(secCount++, this.dummy.matrix);
    }
    this.secondaryInst.count = secCount;
    this.secondaryInst.instanceMatrix.needsUpdate = true;

    // 3D Platforms + Stepped Stairs + Obstacles + Paifang Arches + Bell Altar
    let sIdx = 0;
    let aIdx = 0;

    for (const p of worldMap.platforms) {
      // Main raised slab + inset trim lip
      sIdx = this.pushStone(sIdx, p.x, p.height * 0.5 - 0.08, p.z, p.rx * 2, p.height + 0.16, p.rz * 2, 0, stoneBase);
      aIdx = this.pushAccent(aIdx, p.x, p.height - 0.05, p.z + p.rz - 0.18, p.rx * 2.02, 0.14, 0.36, 0, p.accentColor ?? accentHex);
      aIdx = this.pushAccent(aIdx, p.x, p.height - 0.05, p.z - p.rz + 0.18, p.rx * 2.02, 0.14, 0.36, 0, p.accentColor ?? accentHex);
      // 4 crisp south stair treads
      const steps = 4;
      const stairW = Math.min(p.rx * 1.4, 11.4);
      for (let k = 0; k < steps; k++) {
        const frac = (k + 0.5) / steps;
        const sh = p.height * (1 - frac * 0.85);
        const sz = p.z + p.rz + frac * p.rampLen;
        sIdx = this.pushStone(sIdx, p.x, sh * 0.5 - 0.04, sz, stairW, sh + 0.08, p.rampLen / steps + 0.15, 0, stoneDark);
      }
    }

    for (const ob of worldMap.obstacles) {
      const baseH = worldMap.getTerrainHeight(ob.x, ob.z);
      const col = ob.color ?? accentHex;
      if (ob.kind === "wall" && ob.width && ob.depth) {
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.5, ob.z, ob.width, ob.height, ob.depth, 0, stoneDark);
        aIdx = this.pushAccent(aIdx, ob.x, baseH + ob.height + 0.25, ob.z, ob.width + 0.5, 0.45, ob.depth + 0.5, 0, col);
      } else if (ob.kind === "forge") {
        sIdx = this.pushStone(sIdx, ob.x, baseH + 1.3, ob.z, 3.8, 2.6, 3.4, 0, "#504642");
        aIdx = this.pushAccent(aIdx, ob.x + 1.4, baseH + 1.4, ob.z, 1.4, 1.2, 1.6, 0, "#FF6E26");
        aIdx = this.pushAccent(aIdx, ob.x, baseH + 2.8, ob.z, 4.4, 0.42, 4.0, 0, "#C86428");
      } else if (ob.kind === "crag") {
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.45, ob.z, ob.radius * 1.75, ob.height * 0.9, ob.radius * 1.6, 0.35, stoneDark);
        sIdx = this.pushStone(sIdx, ob.x + 0.6, baseH + ob.height * 0.68, ob.z - 0.3, ob.radius * 1.1, ob.height * 0.65, ob.radius * 1.0, -0.45, stoneBase);
      } else {
        // Pillar / Arch Post / Pavilion Post
        const w = ob.kind === "arch_post" ? 1.8 : 1.45;
        sIdx = this.pushStone(sIdx, ob.x, baseH + ob.height * 0.5, ob.z, w, ob.height, w, 0, stoneBase);
        sIdx = this.pushStone(sIdx, ob.x, baseH + 0.45, ob.z, w + 0.65, 0.9, w + 0.65, 0, stoneDark);
        if (ob.hasArch && ob.archSpan) {
          const rot = ob.archRotY ?? 0;
          const cx = ob.x + Math.cos(rot) * (ob.archSpan * 0.5);
          const cz = ob.z + Math.sin(rot) * (ob.archSpan * 0.5);
          sIdx = this.pushStone(sIdx, cx, baseH + ob.height - 0.5, cz, ob.archSpan + 3.2, 1.1, 1.9, rot, stoneDark);
          aIdx = this.pushAccent(aIdx, cx, baseH + ob.height + 0.45, cz, ob.archSpan + 4.8, 0.58, 2.5, rot, col);
          aIdx = this.pushAccent(aIdx, cx, baseH + ob.height + 1.05, cz, ob.archSpan * 0.56, 0.65, 1.9, rot, col);
        }
        if (ob.hasLantern) {
          aIdx = this.pushAccent(aIdx, ob.x, baseH + ob.height * 0.72, ob.z + 1.15, 0.72, 0.96, 0.72, 0, "#FFD464");
        }
      }
    }

    // North Boss Summon Bell Altar in campaigns
    if (worldMap.bossAltarPos) {
      const { x, z } = worldMap.bossAltarPos;
      const by = worldMap.getTerrainHeight(x, z);
      sIdx = this.pushStone(sIdx, x - 2.6, by + 2.8, z, 0.85, 5.6, 0.85, 0, stoneDark);
      sIdx = this.pushStone(sIdx, x + 2.6, by + 2.8, z, 0.85, 5.6, 0.85, 0, stoneDark);
      sIdx = this.pushStone(sIdx, x, by + 5.7, z, 6.8, 0.85, 1.1, 0, stoneDark);
      aIdx = this.pushAccent(aIdx, x, by + 3.2, z, 2.1, 2.6, 2.1, 0, "#E5B94C");
    }

    this.archStoneInst.count = sIdx;
    this.archStoneInst.instanceMatrix.needsUpdate = true;
    this.archStoneColorAttr.needsUpdate = true;

    this.archAccentInst.count = aIdx;
    this.archAccentInst.instanceMatrix.needsUpdate = true;
    this.archAccentColorAttr.needsUpdate = true;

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
