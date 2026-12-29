import * as THREE from "three";

export interface ArchTextureAtlas {
  roofTileTex: THREE.CanvasTexture;
  facadeTex: THREE.CanvasTexture;
  latticeTex: THREE.CanvasTexture;
  dispose: () => void;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildRoofTileTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  const rng = seeded(1087);

  // Neutral-bright grayscale cylindrical glazed tile map (multiplied cleanly with roof instance vTint)
  ctx.fillStyle = "#B8B8B8";
  ctx.fillRect(0, 0, S, S);

  const cols = 16;
  const colW = S / cols;
  const rows = 16;
  const rowH = S / rows;

  // 16 vertical bamboo-shaped glazed barrel tile columns (筒瓦) + pan troughs (板瓦)
  for (let i = 0; i < cols; i++) {
    const x0 = i * colW;
    const grad = ctx.createLinearGradient(x0, 0, x0 + colW, 0);
    grad.addColorStop(0.0, "#4E5052");
    grad.addColorStop(0.16, "#8E9194");
    grad.addColorStop(0.36, "#ECECEB");
    grad.addColorStop(0.52, "#F6F6F2");
    grad.addColorStop(0.72, "#A8ABAE");
    grad.addColorStop(0.88, "#5A5C5E");
    grad.addColorStop(1.0, "#3E4042");
    ctx.fillStyle = grad;
    ctx.fillRect(x0, 0, colW, S);

    // Subtle specular brush variation per tile column
    ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
    ctx.fillRect(x0 + 2, 0, colW - 4, S);
  }

  // Horizontal overlapping tile courses (瓦陇横缝) with soft cast lip shadows
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const shade = ctx.createLinearGradient(0, y, 0, y + 7);
    shade.addColorStop(0.0, "rgba(22, 24, 26, 0.52)");
    shade.addColorStop(0.45, "rgba(25, 28, 30, 0.18)");
    shade.addColorStop(1.0, "rgba(255, 255, 255, 0.12)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, y, S, 7);

    // Per-tile weathering speckles
    for (let i = 0; i < cols; i++) {
      const lum = (rng() - 0.5) * 0.11;
      ctx.fillStyle = lum > 0 ? `rgba(255,252,244,${lum})` : `rgba(18,20,22,${-lum})`;
      ctx.fillRect(i * colW + 2, y + 3, colW - 4, rowH - 5);
    }
  }

  // Top ridge seam backing (canvas top = vUv.y 0.92..1.00)
  const ridgeGrad = ctx.createLinearGradient(0, 0, 0, S * 0.08);
  ridgeGrad.addColorStop(0.0, "rgba(22, 22, 24, 0.65)");
  ridgeGrad.addColorStop(1.0, "rgba(22, 22, 24, 0.0)");
  ctx.fillStyle = ridgeGrad;
  ctx.fillRect(0, 0, S, S * 0.08);

