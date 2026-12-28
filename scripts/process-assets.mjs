import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const RAW_DIR = path.join(ROOT, "raw-assets");
const OUT_DIR = path.join(ROOT, "public", "assets");

fs.mkdirSync(OUT_DIR, { recursive: true });

const SPECS = [
  { name: "immortal.png", size: 512, low: 0.035, high: 0.24, softWhitePreserve: true, edgeMargin: 0.065 },
  { name: "monster-crow.png", size: 512, low: 0.04, high: 0.23, softWhitePreserve: false, edgeMargin: 0.07 },
  { name: "monster-wolf.png", size: 512, low: 0.04, high: 0.23, softWhitePreserve: false, edgeMargin: 0.07 },
  { name: "monster-golem.png", size: 512, low: 0.04, high: 0.22, softWhitePreserve: false, edgeMargin: 0.065 },
  { name: "monster-fox.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "monster-imp.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "monster-wraith.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "monster-mantis.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "monster-toad.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "monster-bronze.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "monster-warden.png", size: 512, low: 0.045, high: 0.24, softWhitePreserve: false, edgeMargin: 0.04 },
  { name: "boss-dragon.png", size: 768, low: 0.14, high: 0.42, softWhitePreserve: false, edgeMargin: 0.08, darkenInk: true },
  { name: "boss-sword-demon.png", size: 768, low: 0.06, high: 0.28, softWhitePreserve: false, edgeMargin: 0.065, darkenInk: true },
  { name: "boss-inner-demon.png", size: 768, low: 0.055, high: 0.27, softWhitePreserve: true, edgeMargin: 0.065 },
  { name: "boss-bamboo-spirit.png", size: 768, low: 0.055, high: 0.26, softWhitePreserve: false, edgeMargin: 0.065 },
  { name: "boss-frost-serpent.png", size: 768, low: 0.05, high: 0.25, softWhitePreserve: false, edgeMargin: 0.045 },
  { name: "scenery-pine.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.06 },
  { name: "scenery-bamboo.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.06 },
  { name: "scenery-swords.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.06 },
  { name: "scenery-frost.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.06 },
  { name: "scenery-lava-spire.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "scenery-bone-banner.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "scenery-demon-monolith.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "scenery-lotus-pavilion.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "scenery-jade-palace.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: true, edgeMargin: 0.055 },
  { name: "scenery-star-pillar.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "scenery-thunder-halberd.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
  { name: "scenery-chaos-sword.png", size: 512, low: 0.035, high: 0.22, softWhitePreserve: false, edgeMargin: 0.055 },
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function median(values) {
  if (!values.length) return 255;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function sampleBorderBg(data, width, height, channels) {
  const rs = [];
  const gs = [];
  const bs = [];
  const band = Math.max(4, Math.floor(Math.min(width, height) * 0.03));

  const pushPx = (x, y) => {
    const idx = (y * width + x) * channels;
    rs.push(data[idx]);
    gs.push(data[idx + 1]);
    bs.push(data[idx + 2]);
  };

  for (let x = 0; x < width; x += 4) {
    for (let y = 0; y < band; y += 2) {
      pushPx(x, y);
      pushPx(x, height - 1 - y);
    }
  }
  for (let y = band; y < height - band; y += 4) {
    for (let x = 0; x < band; x += 2) {
      pushPx(x, y);
      pushPx(width - 1 - x, y);
    }
  }
  return [median(rs), median(gs), median(bs)];
}

function luminance(r, g, b) {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Flood-fill from image border through bright near-background pixels so enclosed
 * white robes inside the immortal silhouette remain opaque, while exterior background
 * becomes transparent with un-premultiplied anti-halo color restoration.
 */
function buildExteriorMask(data, width, height, channels, bgR, bgG, bgB, threshold) {
  const total = width * height;
  const exterior = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isNearBg = (idx) => {
    const p = idx * channels;
    const dr = (bgR - data[p]) / 255;
    const dg = (bgG - data[p + 1]) / 255;
    const db = (bgB - data[p + 2]) / 255;
    const lumDiff = Math.max(0, 0.299 * dr + 0.587 * dg + 0.114 * db);
    const maxChroma = Math.max(Math.abs(dr - dg), Math.abs(dg - db), Math.abs(dr - db));
    const inkness = Math.max(lumDiff, maxChroma * 1.35);
    return inkness < threshold;
  };

  const tryPush = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (exterior[idx]) return;
    if (isNearBg(idx)) {
      exterior[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryPush(x, 0);
    tryPush(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    tryPush(0, y);
    tryPush(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    tryPush(x - 1, y);
    tryPush(x + 1, y);
    tryPush(x, y - 1);
    tryPush(x, y + 1);
  }

  return exterior;
}

async function processOne(spec) {
  const inputPath = path.join(RAW_DIR, spec.name);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Missing raw asset: ${inputPath}`);
  }

  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const [bgR, bgG, bgB] = sampleBorderBg(data, width, height, channels);
  const bgLum = luminance(bgR, bgG, bgB);
  const out = Buffer.alloc(width * height * 4);

  const exteriorMask = spec.softWhitePreserve
    ? buildExteriorMask(data, width, height, channels, bgR, bgG, bgB, 0.12)
    : null;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1)) * 2 - 1;
    const edgeY = Math.min(y / height, (height - 1 - y) / height);
    for (let x = 0; x < width; x++) {
      const nx = (x / (width - 1)) * 2 - 1;
      const edgeX = Math.min(x / width, (width - 1 - x) / width);
      const pxIdx = y * width + x;
      const p = pxIdx * channels;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const lumDiff = Math.max(0, bgLum - luminance(r, g, b));
      const maxChanDiff = Math.max(
        Math.abs(r - bgR) / 255,
        Math.abs(g - bgG) / 255,
        Math.abs(b - bgB) / 255
      );
      const chromaDiff = maxChanDiff;
      const inkness = Math.max(lumDiff, chromaDiff * 1.35);

      let alpha = smoothstep(spec.low, spec.high, inkness);

      // For white-robed immortal: keep interior enclosed white fabric opaque
      if (exteriorMask && !exteriorMask[pxIdx]) {
        alpha = Math.max(alpha, 0.96);
      }

      // Elliptical edge fade + linear border feathering to mathematically guarantee no hard box
      const rectFade =
        smoothstep(0, spec.edgeMargin, edgeX) * smoothstep(0, spec.edgeMargin, edgeY);
      const ellipseDist = Math.sqrt(nx * nx + ny * ny);
      const ellipseFade = 1 - smoothstep(0.84, 1.06, ellipseDist);
      alpha *= rectFade * ellipseFade;

      if (alpha > 0.015) {
        let rr = r;
        let gg = g;
        let bb = b;
        if (!(exteriorMask && !exteriorMask[pxIdx] && inkness < 0.14)) {
          const denom = Math.max(alpha, 0.15);
          rr = Math.max(0, Math.min(255, (r - bgR * (1 - alpha)) / denom));
          gg = Math.max(0, Math.min(255, (g - bgG * (1 - alpha)) / denom));
          bb = Math.max(0, Math.min(255, (b - bgB * (1 - alpha)) / denom));
          if (spec.darkenInk) {
            // Pull pale grey mist out of dragon sprite while keeping gold eyes & violet arcs vivid
            const lum = (0.299 * rr + 0.587 * gg + 0.114 * bb) / 255;
            const sat = (Math.max(rr, gg, bb) - Math.min(rr, gg, bb)) / 255;
            if (sat < 0.18 && lum > 0.35) {
              alpha *= Math.max(0, 1 - (lum - 0.35) * 2.1);
            } else if (sat < 0.14) {
              rr *= 0.62;
              gg *= 0.64;
              bb *= 0.68;
            }
          }
        } else {
          // Slightly warm jade-tinted silk for interior white robe so it holds readability
          rr = Math.max(0, Math.min(255, r * 0.93));
          gg = Math.max(0, Math.min(255, g * 0.95));
          bb = Math.max(0, Math.min(255, b * 0.94));
        }

        out[pxIdx * 4] = Math.round(rr);
        out[pxIdx * 4 + 1] = Math.round(gg);
        out[pxIdx * 4 + 2] = Math.round(bb);
        out[pxIdx * 4 + 3] = Math.round(alpha * 255);

        if (alpha > 0.12) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      } else {
        out[pxIdx * 4] = 0;
        out[pxIdx * 4 + 1] = 0;
        out[pxIdx * 4 + 2] = 0;
        out[pxIdx * 4 + 3] = 0;
      }
    }
  }

  // Tightly crop content with balanced bottom-anchored padding so billboards ground cleanly
  const hasBounds = maxX > minX && maxY > minY;
  const targetSize = spec.size;
  let pipeline = sharp(out, { raw: { width, height, channels: 4 } });

  if (hasBounds) {
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const pad = Math.round(Math.max(bw, bh) * 0.08);
    const cropLeft = Math.max(0, minX - pad);
    const cropTop = Math.max(0, minY - pad);
    const cropRight = Math.min(width - 1, maxX + pad);
    const cropBottom = Math.min(height - 1, maxY + Math.round(pad * 0.45));
    const cw = cropRight - cropLeft + 1;
    const ch = cropBottom - cropTop + 1;

    pipeline = pipeline
      .extract({ left: cropLeft, top: cropTop, width: cw, height: ch })
      .resize(targetSize, targetSize, {
        fit: "contain",
        position: "south",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      });
  } else {
    pipeline = pipeline.resize(targetSize, targetSize, { fit: "contain" });
  }

  // Re-assert strictly zero alpha at extreme outer 2px border
  const finalRaw = await pipeline.raw().toBuffer({ resolveWithObject: true });
  const fw = finalRaw.info.width;
  const fh = finalRaw.info.height;
  const fd = Buffer.from(finalRaw.data);
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      if (x < 2 || y < 2 || x >= fw - 2 || y >= fh - 2) {
        fd[(y * fw + x) * 4 + 3] = 0;
      }
    }
  }

  const outPath = path.join(OUT_DIR, spec.name);
  await sharp(fd, { raw: { width: fw, height: fh, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  console.log(
    `[ok] ${spec.name}: bg=(${bgR},${bgG},${bgB}) bounds=${hasBounds ? `${minX},${minY}->${maxX},${maxY}` : "full"} -> ${fw}x${fh}`
  );
}

async function main() {
  for (const spec of SPECS) {
    await processOne(spec);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