  // Bottom eaves drip-tiles: 16 crisp circular lotus 瓦当 (canvas bottom = vUv.y 0..0.12)
  const eaveTop = S * 0.88;
  ctx.fillStyle = "rgba(20, 22, 24, 0.72)";
  ctx.fillRect(0, S * 0.96, S, S * 0.04);
  for (let i = 0; i < cols; i++) {
    const cx = i * colW + colW * 0.5;
    const cy = eaveTop + colW * 0.56;
    const rad = colW * 0.42;

    // Dark recessed underside ring
    ctx.fillStyle = "#2A2B2D";
    ctx.beginPath();
    ctx.arc(cx, cy + 2, rad + 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Bright carved 瓦当 disc
    ctx.fillStyle = "#F0E6C8";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // Concentric lotus ring
    ctx.strokeStyle = "#6A5C44";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#C8B37C";
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.30, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildFacadeTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  const rng = seeded(2213);

  // Neutral-bright Song-Yuan plaster base (canvas y=0 maps to vUv.y=1 top under eaves)
  ctx.fillStyle = "#ECEAE4";
  ctx.fillRect(0, 0, S, S);

  // Delicate Xuan-paper stucco brush wash noise (no square grid!)
  for (let i = 0; i < 1600; i++) {
    const x = rng() * S;
    const y = S * 0.22 + rng() * (S * 0.60);
    const w = 10 + rng() * 34;
    const h = 3 + rng() * 9;
    const dark = rng() > 0.5;
    ctx.fillStyle = dark ? "rgba(72, 68, 60, 0.045)" : "rgba(255, 252, 246, 0.055)";
    ctx.fillRect(x, y, w, h);
  }

  // Timber structural framing posts every 128px across plaster zone
  for (let x = 0; x <= S; x += 128) {
    ctx.fillStyle = "rgba(68, 48, 38, 0.36)";
    ctx.fillRect(x - 5, S * 0.23, 10, S * 0.59);
    ctx.fillStyle = "rgba(255, 250, 240, 0.14)";
    ctx.fillRect(x - 2, S * 0.23, 2, S * 0.59);
  }

  // Subtle horizontal wood waist sill separating plaster & brick plinth
  ctx.fillStyle = "#595550";
  ctx.fillRect(0, S * 0.80, S, S * 0.025);

  // Bottom 82%..100% (vUv.y = 0.00..0.18): carved blue-grey stone wainscoting plinth (青砖勒脚)
  const plinthY = S * 0.82;
  ctx.fillStyle = "#8C8F92";
  ctx.fillRect(0, plinthY, S, S - plinthY);
  const brickRows = 4;
  const bh = (S - plinthY) / brickRows;
  const bw = 64;
  for (let r = 0; r < brickRows; r++) {
    const y = plinthY + r * bh;
    const xOff = (r % 2) * (bw * 0.5);
    for (let x = -bw; x < S + bw; x += bw) {
      const tint = Math.round(118 + (rng() - 0.5) * 28);
      ctx.fillStyle = `rgb(${tint}, ${tint + 2}, ${tint + 5})`;
      ctx.fillRect(x + xOff + 1.5, y + 1.5, bw - 3, bh - 3);
    }
    ctx.fillStyle = "rgba(32, 34, 38, 0.42)";
    ctx.fillRect(0, y, S, 1.5);
  }
  // Bottom ground contact AO gradient
  const aoBottom = ctx.createLinearGradient(0, S * 0.90, 0, S);
  aoBottom.addColorStop(0.0, "rgba(18, 20, 24, 0.0)");
  aoBottom.addColorStop(1.0, "rgba(18, 20, 24, 0.48)");
  ctx.fillStyle = aoBottom;
  ctx.fillRect(0, S * 0.90, S, S * 0.10);

  // 12%..24% (vUv.y = 0.76..0.88): Song-Yuan painted frieze & dougong bracket band (青绿金彩绘额枋与斗拱暗格)
  const friezeY = S * 0.12;
  const friezeH = S * 0.12;
  ctx.fillStyle = "#4A5F5E";
  ctx.fillRect(0, friezeY, S, friezeH);
  // Gilt horizontal framing fillets
  ctx.fillStyle = "#C9B06C";
  ctx.fillRect(0, friezeY + 2, S, 4);
  ctx.fillRect(0, friezeY + friezeH - 6, S, 4);
  ctx.fillStyle = "#2E3A3C";
  ctx.fillRect(0, friezeY + friezeH - 2, S, 4);

  // Repeating dougong bracket blocks & recessed dark coffers
  const brackets = 16;
  const brW = S / brackets;
  for (let i = 0; i < brackets; i++) {
    const bx = i * brW;
    ctx.fillStyle = "#262E30";
    ctx.fillRect(bx + 3, friezeY + 10, brW - 6, friezeH - 20);
    // Stepped bracket arm
    ctx.fillStyle = "#9E8458";
    ctx.fillRect(bx + brW * 0.22, friezeY + 8, brW * 0.56, 12);
    ctx.fillStyle = "#C2A670";
    ctx.fillRect(bx + brW * 0.32, friezeY + 22, brW * 0.36, 14);
    ctx.fillStyle = "#7A4B34";
    ctx.fillRect(bx + brW * 0.38, friezeY + 36, brW * 0.24, 14);
  }

  // Top 0%..12% (vUv.y = 0.88..1.00): deep under-eaves cast shadow band (檐下阴影暗带)
  const eaveGrad = ctx.createLinearGradient(0, 0, 0, S * 0.14);
  eaveGrad.addColorStop(0.0, "rgb(74, 72, 68)");
  eaveGrad.addColorStop(0.55, "rgb(112, 108, 102)");
  eaveGrad.addColorStop(1.0, "rgba(180, 176, 168, 0.0)");
  ctx.fillStyle = eaveGrad;
  ctx.fillRect(0, 0, S, S * 0.14);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function buildLatticeTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;

  // Soft warm glowing translucent paper backing with radial candlelight falloff
  const bg = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.06, S * 0.5, S * 0.5, S * 0.68);
  bg.addColorStop(0.0, "#FFF9E4");
  bg.addColorStop(0.55, "#F6E2AC");
  bg.addColorStop(1.0, "#CFA05A");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Outer dark ebony-vermilion frame (8% border)
  const wood = "#2B1810";
  const woodHi = "#5C3120";
  const b = Math.round(S * 0.08);
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, S, b);
  ctx.fillRect(0, S - b, S, b);
  ctx.fillRect(0, 0, b, S);
  ctx.fillRect(S - b, 0, b, S);

  ctx.strokeStyle = woodHi;
  ctx.lineWidth = 5;
  ctx.strokeRect(b * 0.55, b * 0.55, S - b * 1.1, S - b * 1.1);

  // Lower solid carved wooden kickboard panel (裙板) on bottom 22%
  const kickY = S * 0.74;
  ctx.fillStyle = "#341C12";
  ctx.fillRect(b, kickY, S - b * 2, S - b - kickY);
  ctx.strokeStyle = "#6E3B26";
  ctx.lineWidth = 4;
  ctx.strokeRect(b + 14, kickY + 14, (S - b * 2) * 0.5 - 24, S - b - kickY - 28);
  ctx.strokeRect(S * 0.5 + 10, kickY + 14, (S - b * 2) * 0.5 - 24, S - b - kickY - 28);

  // Delicate Song-Yuan wanzi / geometric wooden lattice muntins across upper glowing window area
  const innerX = b;
  const innerY = b;
  const innerW = S - b * 2;
  const innerH = kickY - b;

  ctx.fillStyle = wood;
  const bar = 10;
  // Grid cells (4 columns × 4 rows)
  const cols = 4;
  const rows = 4;
  const cw = innerW / cols;
  const ch = innerH / rows;
  for (let i = 1; i < cols; i++) {
    ctx.fillRect(innerX + i * cw - bar * 0.5, innerY, bar, innerH);
  }
  for (let r = 1; r < rows; r++) {
    ctx.fillRect(innerX, innerY + r * ch - bar * 0.5, innerW, bar);
  }

  // Stylized geometric diamond & wanzi sub-bars inside each cell
  ctx.strokeStyle = wood;
  ctx.lineWidth = 6.5;
  for (let i = 0; i < cols; i++) {
    for (let r = 0; r < rows; r++) {
      const x = innerX + i * cw;
      const y = innerY + r * ch;
      const cx = x + cw * 0.5;
      const cy = y + ch * 0.5;
      const rx = cw * 0.30;
      const ry = ch * 0.30;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry);
      ctx.lineTo(cx + rx, cy);
      ctx.lineTo(cx, cy + ry);
      ctx.lineTo(cx - rx, cy);
      ctx.closePath();
      ctx.stroke();

      // Tiny inner diagonal cross tie
      ctx.beginPath();
      ctx.moveTo(x + cw * 0.12, cy);
      ctx.lineTo(cx - rx, cy);
      ctx.moveTo(cx + rx, cy);
      ctx.lineTo(x + cw * 0.88, cy);
      ctx.stroke();
    }
  }

  // Prominent central double-door vertical muntin seam
  ctx.fillStyle = "#22120C";
  ctx.fillRect(S * 0.5 - 11, 0, 22, S);
  ctx.fillStyle = "#C9A14E";
  ctx.fillRect(S * 0.5 - 15, kickY - 22, 10, 12);
  ctx.fillRect(S * 0.5 + 5, kickY - 22, 10, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createArchTextureAtlas(): ArchTextureAtlas {
  const roofTileTex = buildRoofTileTexture();
  const facadeTex = buildFacadeTexture();
  const latticeTex = buildLatticeTexture();
  return {
    roofTileTex,
    facadeTex,
    latticeTex,
    dispose: () => {
      roofTileTex.dispose();
      facadeTex.dispose();
      latticeTex.dispose();
    },
  };
}
