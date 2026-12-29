/**
 * Custom GLSL shaders for 《云深剑鸣》:
 * - Rice-paper floating Daoist terrace (ground) with faint ink compass & dynamic splatter layer
 * - Layered 3D FBM rolling ink-cloud sea
 * - Distant Mi-Fu misty mountain silhouettes
 * - Double-layer SDF Taiji + Bagua meditation field with sword-intent progress arc
 * - Camera-aligned bottom-anchored Billboard with wind sway & Perlin ink dissolve
 * - Sword aura crescent slash & lotus glow
 */

export const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}
`;

export const GROUND_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const GROUND_FRAG = /* glsl */ `
uniform float uTime;
uniform float uArenaRadius;
uniform float uGroundStyle;
uniform float uRimStyle;
uniform float uHasBay;
uniform float uCombatCalm;
uniform vec3 uBaseColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAccentColor;
uniform vec3 uFogColor;
uniform sampler2D uInkMap;
uniform vec4 uLightPos[12];
uniform vec3 uLightCol[12];
varying vec3 vWorldPos;
varying vec2 vUv;
${NOISE_GLSL}

float rimLimit(float ang, float rimStyle, float baseR) {
  if (rimStyle > 0.5 && rimStyle < 1.5) {
    return baseR * 0.955 + 7.5 * sin(ang * 3.0 + 0.7) + 4.5 * cos(ang * 5.0 - 0.4);
  }
  if (rimStyle >= 1.5 && rimStyle < 2.5) {
    float stepA = 0.78539816;
    float halfA = 0.39269908;
    float sec = mod(ang + halfA, stepA) - halfA;
    return (baseR * 0.935) / max(0.9238, cos(sec));
  }
  if (rimStyle >= 2.5) {
    return baseR * 0.905 + 11.5 * cos(ang * 4.0);
  }
  return baseR;
}

float landRimLimit(float ang, float rimStyle, float baseR, float hasBay) {
  float r = rimLimit(ang, rimStyle, baseR);
  if (hasBay > 0.5) {
    float d = atan(sin(ang + 0.78), cos(ang + 0.78));
    if (abs(d) < 0.62) {
      float t = 0.5 + 0.5 * cos((d / 0.62) * 3.14159265);
      r -= baseR * 0.27 * t * t;
    }
  }
  return r;
}

float starLayer(vec2 uv, float scale, float seed) {
  vec2 g = uv * scale;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float h = hash21(id + seed);
  if (h < 0.86) return 0.0;
  vec2 jitter = vec2(hash21(id * 1.7 + 3.1) - 0.5, hash21(id * 2.3 + 9.2) - 0.5) * 0.55;
  float d = length(f - jitter);
  float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + h * 4.0) + h * 37.0);
  return (1.0 - smoothstep(0.015, 0.095, d)) * twinkle * (0.6 + 0.4 * fract(h * 13.7));
}

void main() {
  vec2 p = vWorldPos.xz;
  float dist = length(p);
  float ang = atan(p.y, p.x);

  float fiberA = fbm(p * 0.28 + vec2(uTime * 0.006, 0.0));
  float fiberB = vnoise(p * 4.2);
  float paperGrain = (fiberA - 0.5) * 0.07 + (fiberB - 0.5) * 0.03;

  vec3 col = uBaseColor;
  float allowGlow = 0.0;

  if (uGroundStyle < 0.5) {
    // 0: 终南古观 — Song-Yuan Taiji Terrace & Eight Flagstone Avenues
    float ring1 = 1.0 - smoothstep(0.0, 0.22, abs(dist - 9.0));
    float ring2 = 1.0 - smoothstep(0.0, 0.28, abs(dist - 22.0));
    float ring3 = 1.0 - smoothstep(0.0, 0.36, abs(dist - 26.0));
    float ring4 = 1.0 - smoothstep(0.0, 0.44, abs(dist - 54.0));
    float ring5 = 1.0 - smoothstep(0.0, 0.56, abs(dist - 92.0));
    float ring6 = 1.0 - smoothstep(0.0, 0.62, abs(dist - 126.0));
    float outerRings = 0.0;
    if (uArenaRadius > 200.0) {
      outerRings = (1.0 - smoothstep(0.0, 0.72, abs(dist - 185.0))) * 0.30
                 + (1.0 - smoothstep(0.0, 0.85, abs(dist - 275.0))) * 0.28
                 + (1.0 - smoothstep(0.0, 0.92, abs(dist - 365.0))) * 0.26;
    }
    float spoke = (1.0 - smoothstep(0.0, 0.018, abs(sin(ang * 4.0)))) * (1.0 - smoothstep(22.0, 23.5, dist)) * smoothstep(8.2, 9.6, dist);
    float compass = (ring1 * 0.28 + ring2 * 0.32 + ring3 * 0.30 + ring4 * 0.30 + ring5 * 0.38 + ring6 * 0.30 + outerRings + spoke * 0.20);
    float sectorAng = mod(ang + 3.14159265 + 0.39269908, 0.78539816) - 0.39269908;
    float perpDist = abs(sin(sectorAng)) * dist;
    float roadEnd = max(125.0, uArenaRadius - 18.0);
    float roadSpan = smoothstep(21.5, 23.0, dist) * (1.0 - smoothstep(roadEnd, roadEnd + 6.0, dist));
    float roadMask = (1.0 - smoothstep(1.80, 2.30, perpDist)) * roadSpan;
    float roadEdge = (1.0 - smoothstep(0.0, 0.36, abs(perpDist - 2.10))) * roadSpan;
    float stepSeam = (1.0 - smoothstep(0.0, 0.16, abs(fract(dist / 2.8) - 0.5) * 2.8)) * roadMask;
    float outerRoadInk = roadEdge * 0.42 + stepSeam * 0.20 + roadMask * 0.08;
    float cDist = dist / 8.8;
    float yinYangLine = 0.0;
    if (cDist < 1.0) {
      float sCurve = (1.0 - smoothstep(0.0, 0.04, abs(length(p - vec2(0.0, 4.4)) - 4.4))) * step(0.0, p.x)
                   + (1.0 - smoothstep(0.0, 0.04, abs(length(p - vec2(0.0, -4.4)) - 4.4))) * step(p.x, 0.0);
      yinYangLine = clamp(sCurve * 0.18 + (1.0 - smoothstep(0.0, 0.04, abs(cDist - 0.98))) * 0.22, 0.0, 0.25);
    }
    float radialLine = (1.0 - smoothstep(0.0, 0.018, abs(sin(ang * 12.0)))) * smoothstep(9.0, 10.0, dist) * (1.0 - smoothstep(24.0, 26.5, dist));
    float outerMoss = (fbm(p * 0.052 + vec2(11.3, -4.7)) - 0.34) * 0.30 * smoothstep(24.0, 48.0, dist) * (1.0 - roadMask * 0.65);
    float inkLines = clamp(compass + yinYangLine + radialLine * 0.065 + outerRoadInk, 0.0, 0.58);
    float edgeWash = smoothstep(uArenaRadius * 0.45, uArenaRadius, dist);
    col = mix(uBaseColor, uAccentColor, clamp(inkLines * 0.78 + edgeWash * 0.26 + max(0.0, outerMoss), 0.0, 0.88));
    col += paperGrain;
  } else if (uGroundStyle < 1.5) {
    // 1: 听雨竹海 — Winding Forest Stepping-Stone Paths & Rippling Bamboo Brooks
    float moss = fbm(p * 0.048 + vec2(4.2, -7.1));
    col = mix(uBaseColor, uAccentColor * 1.15, clamp((moss - 0.30) * 0.55, 0.0, 0.52));
    // Two organic meandering celadon streams
    float brookA = abs(p.y - (sin(p.x * 0.042) * 26.0 + cos(p.x * 0.09) * 6.0 - 18.0));
    float brookB = abs(p.x - (sin(p.y * 0.038 + 1.4) * 30.0 + 36.0));
    float water = max(1.0 - smoothstep(3.2, 5.4, brookA), 1.0 - smoothstep(2.6, 4.6, brookB));
    float bank = max(1.0 - smoothstep(4.6, 7.6, brookA), 1.0 - smoothstep(3.8, 6.6, brookB)) * (1.0 - water);
    float ripple = sin((p.x + p.y) * 0.65 - uTime * 2.2) * 0.5 + 0.5;
    // Winding S-curve mossy flagstone trail & wooden footbridge crossing brooks
    float trailA = abs(p.x - sin(p.y * 0.055) * 18.0);
    float trailB = abs(p.y - cos(p.x * 0.052) * 16.0);
    float pathMask = max(1.0 - smoothstep(2.1, 3.3, trailA), 1.0 - smoothstep(2.1, 3.3, trailB));
    float stepStones = step(0.18, sin(p.y * 0.9 + p.x * 0.2)) * pathMask;
    col = mix(col, uAccentColor * 0.85, bank * 0.38);
    col = mix(col, mix(uSecondaryColor * 0.82, uSecondaryColor * 1.18, ripple * 0.25), water * 0.78);
    col = mix(col, vec3(0.84, 0.82, 0.74), pathMask * (0.48 + stepStones * 0.14) * (1.0 - water * 0.55));
    // Subtle fallen bamboo leaf stipples
    float leaves = step(0.76, vnoise(p * 0.85)) * (1.0 - water) * 0.16;
    col = mix(col, uAccentColor * 0.68, leaves);
    col += paperGrain * 0.85;
  } else if (uGroundStyle < 2.5) {
    // 2: 残阳剑冢 — Cracked Ochre Battlefield & Colossal Diagonal Sword-Chasm Fissures
    float dirt = fbm(p * 0.055 + vec2(-3.2, 6.1));
    col = mix(uBaseColor, uAccentColor * 1.25, clamp((dirt - 0.28) * 0.65, 0.0, 0.62));
    float crackN = fbm(p * 0.095 + vec2(9.1, 2.3));
    float microCrack = 1.0 - smoothstep(0.0, 0.042, abs(crackN - 0.50));
    // Three giant ancient sword slashes carved across the battlefield
    float c1 = abs((p.x * 0.82 + p.y * 0.57) - sin(p.y * 0.04) * 8.0);
    float c2 = abs((p.x * -0.52 + p.y * 0.85) - 24.0 + cos(p.x * 0.05) * 6.0);
    float c3 = abs((p.x * 0.94 - p.y * 0.34) + 34.0);
    float slashCore = max(1.0 - smoothstep(0.8, 2.2, c1), max(1.0 - smoothstep(0.7, 1.9, c2), 1.0 - smoothstep(0.7, 1.9, c3)));
    float slashRim = max(1.0 - smoothstep(1.8, 4.6, c1), max(1.0 - smoothstep(1.6, 4.0, c2), 1.0 - smoothstep(1.6, 4.0, c3))) * (1.0 - slashCore);
    // Concentric battle ring scarred into stone
    float scarRing = (1.0 - smoothstep(0.0, 0.45, abs(dist - 28.0))) * 0.45 + (1.0 - smoothstep(0.0, 0.55, abs(dist - 72.0))) * 0.38;
    col = mix(col, uAccentColor * 0.62, clamp(microCrack * 0.48 + scarRing, 0.0, 0.72));
    col = mix(col, uSecondaryColor * 1.15, slashRim * 0.62);
    col = mix(col, vec3(0.18, 0.11, 0.09), slashCore * 0.86);
    col += paperGrain * 0.9;
  } else if (uGroundStyle < 3.5) {
    // 3: 熔狱焚谷 — Deep Charcoal Basalt Slabs & Narrow Sharp Crimson-Orange Magma Fissures (NO creamy blobs!)
    float rock = fbm(p * 0.08 + vec2(1.8, -5.2));
    float rockDetail = vnoise(p * 0.55);
    float plateCrack = abs(fbm(p * 0.072 + vec2(-6.3, 4.1)) - 0.50);
    float pulse = 0.84 + 0.16 * sin(uTime * 2.0 + dist * 0.12);
    float caldera = abs(dist - 28.0 + sin(ang * 5.0) * 3.8);
    float magmaRiver = max(
      1.0 - smoothstep(0.006, 0.028, plateCrack),
      1.0 - smoothstep(0.9, 2.4, caldera)
    );
    float magmaRim = max(
      1.0 - smoothstep(0.020, 0.068, plateCrack),
      1.0 - smoothstep(2.0, 5.2, caldera)
    ) * (1.0 - magmaRiver);
    // Lift basalt midtone slightly in TRUE linear space (OutputPass applies gamma 2.2) so charcoal slabs match volcanic spires while keeping ink monsters readable
    vec3 basalt = mix(vec3(0.022, 0.016, 0.015), vec3(0.068, 0.048, 0.042), clamp(rock * 0.78 + rockDetail * 0.28, 0.0, 1.0));
    col = basalt + uAccentColor * (smoothstep(0.62, 0.94, rock) * 0.08);
    col = mix(col, vec3(0.24, 0.018, 0.004), magmaRim * 0.78 * pulse);
    col = mix(col, mix(vec3(0.84, 0.08, 0.008), vec3(0.96, 0.40, 0.03), magmaRiver * 0.62), magmaRiver * pulse);
    allowGlow = magmaRiver * 0.78;
  } else if (uGroundStyle < 4.5) {
    // 4: 幽冥血海 — Rich Swirling Crimson Blood Sea & Carved Obsidian Bone Causeways
    float wave = fbm(p * 0.072 + vec2(uTime * 0.14, -uTime * 0.11));
    float ripple = sin(dist * 0.42 - uTime * 1.8 + wave * 5.2) * 0.5 + 0.5;
    float swirl = sin(ang * 5.0 + dist * 0.12 - uTime * 0.45) * 0.5 + 0.5;
    vec3 bloodCol = mix(uBaseColor * 0.85, uSecondaryColor * 1.06, clamp(wave * 0.55 + ripple * 0.28 + swirl * 0.17, 0.0, 1.0));
    // Subtle dark crimson current rings & soft organic circular mist/ash motes (no UV-grid rectangles!)
    float currentLine = (1.0 - smoothstep(0.0, 0.045, abs(fract((dist * 0.055) + wave * 0.4) - 0.5))) * 0.34;
    vec2 ashCell = floor(p * 0.42);
    vec2 ashLocal = fract(p * 0.42) - 0.5;
    float ashSeed = hash21(ashCell + 11.7);
    vec2 ashJitter = (vec2(hash21(ashCell + 3.1), hash21(ashCell + 7.9)) - 0.5) * 0.52;
    float ashDot = step(0.92, ashSeed) * (1.0 - smoothstep(0.03, 0.105, length(ashLocal - ashJitter)));
    float mistFoam = smoothstep(0.70, 0.92, wave * (0.65 + 0.35 * ripple)) * 0.18;
    bloodCol = mix(bloodCol, vec3(0.024, 0.003, 0.006), currentLine);
    bloodCol = mix(bloodCol, vec3(0.28, 0.14, 0.12), clamp(ashDot * 0.42 + mistFoam, 0.0, 0.48));
    float island = 1.0 - smoothstep(22.5, 25.5, dist + (fbm(p * 0.14) - 0.5) * 3.2);
    float bridgeX = 1.0 - smoothstep(4.6, 5.8, abs(p.x));
    float bridgeZ = 1.0 - smoothstep(4.6, 5.8, abs(p.y));
    float ringBridge = 1.0 - smoothstep(3.6, 4.8, abs(dist - 66.0));
    float stone = clamp(max(island, max(max(bridgeX, bridgeZ), ringBridge)), 0.0, 1.0);
    // Drop shadow along bridge edges into blood sea
    float edgeShadow = (1.0 - stone) * (max(1.0 - smoothstep(5.4, 7.8, abs(p.x)), 1.0 - smoothstep(5.4, 7.8, abs(p.y))));
    bloodCol = mix(bloodCol, vec3(0.012, 0.002, 0.004), edgeShadow * 0.62);
    float curb = max(
      1.0 - smoothstep(0.0, 0.58, abs(abs(p.x) - 4.7)),
      1.0 - smoothstep(0.0, 0.58, abs(abs(p.y) - 4.7))
    ) * stone;
    float axisCoord = abs(p.x) < 5.8 ? p.y : p.x;
    float slabSeam = (1.0 - smoothstep(0.0, 0.16, abs(fract(axisCoord / 3.4) - 0.5) * 3.4)) * stone;
    float stoneGrain = (fbm(p * 0.55) - 0.5) * 0.022;
    float centerSeam = (1.0 - smoothstep(0.0, 0.16, abs(abs(p.x) < 5.8 ? p.x : p.y))) * max(bridgeX, bridgeZ) * (1.0 - island);
    vec3 causewayCol = mix(vec3(0.048, 0.036, 0.040) + stoneGrain, vec3(0.36, 0.28, 0.21), curb * 0.72 + centerSeam * 0.24);
    causewayCol = mix(causewayCol, vec3(0.014, 0.008, 0.010), slabSeam * 0.65);
    col = mix(bloodCol, causewayCol, stone);
    allowGlow = (1.0 - stone) * smoothstep(0.78, 0.96, ripple * wave) * 0.24;
  } else if (uGroundStyle < 5.5) {
    // 5: 万魔葬渊 — Shattered Indigo Stone Continents & Violet Abyssal Fissures
    float slabN = fbm(p * 0.058 + vec2(3.7, 8.2));
    float crack = abs(fbm(p * 0.072 + vec2(6.5, -2.4)) - 0.49);
    float chasm = 1.0 - smoothstep(0.008, 0.045, crack);
    float chasmGlow = 1.0 - smoothstep(0.032, 0.11, crack);
    float sealRing = (1.0 - smoothstep(0.0, 0.48, abs(dist - 30.0))) * step(0.1, sin(ang * 6.0))
                   + (1.0 - smoothstep(0.0, 0.58, abs(dist - 76.0))) * step(0.0, cos(ang * 8.0));
    col = uBaseColor * (0.85 + 0.38 * slabN) + uAccentColor * (sealRing * 0.42);
    col = mix(col, uSecondaryColor * 0.65, chasmGlow * 0.55);
    col = mix(col, mix(uSecondaryColor * 1.05, vec3(0.45, 0.95, 0.72), 0.24 * sin(uTime * 1.8 + p.x * 0.1) + 0.24), chasm * 0.92);
    allowGlow = chasm * 0.85;
  } else if (uGroundStyle < 6.5) {
    // 6: 寒潭九霄 — Translucent Glacier-Ice Mirror Lake & Branching Fracture Veins
    float depth = fbm(p * 0.042 + vec2(-2.1, 4.4));
    col = mix(uAccentColor * 1.05, uBaseColor, clamp(depth * 0.95 + 0.12, 0.0, 1.0));
    float veinA = 1.0 - smoothstep(0.0, 0.038, abs(fbm(p * 0.088 + vec2(1.4, 2.7)) - 0.50));
    float veinB = 1.0 - smoothstep(0.0, 0.025, abs(fbm(p * 0.16 - vec2(4.2, 1.1)) - 0.51));
    float star6 = (1.0 - smoothstep(0.0, 0.042, abs(sin(ang * 3.0)))) * (1.0 - smoothstep(22.0, 28.0, dist)) * smoothstep(2.0, 6.0, dist);
    float ringIce = (1.0 - smoothstep(0.0, 0.42, abs(dist - 24.0))) + (1.0 - smoothstep(0.0, 0.50, abs(dist - 68.0))) * 0.7;
    col = mix(col, uSecondaryColor, clamp(veinA * 0.62 + veinB * 0.36 + star6 * 0.52 + ringIce * 0.42, 0.0, 0.86));
    col += paperGrain * 0.55;
  } else if (uGroundStyle < 7.5) {
    // 7: 瑶池莲境 — Rippling Emerald Lotus Pond & Seamless Continuous White-Jade 9-Bend Bridges
    float waterN = fbm(p * 0.055 + vec2(uTime * 0.08, -uTime * 0.05));
    float ripple = sin(dist * 0.32 - uTime * 1.1 + waterN * 4.0) * 0.5 + 0.5;
    col = mix(uAccentColor * 0.98, uBaseColor * 0.94, clamp(waterN * 0.72 + ripple * 0.22, 0.0, 1.0));
    // Crisp floating notched emerald lotus pads with radial veins & occasional blush buds
    vec2 cell = floor(p / 10.5);
    vec2 local = fract(p / 10.5) - 0.5;
    float padRand = hash21(cell);
    vec2 padCenter = (vec2(hash21(cell + 7.1), hash21(cell + 3.4)) - 0.5) * 0.38;
    vec2 lp = local - padCenter;
    float pd = length(lp);
    float pa = atan(lp.y, lp.x);
    float notch = step(0.18, abs(mod(pa + padRand * 6.28 + 3.14159, 6.28318) - 3.14159));
    float padMask = step(0.42, padRand) * (1.0 - smoothstep(0.19, 0.225, pd)) * notch * smoothstep(22.0, 27.0, dist);
    float padRim = step(0.42, padRand) * (1.0 - smoothstep(0.0, 0.025, abs(pd - 0.205))) * notch * smoothstep(22.0, 27.0, dist);
    float veins = step(0.86, abs(sin(pa * 6.0))) * padMask * 0.16;
    float bud = step(0.76, padRand) * (1.0 - smoothstep(0.02, 0.055, pd)) * smoothstep(24.0, 30.0, dist);
    col = mix(col, vec3(0.20, 0.48, 0.40) + vec3(0.06, 0.12, 0.08) * veins, padMask * 0.85);
    col = mix(col, vec3(0.14, 0.34, 0.28), padRim * 0.72);
    col = mix(col, vec3(0.92, 0.70, 0.76), bud * 0.92);
    // 100% continuous smooth triangle-wave 9-bend white-jade bridges (NO floor() breaks!)
    float triY = abs(fract(p.y / 32.0 + 0.25) - 0.5) * 4.0 - 1.0;
    float triX = abs(fract(p.x / 32.0 + 0.25) - 0.5) * 4.0 - 1.0;
    float bridgeX = abs(p.x - triY * 4.8);
    float bridgeZ = abs(p.y - triX * 4.8);
    float distBridge = min(bridgeX, bridgeZ);
    float bridge = 1.0 - smoothstep(2.9, 3.5, distBridge);
    float dais = 1.0 - smoothstep(20.5, 21.8, dist);
    float jade = max(bridge, dais);
    float bridgeShadow = (1.0 - jade) * (1.0 - smoothstep(3.3, 4.9, distBridge));
    col = mix(col, vec3(0.18, 0.36, 0.34), bridgeShadow * 0.48);
    float plankSeam = (1.0 - smoothstep(0.0, 0.16, abs(fract((bridgeX < bridgeZ ? p.y : p.x) / 3.2) - 0.5) * 3.2)) * bridge * (1.0 - dais);
    float goldTrim = max(
      (1.0 - smoothstep(0.0, 0.42, abs(distBridge - 3.0))) * (1.0 - dais),
      1.0 - smoothstep(0.0, 0.48, abs(dist - 21.0))
    );
    vec3 jadeCol = mix(uSecondaryColor, vec3(0.76, 0.74, 0.68), plankSeam * 0.35);
    col = mix(col, jadeCol, jade * 0.90);
    col = mix(col, vec3(0.84, 0.66, 0.32), clamp(goldTrim * 0.78, 0.0, 0.88));
    col += paperGrain * 0.32;
  } else if (uGroundStyle < 8.5) {
    // 8: 流霞仙阙 — Imperial Octagonal White-Jade Palace Plaza & Gilded Marble Veins
    vec2 tile = abs(fract(p / 6.0) - 0.5);
    float grout = 1.0 - smoothstep(0.0, 0.032, min(0.5 - tile.x, 0.5 - tile.y));
    float marble = fbm(p * 0.068 + vec2(5.1, -3.2));
    float octD = max(abs(p.x) * 0.7071 + abs(p.y) * 0.7071, max(abs(p.x), abs(p.y)));
    float goldOct = (1.0 - smoothstep(0.0, 0.58, abs(octD - 26.0)))
                  + (1.0 - smoothstep(0.0, 0.72, abs(octD - 68.0)))
                  + (1.0 - smoothstep(0.0, 0.82, abs(octD - 108.0)));
    float axis = max(1.0 - smoothstep(0.0, 2.8, abs(p.x)), 1.0 - smoothstep(0.0, 2.8, abs(p.y)));
    col = mix(uBaseColor, uSecondaryColor, clamp((marble - 0.36) * 0.48 + axis * 0.28, 0.0, 0.65));
    col = mix(col, uAccentColor, clamp(grout * 0.22 + goldOct * 0.78, 0.0, 0.88));
    col += paperGrain * 0.5;
  } else if (uGroundStyle < 9.5) {
    // 9: 星陨天阙 — Deep Cosmic Starfield Floor, Etched Golden Cross Causeways & 28-Constellation Rings
    float neb = fbm(p * 0.032 + vec2(uTime * 0.02, -uTime * 0.015));
    col = mix(uBaseColor * 0.94, uAccentColor * 0.96, smoothstep(0.28, 0.82, neb) * 0.78);
    float stars = starLayer(p, 0.34, 1.3) + starLayer(p, 0.62, 9.7) * 0.75 + starLayer(p, 0.16, 4.1) * 1.1;
    col += mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.88, 0.58), neb) * stars * 0.88;
    // Counter-rotating golden astrolabe rings
    float r1 = 1.0 - smoothstep(0.0, 0.45, abs(dist - 24.0));
    float r2 = 1.0 - smoothstep(0.0, 0.55, abs(dist - 58.0));
    float r3 = 1.0 - smoothstep(0.0, 0.68, abs(dist - 96.0));
    float tick1 = step(0.84, cos((ang + uTime * 0.12) * 14.0)) * (1.0 - smoothstep(0.0, 2.2, abs(dist - 58.0)));
    float tick2 = step(0.88, cos((ang - uTime * 0.08) * 28.0)) * (1.0 - smoothstep(0.0, 2.5, abs(dist - 96.0)));
    // Four-way celestial causeways with etched star-chart stone slabs
    float crossMask = max(1.0 - smoothstep(4.2, 5.4, abs(p.x)), 1.0 - smoothstep(4.2, 5.4, abs(p.y)));
    float slabAxis = abs(p.x) < 5.4 ? p.y : p.x;
    float slabLine = (1.0 - smoothstep(0.0, 0.2, abs(fract(slabAxis / 4.2) - 0.5) * 4.2)) * crossMask;
    float crossEdge = max(1.0 - smoothstep(0.0, 0.52, abs(abs(p.x) - 4.7)), 1.0 - smoothstep(0.0, 0.52, abs(abs(p.y) - 4.7))) * crossMask;
    float goldMask = clamp(r1 * 0.85 + r2 * 0.78 + r3 * 0.72 + tick1 * 0.65 + tick2 * 0.58 + crossEdge * 0.92 + slabLine * 0.22, 0.0, 1.0);
    col = mix(col, vec3(0.042, 0.068, 0.145), crossMask * 0.62);
    col = mix(col, uSecondaryColor, goldMask * 0.82);
    allowGlow = max(stars * 0.72, goldMask * 0.48);
  } else if (uGroundStyle < 10.5) {
    // 10: 雷罚神庭 — Royal Violet-Slate Divine Court & Glowing Thunder Conduits
    float octD = max(abs(p.x) * 0.7071 + abs(p.y) * 0.7071, max(abs(p.x), abs(p.y)));
    vec2 gTile = abs(fract(p / 7.5) - 0.5);
    float tileLine = 1.0 - smoothstep(0.0, 0.036, min(0.5 - gTile.x, 0.5 - gTile.y));
    float sectorAng = mod(ang + 3.14159265 + 0.39269908, 0.78539816) - 0.39269908;
    float perp = abs(sin(sectorAng)) * dist;
    float arcWave = sin(dist * 0.55 - uTime * 7.0 + fbm(p * 0.14) * 5.0) * 0.65;
    float conduit = (1.0 - smoothstep(0.0, 0.85, abs(perp + arcWave * 0.55))) * smoothstep(20.0, 24.0, dist) * (1.0 - smoothstep(106.0, 114.0, dist));
    float ringGold = (1.0 - smoothstep(0.0, 0.55, abs(octD - 26.0))) + (1.0 - smoothstep(0.0, 0.68, abs(octD - 78.0)));
    float n = fbm(p * 0.06);
    col = uBaseColor * (0.88 + 0.35 * n);
    col = mix(col, uAccentColor, clamp(tileLine * 0.28 + ringGold * 0.72, 0.0, 0.84));
    col = mix(col, mix(uSecondaryColor, vec3(0.95, 0.88, 1.0), 0.38), conduit * 0.82);
    allowGlow = conduit * 0.8;
  } else {
    // 11: 太初鸿蒙 — Balanced Dark-Slate / Muted-Bronze / Gold Primordial Yin-Yang Nebula Spiral
    float spiral = sin(ang * 2.0 + log(dist + 8.0) * 3.8 - uTime * 0.18);
    float n = fbm(p * 0.042 + vec2(cos(uTime * 0.04), sin(uTime * 0.04)));
    float yinYang = smoothstep(-0.36, 0.36, spiral + (n - 0.5) * 0.72);
    vec3 darkVoid = vec3(0.14, 0.14, 0.20);
    vec3 mistGold = vec3(0.42, 0.38, 0.32);
    col = mix(darkVoid, mistGold, yinYang * 0.82);
    float goldBand = (1.0 - smoothstep(0.0, 0.14, abs(spiral + (n - 0.5) * 0.55))) * smoothstep(10.0, 22.0, dist);
    float rings = (1.0 - smoothstep(0.0, 0.48, abs(dist - 24.0)))
                + (1.0 - smoothstep(0.0, 0.58, abs(dist - 62.0)))
                + (1.0 - smoothstep(0.0, 0.68, abs(dist - 102.0)));
    col = mix(col, uSecondaryColor * 0.92, clamp(goldBand * 0.68 + rings * 0.72, 0.0, 0.85));
    allowGlow = max(goldBand * 0.45, rings * 0.38);
  }

  // Subtle combat ground calm so high-contrast VFX read effortlessly across all 12 realms
  if (uCombatCalm > 0.01) {
    col = mix(col, mix(uBaseColor, col, 0.72), uCombatCalm * 0.56);
    allowGlow *= (1.0 - 0.30 * uCombatCalm);
  }

  // Dynamic fading ink splatters left by slain monsters and sword cleaves
  vec2 inkUv = p / (uArenaRadius * 2.25) + 0.5;
  vec4 splat = texture2D(uInkMap, clamp(inkUv, 0.0, 1.0));
  col = mix(col, splat.rgb, splat.a * 0.58);

  // Near-camera carved flagstone joints, weathered grain & subtle relief (reduced on water/starfield styles)
  float stoneWeight = 0.0;
  if (uGroundStyle < 0.5) stoneWeight = 0.72;
  else if (uGroundStyle > 1.5 && uGroundStyle < 2.5) stoneWeight = 0.58;
  else if (uGroundStyle > 2.5 && uGroundStyle < 3.5) stoneWeight = 0.34;
  else if (uGroundStyle > 4.5 && uGroundStyle < 5.5) stoneWeight = 0.32;
  else if (uGroundStyle > 7.5 && uGroundStyle < 8.5) stoneWeight = 0.48;
  else if (uGroundStyle > 9.5 && uGroundStyle < 10.5) stoneWeight = 0.42;
  if (stoneWeight > 0.01) {
    float row = floor(p.y / 3.6);
    vec2 sp = vec2(p.x + mod(row, 2.0) * 2.4, p.y);
    vec2 cellId = floor(vec2(sp.x / 4.8, sp.y / 3.6));
    vec2 tileUv = fract(vec2(sp.x / 4.8, sp.y / 3.6));
    float seamD = min(min(tileUv.x, 1.0 - tileUv.x) * 4.8, min(tileUv.y, 1.0 - tileUv.y) * 3.6);
    float chisel = (vnoise(p * 1.9 + 5.7) - 0.5) * 0.07;
    float groove = (1.0 - smoothstep(0.02, 0.14, seamD + chisel)) * stoneWeight;
    float bevel = (1.0 - smoothstep(0.10, 0.28, seamD)) * (1.0 - groove) * stoneWeight;
    float tileVar = (hash21(cellId + 3.1) - 0.5) * 0.055 * stoneWeight;
    float microSpec = (vnoise(p * 5.2) - 0.5) * 0.032 * stoneWeight;
    float mossBit = smoothstep(0.68, 0.90, fbm(p * 0.35 + 14.2)) * groove * 0.55;
    float baseLum = dot(col, vec3(0.299, 0.587, 0.114));
    col *= (1.0 + tileVar + microSpec - bevel * 0.07);
    col = mix(col, col * (baseLum > 0.25 ? 0.72 : 0.56), groove * 0.55);
    col = mix(col, vec3(0.20, 0.28, 0.21), mossBit * (uGroundStyle < 0.5 ? 0.55 : 0.18));
  }

  // 12-light GPU dynamic skill point illumination across terrain
  vec3 dynLight = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float rad = uLightPos[i].w;
    if (rad > 0.01) {
      vec3 toL = uLightPos[i].xyz - vWorldPos;
      float d2 = dot(toL, toL);
      float invR = 1.0 / rad;
      float att = clamp(1.0 - d2 * invR * invR, 0.0, 1.0);
      att = att * att * (1.0 / (1.0 + d2 * 0.065));
      dynLight += uLightCol[i] * att;
    }
  }
  float gLum = dot(col, vec3(0.299, 0.587, 0.114));
  float lightLuma = dot(dynLight, vec3(0.299, 0.587, 0.114));
  if (lightLuma > 0.002) {
    // Dark arenas receive vivid chromatic localized glow without washing out deep navy/basalt shadows
    float darkFactor = clamp(1.0 - smoothstep(0.14, 0.52, gLum), 0.0, 1.0);
    vec3 lTint = dynLight / max(0.22, lightLuma);
    float compressed = lightLuma / (1.0 + lightLuma * 1.35);
    vec3 darkBounce = lTint * min(0.32, compressed * 0.52);
    vec3 paperBounce = (col * mix(vec3(1.0), lTint, 0.55) - col) * min(0.62, lightLuma * 0.45) + lTint * min(0.06, compressed * 0.09);
    col = clamp(col + mix(paperBounce, darkBounce, darkFactor), vec3(0.0), vec3(0.92));
  }

  // Subtle radial combat focus vignette to anchor action around the grand continent
  float edgeFocus = smoothstep(uArenaRadius * 0.45, uArenaRadius, dist) * 0.14;
  col *= (1.0 - edgeFocus);

  // Shaped outer shoreline matching TS getLandRadiusAtAngle() 1:1 (including southeast coastal bay!)
  float baseRim = landRimLimit(ang, uRimStyle, uArenaRadius, uHasBay);
  float rimNoise = (fbm(p * 0.062 + vec2(3.1, 7.4)) - 0.5) * (uRimStyle > 1.5 ? 2.6 : 6.4);
  float shoreR = baseRim + rimNoise;
  float shoreBand = smoothstep(shoreR - 18.0, shoreR - 2.0, dist);
  float surfRim = (1.0 - smoothstep(0.0, 2.2, abs(dist - (shoreR - 1.4)))) * (0.55 + 0.45 * sin(uTime * 2.2 + ang * 18.0));
  vec3 shoreStone = mix(uBaseColor * 0.72, uAccentColor * 0.85, 0.45);
  col = mix(col, shoreStone, shoreBand * 0.58);
  col = mix(col, vec3(0.86, 0.90, 0.89), surfRim * 0.36);

  float alpha = 1.0 - smoothstep(shoreR - 3.6, shoreR + 2.2, dist);
  if (alpha < 0.02) discard;

  // Atmospheric edge mist blending into the coastal horizon
  col = mix(col, uFogColor, smoothstep(shoreR - 28.0, shoreR + 4.0, dist) * 0.38);
  // Keep matte surfaces strictly below 1.00 Bloom threshold so only HDR skill cores glow
  col = min(col, vec3(mix(0.84, 0.94, max(allowGlow, min(1.0, lightLuma * 0.4)))));

  gl_FragColor = vec4(col, alpha);
}
`;

export const CLOUD_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
uniform float uTime;
uniform float uDrift;
${NOISE_GLSL}
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float billow = fbm(wp.xz * 0.012 + vec2(uTime * uDrift * 0.03, uTime * uDrift * 0.018));
  wp.y += billow * 4.2 - 1.4;
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDrift;
uniform float uOpacity;
uniform float uArenaRadius;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec2 vUv;
varying vec3 vWorldPos;
${NOISE_GLSL}
void main() {
  vec2 q = vWorldPos.xz * 0.012 + vec2(uTime * uDrift * 0.04, -uTime * uDrift * 0.022);
  float n1 = fbm(q);
  float n2 = fbm(q * 1.9 + vec2(n1 * 1.4, uTime * 0.02));
  float mist = smoothstep(0.28, 0.82, n2);
  vec3 col = mix(uColorB, uColorA, mist);
  float r = length(vWorldPos.xz);
  float innerClear = smoothstep(uArenaRadius * 0.92, uArenaRadius * 1.25, r);
  float edgeFade = 1.0 - smoothstep(640.0, 1020.0, r);
  float alpha = mist * uOpacity * innerClear * edgeFade;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(min(col, vec3(0.79)), alpha);
}
`;

export const MOUNTAIN_VERT = /* glsl */ `
varying vec2 vUv;
varying float vHeight;
void main() {
  vUv = uv;
  vHeight = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const MOUNTAIN_FRAG = /* glsl */ `
uniform vec3 uInkColor;
uniform vec3 uMistColor;
uniform float uOpacity;
uniform float uSeed;
varying vec2 vUv;
varying float vHeight;
${NOISE_GLSL}
void main() {
  // Multi-octave ridge silhouette for Mi-Fu style misty peaks
  float x = vUv.x * 5.2 + uSeed;
  float ridge = fbm(vec2(x, uSeed * 0.7)) * 0.58 + fbm(vec2(x * 2.3, uSeed)) * 0.24 + 0.14;
  float edge = 1.0 - smoothstep(ridge - 0.05, ridge + 0.02, vUv.y);
  if (edge < 0.02) discard;

  float baseMist = smoothstep(0.0, ridge * 0.82, vUv.y);
  float inkTex = fbm(vec2(vUv.x * 16.0, vUv.y * 6.0));
  vec3 col = mix(uMistColor, uInkColor, clamp(baseMist * 0.88 + inkTex * 0.18, 0.0, 1.0));
  float fadeEnds = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
  gl_FragColor = vec4(min(col, vec3(0.78)), edge * uOpacity * fadeEnds * smoothstep(0.0, 0.28, vUv.y));
}
`;

export const IMMORTAL_VERT = /* glsl */ `
uniform float uTime;
uniform float uMoveAmt;
uniform float uBossRecoilX;
uniform float uFormTier;
uniform float uActionBlend;
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec3 pos = position;
  // Subtle billowing robe sway stronger near upper/outer edges while feet stay anchored at y=0
  float swayMask = smoothstep(0.08, 0.9, vUv.y);
  float runLean = uMoveAmt * (1.0 - uActionBlend * 0.5) * 0.14 * swayMask;
  float waveFreq = 2.6 + uMoveAmt * 3.8 + uActionBlend * 1.4;
  pos.x += sin(uTime * waveFreq + vUv.y * 4.5) * (0.045 + uMoveAmt * 0.095 + uFormTier * 0.008) * swayMask + runLean;
  pos.x += uBossRecoilX * swayMask * 0.14;
  pos.y += abs(sin(uTime * 6.4)) * 0.04 * uMoveAmt * (1.0 - uActionBlend * 0.6);
  pos.z += cos(uTime * 2.1 + vUv.x * 3.0) * 0.03 * swayMask;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const IMMORTAL_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uMapPrev;
uniform sampler2D uActionMap;
uniform float uActionBlend;
uniform float uTierBlend;
uniform float uTime;
uniform float uHitFlash;
uniform float uMeditate;
uniform vec3 uAuraColor;
uniform vec3 uEnvTint;
uniform float uEnvMix;
uniform float uDemonSilhouette;
uniform float uFormTier;
uniform vec3 uSchoolColor;
uniform float uLevelBurst;
uniform float uSwordIntent;
uniform vec4 uLightPos[12];
uniform vec3 uLightCol[12];
varying vec2 vUv;
varying vec3 vWorldPos;
${NOISE_GLSL}

vec4 blendPremul(vec4 a, vec4 b, float t) {
  float outA = mix(a.a, b.a, t);
  if (outA < 0.001) return vec4(0.0);
  vec3 pm = mix(a.rgb * a.a, b.rgb * b.a, t);
  return vec4(pm / max(0.001, outA), outA);
}

vec4 sampleImmortal(vec2 uv) {
  vec4 tierTex;
  if (uTierBlend <= 0.001) tierTex = texture2D(uMapPrev, uv);
  else if (uTierBlend >= 0.999) tierTex = texture2D(uMap, uv);
  else tierTex = blendPremul(texture2D(uMapPrev, uv), texture2D(uMap, uv), uTierBlend);
  if (uActionBlend <= 0.001) return tierTex;
  vec4 actTex = texture2D(uActionMap, uv);
  if (uActionBlend >= 0.999) return actTex;
  return blendPremul(tierTex, actTex, uActionBlend);
}

vec3 evalDynamicRim(vec3 worldPos, float alphaRim) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float rad = uLightPos[i].w;
    if (rad > 0.01) {
      vec3 toL = uLightPos[i].xyz - worldPos;
      float d2 = dot(toL, toL);
      float invR = 1.0 / rad;
      float att = clamp(1.0 - d2 * invR * invR, 0.0, 1.0);
      att = att * att * (1.0 / (1.0 + d2 * 0.08));
      acc += uLightCol[i] * att;
    }
  }
  return min(acc, vec3(1.1)) * (0.14 + 0.42 * alphaRim);
}

void main() {
  // Fast path: keep all 14 Bosses and un-evolved Tier-0 idle sprite crisp while adding dynamic light bounce
  if (uFormTier < 0.01 && uLevelBurst < 0.01 && uTierBlend < 0.001 && uActionBlend < 0.001) {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.02) discard;
    vec3 col = mix(tex.rgb, tex.rgb * uEnvTint, uEnvMix);
    if (uDemonSilhouette > 0.01) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowCol = mix(vec3(0.06, 0.05, 0.09), vec3(0.28, 0.24, 0.36), lum * 0.55);
      col = mix(col, shadowCol, uDemonSilhouette);
    }
    float edge = (1.0 - smoothstep(0.08, 0.55, tex.a)) * uMeditate;
    col = mix(col, uAuraColor * 1.02, edge * 0.45);
    col += evalDynamicRim(vWorldPos, 1.0 - smoothstep(0.18, 0.86, tex.a)) * 0.42;
    col = mix(col, col * vec3(1.26, 0.86, 0.78) + vec3(0.10, 0.03, 0.02), uHitFlash * 0.6);
    gl_FragColor = vec4(min(col, vec3(1.08)), tex.a);
    return;
  }

  vec4 tex = sampleImmortal(vUv);
  float rIn = 0.010 + 0.003 * uFormTier + 0.005 * uLevelBurst;
  float rOut = rIn * 1.85;
  float aN = sampleImmortal(clamp(vUv + vec2(0.0, rIn), 0.0, 1.0)).a;
  float aS = sampleImmortal(clamp(vUv - vec2(0.0, rIn), 0.0, 1.0)).a;
  float aE = sampleImmortal(clamp(vUv + vec2(rIn, 0.0), 0.0, 1.0)).a;
  float aW = sampleImmortal(clamp(vUv - vec2(rIn, 0.0), 0.0, 1.0)).a;
  float nearA = max(max(aN, aS), max(aE, aW));

  float d1 = sampleImmortal(clamp(vUv + vec2(rOut, rOut) * 0.72, 0.0, 1.0)).a;
  float d2 = sampleImmortal(clamp(vUv + vec2(-rOut, rOut) * 0.72, 0.0, 1.0)).a;
  float d3 = sampleImmortal(clamp(vUv + vec2(rOut, -rOut) * 0.72, 0.0, 1.0)).a;
  float d4 = sampleImmortal(clamp(vUv + vec2(-rOut, -rOut) * 0.72, 0.0, 1.0)).a;
  float farA = max(max(max(d1, d2), max(d3, d4)), nearA);

  if (tex.a < 0.02 && farA < 0.04) discard;

  float flame = fbm(vec2(vUv.x * 10.0, vUv.y * 12.0 - uTime * 3.1));
  vec3 goldCol = vec3(1.18, 0.94, 0.44);
  vec3 sDir = normalize(max(uSchoolColor, vec3(0.04)));
  vec3 vividSchool = clamp(mix(sDir * 1.18, uSchoolColor * 1.32, 0.2), vec3(0.0), vec3(1.20));
  vec3 spiritCol = mix(vividSchool, goldCol, clamp(0.18 + uFormTier * 0.08 + uLevelBurst * 0.42, 0.0, 0.72));

  float t2 = clamp(uFormTier - 1.0, 0.0, 1.0);
  float t3 = clamp(uFormTier - 2.0, 0.0, 1.0);
  float t4 = clamp(uFormTier - 3.0, 0.0, 1.0);

  if (tex.a < 0.04) {
    float auraStrength = clamp(uFormTier * 0.22 + uLevelBurst * 0.85 + uMeditate * 0.22 + uSwordIntent * 0.16 + uActionBlend * 0.18, 0.0, 1.0);
    float upMask = smoothstep(0.04, 0.20, vUv.y);
    float flameEdge = smoothstep(0.16, 0.82, flame * 0.88 + nearA * 0.56);
    float rimCore = smoothstep(0.12, 0.72, nearA) * (0.68 + 0.32 * flameEdge);
    float softGlow = smoothstep(0.06, 0.56, farA) * (1.0 - rimCore * 0.58);
    vec3 rimCol = mix(vividSchool * 0.72, spiritCol, smoothstep(0.08, 0.65, rimCore));
    float alpha = clamp((softGlow * 0.34 + rimCore * 0.82) * auraStrength * upMask, 0.0, 0.88);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(min(rimCol, vec3(1.20)), alpha);
    return;
  }

  vec3 rawRgb = tex.rgb;
  float lum = dot(rawRgb, vec3(0.299, 0.587, 0.114));

  // Vivid 4-School luminance-preserving hue remap strictly on celadon/teal robes, ribbons, clouds & swords
  float maxGB = max(rawRgb.g, rawRgb.b);
  float jadeExcess = maxGB - rawRgb.r;
  float notNeutralOrGold = smoothstep(0.08, 0.24, jadeExcess / max(0.04, maxGB));
  float jadeMask = smoothstep(0.012, 0.072, jadeExcess) * smoothstep(0.025, 0.88, lum) * notNeutralOrGold;
  float sLum = max(0.30, dot(sDir, vec3(0.299, 0.587, 0.114)));
  vec3 schoolDyed = clamp(sDir * (lum / sLum) * 1.12, vec3(0.0), vec3(1.18));
  schoolDyed = mix(schoolDyed, vec3(1.12, 0.96, 0.58), smoothstep(0.62, 0.92, lum) * 0.25);
  float dyeWeight = jadeMask * max(smoothstep(0.20, 0.85, uFormTier), uActionBlend * 0.88) * 0.96;
  vec3 baseRgb = mix(rawRgb, schoolDyed, dyeWeight);

  vec3 col = mix(baseRgb, baseRgb * uEnvTint, uEnvMix);

  // Subtle sword & jade-panel elemental pulse (gentle so sumi-ink detail always shines)
  float pulseWave = 0.62 + 0.38 * sin(uTime * 3.8 + vUv.y * 10.0);
  col += vividSchool * jadeMask * (0.10 + 0.10 * t2 + 0.12 * t4 + 0.28 * uLevelBurst + 0.12 * uActionBlend) * pulseWave;

  // Tier 3+: Sweeping celestial sheen across evolved garments
  if (t3 > 0.01) {
    float sweepY = fract(uTime * 0.34);
    float sweep = (1.0 - smoothstep(0.0, 0.11, abs(vUv.y - sweepY))) * smoothstep(0.14, 0.65, lum);
    col += mix(vividSchool, goldCol, 0.52) * sweep * t3 * 0.28;
  }

  // Tier 4: Twinkling gold starlight flecks woven across the imperial dragon-star coat
  if (t4 > 0.01) {
    vec2 sg = vUv * 26.0;
    vec2 sid = floor(sg);
    vec2 sf = fract(sg) - 0.5;
    float sh = hash21(sid + 9.3);
    float twinkle = step(0.86, sh) * (0.45 + 0.55 * sin(uTime * 5.0 + sh * 41.0));
    float speck = (1.0 - smoothstep(0.03, 0.18, length(sf))) * twinkle * smoothstep(0.08, 0.55, lum);
    col += vec3(1.20, 1.08, 0.68) * speck * t4 * 0.72;
  }

  // Crisp elemental inner rim + dynamic skill bounce lighting
  float innerRim = (1.0 - smoothstep(0.08, 0.56, tex.a));
  float rimFactor = clamp(uMeditate * 0.40 + uFormTier * 0.12 + uLevelBurst * 0.58, 0.0, 0.90);
  col = mix(col, spiritCol, innerRim * rimFactor);
  col += evalDynamicRim(vWorldPos, innerRim) * 0.38;

  float morphFlash = sin(uTierBlend * 3.14159265) * 0.52;
  if (morphFlash > 0.01) {
    col += mix(vividSchool, goldCol, 0.62) * morphFlash * (0.35 + 0.65 * smoothstep(0.1, 0.7, lum));
  }
  if (uLevelBurst > 0.01) {
    float burstWave = (1.0 - smoothstep(0.0, 0.26, abs(vUv.y - clamp(1.0 - uLevelBurst, 0.0, 1.0))));
    col += mix(goldCol, vec3(1.18, 1.12, 0.86), 0.35) * (uLevelBurst * 0.16 + burstWave * uLevelBurst * 0.26) * smoothstep(0.16, 0.70, lum);
  }

  // Preserves ink linework on hit (never flat chalk white)
  col = mix(col, col * vec3(1.26, 0.86, 0.78) + vec3(0.10, 0.03, 0.02), uHitFlash * 0.6);
  gl_FragColor = vec4(min(col, vec3(1.22)), tex.a);
}
`;

/**
 * Instanced bottom-anchored Camera-Aligned Billboard for monsters with:
 * - archetype-specific procedural gaits (wing flap, gallop/pounce, scythe whip, heavy stomp, hop)
 * - 2.5D directional dynamic light rim bounce from 12 skill lights
 * - crisp UV slash-split bisection deaths & Perlin ink dissolve
 */
export const MONSTER_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aState; // x: hpRatio, y: hitFlash, z: dissolve, w: scale
attribute vec4 aExtra; // x: seed, y: facing (-1/+1), z: thunderMarks, w: burnFlag
attribute vec3 aDeathColor;
attribute float aHitTilt;
attribute vec2 aAnim; // x: 0=gait, 1=telegraph crouch, 2=lunge stretch; y: bisect angle (-10 = none)

uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform float uTime;
uniform float uArchetype;

varying vec2 vUv;
varying vec2 vScreenUv;
varying vec4 vState;
varying vec4 vExtra;
varying vec3 vDeathColor;
varying vec2 vAnim;
varying vec3 vWorldPos;

void main() {
  vScreenUv = uv;
  vUv = vec2(aExtra.y < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vState = aState;
  vExtra = aExtra;
  vDeathColor = aDeathColor;
  vAnim = aAnim;

  float scale = aState.w;
  float hf = clamp(aState.y, 0.0, 1.0);
  float seed = aExtra.x;
  float facing = aExtra.y;
  float impactWave = sin(hf * 3.14159265);
  float squashX = 1.0 + impactWave * 0.19;
  float squashY = 1.0 - impactWave * 0.13;
  float upperMask = smoothstep(0.05, 1.0, uv.y);
  float recoil = aHitTilt * hf * upperMask * 0.36 * scale;
  float shudder = sin(uTime * 74.0 + seed * 17.0) * smoothstep(0.35, 1.0, hf) * 0.045 * scale;

  float alive = 1.0 - smoothstep(0.0, 0.25, aState.z);
  float idleDamp = (1.0 - hf * 0.85) * alive;
  float lx = position.x * scale * squashX;
  float ly = position.y * scale * squashY;

  float ph = uTime * 6.0 + seed * 11.7;
  float bob = 0.0;
  float sway = 0.0;

  if (uArchetype < 0.5) {
    // 0: crow — high-frequency wing-beat vertical fold on outer edges
    float wingMask = smoothstep(0.14, 0.50, abs(position.x));
    float flap = sin(uTime * 13.5 + seed * 9.0);
    ly += flap * 0.16 * wingMask * scale * idleDamp;
    bob = cos(uTime * 6.8 + seed * 9.0) * 0.07 * scale * idleDamp;
  } else if (uArchetype < 1.5) {
    // 1: wolf / lunge_wolf — bounding gallop stride + crouch telegraph / lunge stretch
    float stride = sin(ph * 1.45);
    bob = abs(stride) * 0.11 * scale * idleDamp;
    sway = cos(ph * 1.45) * 0.065 * upperMask * facing * scale * idleDamp;
    lx *= 1.0 + stride * 0.065 * idleDamp;
    if (aAnim.x > 0.5 && aAnim.x < 1.5) {
      ly *= 0.78;
      lx *= 1.18;
      sway -= facing * 0.12 * upperMask * scale;
      shudder += sin(uTime * 55.0 + seed * 13.0) * 0.032 * scale;
    } else if (aAnim.x >= 1.5) {
      lx *= 1.24;
      ly *= 0.88;
      sway += facing * 0.22 * upperMask * scale;
    }
  } else if (uArchetype < 2.5 || uArchetype > 7.5) {
    // 2: golem, 8: bronze, 9: warden — heavy alternating stomp compression & shoulder rock
    float stomp = sin(ph * 0.62);
    float impact = max(0.0, -abs(stomp) + 0.28);
    bob = abs(stomp) * 0.07 * scale * idleDamp;
    sway = stomp * 0.065 * upperMask * scale * idleDamp;
    ly *= 1.0 - impact * 0.09 * idleDamp;
    lx *= 1.0 + impact * 0.06 * idleDamp;
  } else if (uArchetype > 4.5 && uArchetype < 6.5) {
    // 5: sword_wraith, 6: bamboo_mantis — swift scythe/sword slash whip
    float whip = sin(ph * 1.32);
    sway = (whip * 0.14 + max(0.0, whip) * 0.09) * upperMask * facing * scale * idleDamp;
    bob = abs(sin(ph * 0.66)) * 0.08 * scale * idleDamp;
    if (aAnim.x > 0.5 && aAnim.x < 1.5) {
      ly *= 0.84;
      sway -= facing * 0.16 * upperMask * scale;
    } else if (aAnim.x >= 1.5) {
      sway += facing * 0.28 * upperMask * scale;
      lx *= 1.16;
    }
  } else if (uArchetype > 3.5 && uArchetype < 4.5) {
    // 4: ember_imp — jittery energetic hop
    bob = abs(sin(ph * 1.6)) * 0.12 * scale * idleDamp;
    sway = sin(ph * 2.2) * 0.07 * upperMask * scale * idleDamp;
  } else if (uArchetype > 6.5 && uArchetype < 7.5) {
    // 7: frost_toad — belly swell & spring hop
    float hop = sin(ph * 1.15);
    float crouch = max(0.0, -hop);
    ly *= 1.0 - crouch * 0.14 * idleDamp;
    lx *= 1.0 + crouch * 0.12 * idleDamp;
    bob = max(0.0, hop) * 0.14 * scale * idleDamp;
  } else {
    // 3: fox (ink_archer) — floating graceful undulation
    bob = sin(ph * 0.8) * 0.06 * scale * idleDamp;
    sway = sin(ph * 0.9 + uv.y * 2.8) * 0.06 * upperMask * scale * idleDamp;
  }

  vec3 worldPos = aOffset
    + uCameraRight * (lx + sway + recoil + shudder)
    + uCameraUp * (ly + bob);
  vWorldPos = worldPos;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const MONSTER_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform vec3 uEnvTint;
uniform float uEnvMix;
uniform float uDarkMode;
uniform vec3 uCameraRight;
uniform vec4 uLightPos[12];
uniform vec3 uLightCol[12];
varying vec2 vUv;
varying vec2 vScreenUv;
varying vec4 vState;
varying vec4 vExtra;
varying vec3 vDeathColor;
varying vec2 vAnim;
varying vec3 vWorldPos;
${NOISE_GLSL}

void main() {
  float dissolve = vState.z;
  float seed = vExtra.x;
  vec2 sampleUv = vUv;
  float slashCutGlow = 0.0;

  // One-stroke bisection UV slash-split death (一刀两断)
  if (dissolve > 0.001 && vAnim.y > -9.0) {
    float ang = vAnim.y;
    vec2 cutN = vec2(-sin(ang), cos(ang));
    vec2 cutT = vec2(cos(ang), sin(ang));
    vec2 cp = vScreenUv - 0.5;
    float sideDist = dot(cp, cutN);
    float sideSign = sideDist >= 0.0 ? 1.0 : -1.0;
    float slideAmt = smoothstep(0.0, 0.52, dissolve) * 0.24;
    float gapAmt = smoothstep(0.0, 0.36, dissolve) * 0.065;
    if (abs(sideDist) < gapAmt * 0.45) discard;
    vec2 shiftedScreen = vScreenUv - cutT * (sideSign * slideAmt) - cutN * (sideSign * gapAmt * 0.55);
    if (shiftedScreen.x < 0.0 || shiftedScreen.x > 1.0 || shiftedScreen.y < 0.0 || shiftedScreen.y > 1.0) discard;
    sampleUv = vec2(vExtra.y < 0.0 ? 1.0 - shiftedScreen.x : shiftedScreen.x, shiftedScreen.y);
    float edgeDist = abs(dot(shiftedScreen - 0.5, cutN));
    slashCutGlow = (1.0 - smoothstep(0.0, 0.065, edgeDist)) * (1.0 - smoothstep(0.45, 0.95, dissolve));
  }

  vec4 tex = texture2D(uMap, sampleUv);
  if (tex.a < 0.03) discard;

  float hpRatio = clamp(vState.x, 0.0, 1.0);
  float hitFlash = vState.y;
  float marks = vExtra.z;
  float burn = vExtra.w;

  // Harmonize monster ink tones with storm/night lighting so stone golems don't read as pale gravel
  vec3 col = mix(tex.rgb, tex.rgb * uEnvTint, uEnvMix);
  if (uDarkMode > 0.01) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 cooled = vec3(lum * 0.34, lum * 0.39, lum * 0.44);
    col = mix(col, cooled, 0.78 * uDarkMode);
  }

  // Subtle ink cracks deepening when injured
  if (hpRatio < 0.65) {
    float crackN = abs(vnoise(sampleUv * 12.0 + seed * 7.0) - 0.5);
    float crack = (1.0 - smoothstep(0.0, 0.06, crackN)) * (1.0 - hpRatio / 0.65);
    col = mix(col, vec3(0.02, 0.02, 0.03), crack * 0.75);
    col += vec3(0.22, 0.10, 0.07) * crack * 0.3;
  }

  // Thunder mark muted indigo-gold pulse
  if (marks > 0.5) {
    float pulse = 0.5 + 0.5 * sin(uTime * 10.0 + seed);
    col = mix(col, vec3(0.54, 0.48, 0.78), min(1.0, marks * 0.22) * (0.35 + pulse * 0.25));
  }

  // Preserve deep ink linework so burn/hit/dissolve never flatten sprites into opaque cutouts
  float rawLum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  float inkPreserve = smoothstep(0.05, 0.42, rawLum);
  float alphaRim = 1.0 - smoothstep(0.22, 0.92, tex.a);

  // 2.5D Directional Skill Rim Lighting (left/right facing weight via uCameraRight)
  float sideCoord = (vScreenUv.x - 0.5) * 2.0;
  vec3 rimAccum = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float rad = uLightPos[i].w;
    if (rad > 0.01) {
      vec3 toL = uLightPos[i].xyz - vWorldPos;
      float d2 = dot(toL, toL);
      float invR = 1.0 / rad;
      float att = clamp(1.0 - d2 * invR * invR, 0.0, 1.0);
      att = att * att * (1.0 / (1.0 + d2 * 0.08));
      float sideBias = clamp(dot(normalize(toL + vec3(0.0001)), uCameraRight) * sideCoord * 0.75 + 0.55, 0.22, 1.0);
      rimAccum += uLightCol[i] * att * sideBias;
    }
  }
  col += min(rimAccum, vec3(1.15)) * (0.14 + 0.62 * alphaRim + 0.16 * inkPreserve) * 0.52;

  // Burning cinnabar ember rim
  if (burn > 0.01) {
    float bAmt = 0.62 * clamp(burn, 0.0, 1.0);
    col = mix(
      col,
      col * vec3(1.28, 0.72, 0.56) + vec3(0.24, 0.06, 0.01) * (0.4 + 0.6 * alphaRim),
      bAmt * (0.42 + 0.58 * (inkPreserve * 0.45 + alphaRim * 0.55))
    );
  }

  // High-contrast ink-break hit flash (Xuan ivory burst -> cinnabar-gold decay, keeping ink lines dark)
  float hf = clamp(hitFlash, 0.0, 1.0);
  if (hf > 0.65) {
    float peak = smoothstep(0.65, 0.98, hf);
    vec3 ivoryBurst = mix(vec3(0.12, 0.11, 0.10), vec3(0.96, 0.93, 0.86), inkPreserve * 0.85 + alphaRim * 0.15);
    col = mix(col, ivoryBurst, peak * 0.82);
  } else {
    float ember = hf / 0.65;
    col = mix(
      col,
      col * vec3(1.32, 0.96, 0.82) + vec3(0.18, 0.09, 0.04) * (inkPreserve * 0.6 + alphaRim * 0.5),
      ember * 0.72
    );
  }

  float alpha = tex.a;
  if (dissolve > 0.001) {
    float n = fbm(sampleUv * 7.0 + vec2(seed * 4.3, seed * 2.1));
    float threshold = dissolve * 1.15;
    if (n < threshold - 0.14) discard;
    float rim = 1.0 - smoothstep(threshold - 0.11, threshold + 0.02, n);
    col = mix(col, vDeathColor * 0.78, rim * 0.72);
    if (slashCutGlow > 0.01) {
      vec3 cutCol = mix(vDeathColor * 1.12, vec3(1.18, 1.12, 0.86), slashCutGlow);
      col = mix(col, cutCol, clamp(slashCutGlow * 1.15, 0.0, 1.0));
    }
    alpha *= smoothstep(threshold - 0.14, threshold + 0.04, n) * (1.0 - dissolve * 0.52);
  }

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.18)), alpha);
}
`;

export const SHADOW_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute float aScale;
varying vec2 vUv;
void main() {
  vUv = uv;
  // Directional cast shadow elongated along (-0.28, -0.36) opposite key light
  vec2 local = vec2(position.x * 1.05, position.y * 0.88) + vec2(-0.22, -0.26);
  vec3 worldPos = vec3(aOffset.x + local.x * aScale, 0.03, aOffset.z + local.y * aScale * 0.88);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const SHADOW_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  // Tight contact AO directly under feet + softer directional ink-wash drop shadow
  float contact = 1.0 - smoothstep(0.08, 0.56, length((p - vec2(0.24, 0.28)) * vec2(1.05, 1.38)));
  float tail = 1.0 - smoothstep(0.14, 0.98, length(p * vec2(0.95, 1.12)));
  float alpha = clamp(contact * 0.54 + tail * 0.28, 0.0, 0.64);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(0.04, 0.05, 0.08, alpha);
}
`;

export const TAIJI_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const TAIJI_FRAG = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uIntent; // 0..1
uniform float uLayer;  // 0 = lower yin-yang, 1 = upper bagua ring
uniform float uStarry; // 0..1 周天星斗大阵二十八宿星轨模式
uniform vec3 uColor;
varying vec2 vUv;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);

  float ink = 0.0;
  vec3 col = uColor;

  if (uLayer < 0.5) {
    // Translucent sumi under-disc grounds the Taiji field cleanly on both light jade and dark magma floors
    float underWash = (1.0 - smoothstep(0.18, 0.99, r)) * 0.24;
    // Lower SDF Yin-Yang domain & radial sword-intent gauge arc
    float outerRing = 1.0 - smoothstep(0.0, 0.028, abs(r - 0.92));
    float innerRing = 1.0 - smoothstep(0.0, 0.024, abs(r - 0.60));
    float taijiR = 0.42;
    float rotAng = uTime * 0.55;
    mat2 rm = mat2(cos(rotAng), -sin(rotAng), sin(rotAng), cos(rotAng));
    vec2 tp = rm * p;
    float tr = length(tp);
    float sCurve = 0.0;
    if (tr < taijiR) {
      float halfC = (1.0 - smoothstep(0.0, 0.020, abs(length(tp - vec2(0.0, taijiR * 0.5)) - taijiR * 0.5))) * step(0.0, tp.x)
                  + (1.0 - smoothstep(0.0, 0.020, abs(length(tp - vec2(0.0, -taijiR * 0.5)) - taijiR * 0.5))) * step(tp.x, 0.0);
      float eye1 = 1.0 - smoothstep(0.045, 0.068, length(tp - vec2(0.0, taijiR * 0.5)));
      float eye2 = 1.0 - smoothstep(0.045, 0.068, length(tp - vec2(0.0, -taijiR * 0.5)));
      float sideFill = (1.0 - smoothstep(-0.02, 0.02, tp.x)) * 0.16;
      sCurve = halfC * 0.80 + eye1 * 0.92 + eye2 * 0.92 + sideFill;
    }
    float taijiRim = 1.0 - smoothstep(0.0, 0.024, abs(tr - taijiR));

    // Diegetic 0..100% sword intent arc around ring r=0.77 with dark sumi halo border
    float normAng = fract((ang + 3.14159265) / 6.2831853);
    float arcMask = step(normAng, uIntent);
    float arcHalo = 1.0 - smoothstep(0.028, 0.072, abs(r - 0.77));
    float arcBand = 1.0 - smoothstep(0.010, 0.046, abs(r - 0.77));
    float arcBg = arcBand * 0.20;
    float arcFg = arcBand * arcMask * (uIntent >= 0.99 ? 1.02 : 0.88);
    float strokeMask = clamp(outerRing * 0.56 + innerRing * 0.44 + taijiRim * 0.66 + sCurve * 0.82 + arcBg + arcFg, 0.0, 1.0);
    vec3 sumiBase = vec3(0.05, 0.08, 0.10);
    vec3 lineCol = mix(uColor * 0.88, vec3(0.88, 0.92, 0.82), arcFg * (uIntent >= 0.99 ? 0.34 : 0.16));
    col = mix(sumiBase, lineCol, smoothstep(0.18, 0.66, strokeMask));
    ink = max(underWash + arcHalo * 0.22, strokeMask * 0.92);

    // 《周天星斗大阵》 deep ink-indigo dome wash + 28-mansion constellations
    if (uStarry > 0.01) {
      float dome = (1.0 - smoothstep(0.18, 0.98, r)) * 0.60;
      float starAngle = ang + uTime * 0.16;
      float slot28 = abs(sin(starAngle * 14.0));
      float mansionDots = (1.0 - smoothstep(0.0, 0.022, abs(r - 0.84))) * smoothstep(0.92, 0.99, slot28);
      float midDots = (1.0 - smoothstep(0.0, 0.024, abs(r - 0.68))) * smoothstep(0.93, 0.995, abs(sin((starAngle + 0.18) * 7.0)));
      float orbits = (1.0 - smoothstep(0.0, 0.012, abs(r - 0.84))) * 0.58 + (1.0 - smoothstep(0.0, 0.012, abs(r - 0.68))) * 0.44 + (1.0 - smoothstep(0.0, 0.014, abs(r - 0.48))) * 0.36;
      float starLine = (1.0 - smoothstep(0.0, 0.014, abs(sin(starAngle * 3.5)))) * (1.0 - smoothstep(0.82, 0.90, r)) * smoothstep(0.42, 0.52, r);
      vec3 nightCol = mix(vec3(0.04, 0.08, 0.18), vec3(0.92, 0.74, 0.30), clamp(orbits * 0.54 + starLine * 0.76 + (mansionDots + midDots) * 1.25, 0.0, 1.0));
      col = mix(col, nightCol, uStarry);
      ink = max(ink, (dome + orbits * 0.52 + starLine * 0.44 + (mansionDots + midDots) * 1.2) * uStarry);
    }
  } else {
    // Upper floating Bagua trigram dashes with dark sumi halo so gold/cyan reads over white-jade & stone
    float ringBand = 1.0 - smoothstep(0.04, 0.095, abs(r - 0.82));
    float seg = floor((ang + 3.14159265) / (6.2831853 / 8.0));
    float localA = fract((ang + 3.14159265) / (6.2831853 / 8.0));
    float trigramMask = step(0.18, localA) * step(localA, 0.82);
    float bar1 = 1.0 - smoothstep(0.0, 0.018, abs(r - 0.88));
    float bar2 = (1.0 - smoothstep(0.0, 0.018, abs(r - 0.82))) * (mod(seg, 2.0) < 0.5 ? 1.0 : step(0.08, abs(localA - 0.5)));
    float bar3 = (1.0 - smoothstep(0.0, 0.018, abs(r - 0.76))) * (mod(seg, 3.0) < 0.5 ? 1.0 : step(0.08, abs(localA - 0.5)));
    float halo1 = 1.0 - smoothstep(0.012, 0.036, abs(r - 0.88));
    float halo2 = (1.0 - smoothstep(0.012, 0.036, abs(r - 0.82))) * (mod(seg, 2.0) < 0.5 ? 1.0 : step(0.05, abs(localA - 0.5)));
    float halo3 = (1.0 - smoothstep(0.012, 0.036, abs(r - 0.76))) * (mod(seg, 3.0) < 0.5 ? 1.0 : step(0.05, abs(localA - 0.5)));
    float bars = clamp((bar1 + bar2 + bar3) * trigramMask, 0.0, 1.0);
    float halos = clamp((halo1 + halo2 + halo3) * trigramMask, 0.0, 1.0);
    float extraStars = uStarry > 0.01
      ? (1.0 - smoothstep(0.0, 0.025, abs(r - 0.94))) * smoothstep(0.90, 0.99, abs(sin((ang - uTime * 0.25) * 6.0))) * 1.15
      : 0.0;
    ink = max(halos * 0.72 + ringBand * 0.14, bars * 0.94 + extraStars * uStarry);
    vec3 fgCol = mix(uColor * 0.90, vec3(0.94, 0.76, 0.30), uStarry * 0.68);
    col = mix(vec3(0.05, 0.07, 0.09), fgCol, clamp(bars * 1.15 + extraStars * uStarry, 0.0, 1.0));
  }

  float alpha = clamp(ink * uOpacity, 0.0, 0.96);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(min(col, vec3(1.04)), alpha);
}
`;

export const SLASH_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SLASH_FRAG = /* glsl */ `
uniform float uLife; // 1.0 fresh -> 0.0 faded
uniform float uArcSpan;
uniform float uIsFull;
uniform vec3 uColor;
uniform sampler2D uBrushTex;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);

  float halfSpan = max(0.08, uArcSpan * 0.5);
  float angNorm = clamp((ang + halfSpan) / (2.0 * halfSpan), 0.0, 1.0);
  float angMask = 1.0 - smoothstep(halfSpan - 0.28, halfSpan + 0.08, abs(ang));
  // Double-layer hand-painted calligraphic dry-brush sweep (飞白毛笔贴图 + 浓墨外鞘 + 炽亮剑芒)
  float thickness = mix(0.022, uIsFull > 0.5 ? 0.145 : 0.118, angMask * angMask) * (0.64 + 0.36 * uLife);
  float radCenter = 0.70 + (1.0 - uLife) * 0.22;
  float distToBlade = r - radCenter;
  float brushV = clamp((distToBlade / max(0.022, thickness * 1.55)) * 0.5 + 0.5, 0.0, 1.0);
  float brushTexA = texture2D(uBrushTex, vec2(angNorm, brushV)).a;
  float feibai = smoothstep(0.18, 0.84, brushTexA);
  float dryNoise = fbm(vec2(ang * 14.0, r * 24.0 + uLife * 2.8));
  float bristle = clamp(feibai * 1.12 + (dryNoise - 0.50) * 0.34, 0.0, 1.0);

  float outerSheath = (1.0 - smoothstep(thickness * 0.60, thickness * 1.38, abs(distToBlade))) * angMask * (0.28 + 0.72 * smoothstep(0.08, 0.54, brushTexA));
  float midBlade = (1.0 - smoothstep(thickness * 0.16, thickness * 0.86, abs(distToBlade))) * angMask * mix(0.24, 1.0, bristle);
  float trailOuter = (1.0 - smoothstep(0.0, thickness * 1.42, abs(r - (radCenter - 0.08)))) * angMask * 0.56 * feibai;
  float core = (1.0 - smoothstep(0.0, thickness * 0.16, abs(distToBlade))) * angMask * (0.48 + 0.52 * bristle);

  vec3 inkSheath = vec3(0.03, 0.05, 0.08);
  vec3 bladePigment = uIsFull > 0.5 ? vec3(0.92, 0.62, 0.14) : uColor * 0.96;
  vec3 coreCol = uIsFull > 0.5 ? vec3(1.16, 1.04, 0.68) : vec3(1.02, 1.14, 1.08);
  vec3 col = mix(inkSheath, bladePigment, clamp(midBlade * 1.24 + trailOuter * 0.48, 0.0, 1.0));
  col = mix(col, coreCol, core * (uIsFull > 0.5 ? 0.96 : 0.86));
  float alpha = clamp(max(outerSheath * 0.84, midBlade * 0.98 + trailOuter * 0.66) * smoothstep(0.0, 0.24, uLife), 0.0, 0.96);
  if (alpha < 0.015) discard;
  gl_FragColor = vec4(min(col, vec3(1.16)), alpha);
}
`;

export const HAZARD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress; // 0..1 warning -> strike / resonance charge
uniform float uTriggered;
uniform float uMotif; // 0=thunder, 1=spring, 2=bamboo, 3=stele, 4=frost_lotus, 5=fire_pool, 6=thunder_pond, 7=qimen
uniform vec3 uColor;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);
  float brushNoise = mix(0.76, 1.14, fbm(p * 7.0 + uTime * 0.12));

  float alpha = 0.0;
  vec3 col = uColor * 0.85;

  if (uMotif < 0.5) {
    // 0: Storm-ink warning seal with jagged rim & shrinking strike ring
    float jag = sin(ang * 14.0 + uTime * 6.0) * 0.02;
    float rimHalo = 1.0 - smoothstep(0.022, 0.068, abs(r - (0.90 + jag)));
    float rim = (1.0 - smoothstep(0.0, 0.036, abs(r - (0.90 + jag)))) * brushNoise;
    float growing = 1.0 - smoothstep(0.0, 0.026, abs(r - mix(0.16, 0.90, uProgress)));
    float runes = step(0.42, sin(ang * 8.0 + uTime * 1.4)) * (1.0 - smoothstep(0.0, 0.024, abs(r - 0.76)));
    float fill = (uTriggered > 0.5) ? (1.0 - smoothstep(0.0, 0.95, r)) * 0.42 : uProgress * 0.14 * (1.0 - r * 0.35);
    alpha = clamp(max(rimHalo * 0.62, rim * 0.80 + growing * 0.62 + runes * 0.46 + fill), 0.0, 0.84);
    vec3 baseCol = mix(vec3(0.07, 0.06, 0.11), uColor * 0.80, clamp(rim * 0.6 + growing * 0.5, 0.0, 1.0));
    col = mix(baseCol, vec3(0.90, 0.76, 0.44), runes * 0.62 + (uTriggered > 0.5 ? 0.30 : 0.0));
  } else if (uMotif < 1.5) {
    // 1: Taiji Spring — rippling celadon-jade water rings & twin qi droplets
    float waveA = 1.0 - smoothstep(0.0, 0.035, abs(r - fract(uTime * 0.28)));
    float waveB = 1.0 - smoothstep(0.0, 0.032, abs(r - fract(uTime * 0.28 + 0.5)));
    float outerHalo = 1.0 - smoothstep(0.020, 0.065, abs(r - 0.90));
    float outerRim = 1.0 - smoothstep(0.0, 0.034, abs(r - 0.90));
    float d1 = 1.0 - smoothstep(0.06, 0.14, length(p - vec2(cos(uTime * 1.3), sin(uTime * 1.3)) * 0.36));
    float d2 = 1.0 - smoothstep(0.06, 0.14, length(p - vec2(-cos(uTime * 1.3), -sin(uTime * 1.3)) * 0.36));
    float pool = (1.0 - smoothstep(0.0, 0.92, r)) * 0.28;
    alpha = clamp(max(outerHalo * 0.58, (waveA + waveB) * 0.46 + outerRim * 0.66 + (d1 + d2) * 0.72 + pool), 0.0, 0.82);
    vec3 back = mix(vec3(0.05, 0.11, 0.11), uColor * 0.84, clamp(waveA + waveB + outerRim * 0.85, 0.0, 1.0));
    col = mix(back, vec3(0.76, 0.92, 0.88), d1 * 0.5 + d2 * 0.5 + waveA * 0.2);
  } else if (uMotif < 2.5) {
    // 2: Bamboo Wind Vortex — 3-arm logarithmic spiral + swirling bamboo-leaf slivers
    float spiral = sin(ang * 3.0 - r * 11.0 + uTime * 3.2);
    float arms = smoothstep(0.36, 0.90, spiral) * (1.0 - smoothstep(0.65, 0.96, r)) * smoothstep(0.08, 0.26, r);
    float leafAng = ang + uTime * 2.1;
    float leaves = step(0.82, cos(leafAng * 5.0)) * (1.0 - smoothstep(0.0, 0.06, abs(r - (0.56 + 0.18 * sin(uTime * 1.8)))));
    float rim = (1.0 - smoothstep(0.0, 0.032, abs(r - 0.90))) * 0.56;
    float back = (1.0 - smoothstep(0.18, 0.95, r)) * 0.26;
    alpha = clamp(max(back, arms * 0.74 + leaves * 0.78 + rim), 0.0, 0.84);
    col = mix(vec3(0.05, 0.13, 0.10), vec3(0.56, 0.84, 0.68), clamp(arms * 0.65 + leaves * 0.82, 0.0, 1.0));
  } else if (uMotif < 3.5) {
    // 3: Sword Stele — octagonal carved border + central ancient sword silhouette + charge arc
    float octR = max(abs(p.x) + abs(p.y) * 0.414, max(abs(p.y) + abs(p.x) * 0.414, max(abs(p.x), abs(p.y)) * 1.08));
    float octRim = (1.0 - smoothstep(0.0, 0.036, abs(octR - 0.86))) * brushNoise;
    float octHalo = 1.0 - smoothstep(0.022, 0.068, abs(octR - 0.86));
    float blade = (1.0 - smoothstep(0.02, 0.075, abs(p.x))) * (1.0 - smoothstep(0.1, 0.56, abs(p.y)));
    float guard = (1.0 - smoothstep(0.02, 0.05, abs(p.y + 0.22))) * (1.0 - smoothstep(0.05, 0.26, abs(p.x)));
    float normAng = fract((ang + 3.14159265) / 6.2831853);
    float arc = step(normAng, uProgress) * (1.0 - smoothstep(0.0, 0.044, abs(r - 0.72)));
    float slab = (1.0 - smoothstep(0.0, 0.88, octR)) * 0.26;
    alpha = clamp(max(octHalo * 0.62, octRim * 0.76 + (blade + guard) * 0.82 + arc * 0.88 + slab), 0.0, 0.88);
    col = mix(vec3(0.10, 0.07, 0.04), vec3(0.88, 0.68, 0.28), clamp(arc * 0.82 + blade * 0.55 + guard * 0.6 + octRim * 0.4, 0.0, 1.0));
  } else if (uMotif < 4.5) {
    // 4: Frost Lotus — 6-petal crystalline ice lotus & frost veins
    float petalEdge = 0.52 + 0.34 * abs(cos(ang * 3.0));
    float petals = (1.0 - smoothstep(petalEdge - 0.07, petalEdge + 0.02, r)) * smoothstep(0.1, 0.26, r);
    float petalOutline = 1.0 - smoothstep(0.0, 0.036, abs(r - petalEdge));
    float veins = step(0.94, abs(cos(ang * 3.0))) * (1.0 - smoothstep(0.12, 0.85, r));
    float innerCore = 1.0 - smoothstep(0.05, 0.20, r);
    float chargeRing = step(fract((ang + 3.14159265) / 6.2831853), uProgress) * (1.0 - smoothstep(0.0, 0.034, abs(r - 0.90)));
    float back = (1.0 - smoothstep(0.16, 0.94, r)) * 0.28;
    alpha = clamp(max(back, petals * 0.40 + petalOutline * 0.82 + veins * 0.54 + innerCore * (0.42 + uProgress * 0.48) + chargeRing * 0.78), 0.0, 0.88);
    col = mix(vec3(0.07, 0.14, 0.24), vec3(0.76, 0.90, 0.98), clamp(petalOutline * 0.65 + veins * 0.35 + innerCore * 0.78 + chargeRing * 0.55, 0.0, 1.0));
  } else if (uMotif < 5.5) {
    // 5: Scorched Fire Pool — thick charred-sumi border + organic FBM burning ink blot (pops on lava & paper!)
    float n = fbm(p * 3.6 + vec2(uTime * 0.28, -uTime * 0.22));
    float blot = 1.0 - smoothstep(0.30, 0.90, r + (n - 0.5) * 0.44);
    float darkRim = (1.0 - smoothstep(0.04, 0.20, abs(r + (n - 0.5) * 0.42 - 0.70)));
    float emberRim = (1.0 - smoothstep(0.0, 0.11, abs(r + (n - 0.5) * 0.42 - 0.62))) * smoothstep(0.18, 0.62, n);
    float core = (1.0 - smoothstep(0.0, 0.52, r)) * smoothstep(0.32, 0.82, n);
    alpha = clamp(max(darkRim * 0.76, blot * 0.58 + emberRim * 0.84 + core * 0.48), 0.0, 0.88);
    vec3 charCol = mix(vec3(0.06, 0.03, 0.03), uColor * 0.92, clamp(emberRim * 0.90 + core * 0.65, 0.0, 1.0));
    col = mix(charCol, vec3(0.98, 0.68, 0.22), core * 0.68);
  } else if (uMotif < 6.5) {
    // 6: Thunder Pond — deep indigo-sumi base + bold rim + writhing violet-gold arcs
    float octR = max(abs(p.x) * 0.707 + abs(p.y) * 0.707, max(abs(p.x), abs(p.y)));
    float n = fbm(p * 4.2 + vec2(uTime * 0.4, -uTime * 0.3));
    float rimHalo = 1.0 - smoothstep(0.025, 0.095, abs(octR - 0.86));
    float rim = (1.0 - smoothstep(0.0, 0.042, abs(octR - 0.86))) * brushNoise;
    float grid = (1.0 - smoothstep(0.0, 0.024, abs(sin(p.x * 10.0)))) + (1.0 - smoothstep(0.0, 0.024, abs(sin(p.y * 10.0))));
    float arc1 = 1.0 - smoothstep(0.0, 0.055, abs(sin(ang * 4.0 + r * 10.0 - uTime * 11.0 + n * 2.2)));
    float arc2 = 1.0 - smoothstep(0.0, 0.042, abs(sin(ang * 3.0 - r * 12.0 + uTime * 8.5)));
    float mask = 1.0 - smoothstep(0.72, 0.92, octR);
    float cloud = (0.40 + 0.30 * n) * mask;
    alpha = clamp(max(rimHalo * 0.80, rim * 0.90 + (grid * 0.18 + arc1 * 0.74 + arc2 * 0.56) * mask + cloud), 0.0, 0.92);
    vec3 stormBase = mix(vec3(0.05, 0.04, 0.12), vec3(0.52, 0.34, 0.88), clamp(arc1 * 0.75 + rim * 0.48, 0.0, 1.0));
    col = mix(stormBase, vec3(0.96, 0.88, 1.04), max(arc1, arc2) * 0.54);
  } else {
    // 7: Qimen Luopan Pull Vortex / Array Pillar — deep ink-gold gravity well with strong outer border
    float sp = sin(ang * 6.0 + r * 16.0 - uTime * 6.2);
    float rays = smoothstep(0.42, 0.92, sp) * (1.0 - smoothstep(0.58, 0.98, r));
    float ringHalo = 1.0 - smoothstep(0.022, 0.082, abs(r - 0.88));
    float ringA = 1.0 - smoothstep(0.0, 0.034, abs(r - 0.88));
    float ringB = 1.0 - smoothstep(0.0, 0.028, abs(r - 0.56));
    float well = (1.0 - smoothstep(0.0, 0.46, r)) * 0.68;
    float core = 1.0 - smoothstep(0.04, 0.18, r);
    alpha = clamp(max(ringHalo * 0.82, rays * 0.74 + ringA * 0.86 + ringB * 0.68 + well + core * 0.56), 0.0, 0.94);
    vec3 base = mix(vec3(0.06, 0.05, 0.04), uColor * 0.86, clamp(rays * 0.7 + ringA * 0.5 + ringB * 0.5, 0.0, 1.0));
    col = mix(base, vec3(0.98, 0.82, 0.32), clamp(ringA * 0.58 + rays * 0.56 + core * 0.48, 0.0, 1.0));
  }

  if (alpha < 0.01) discard;
  gl_FragColor = vec4(min(col, vec3(1.02)), alpha);
}
`;

/**
 * Directional razor calligraphy hit-streak needles (camera-facing instanced quads).
 */
export const HIT_STREAK_VERT = /* glsl */ `
attribute vec4 aStreakMeta; // x: angle, y: length, z: width, w: lifeRatio
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
varying vec2 vUv;
varying vec3 vColor;
varying float vLife;
void main() {
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(0.94, 0.90, 0.80);
  #endif
  float angle = aStreakMeta.x;
  float len = aStreakMeta.y;
  float wid = aStreakMeta.z;
  vLife = aStreakMeta.w;

  vec2 dir = vec2(cos(angle), sin(angle));
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 local = dir * (position.x * len) + perp * (position.y * wid);
  vec4 center = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 worldPos = center.xyz + uCameraRight * local.x + uCameraUp * local.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const HIT_STREAK_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
varying float vLife;
void main() {
  float x = vUv.x * 2.0 - 1.0;
  float y = vUv.y * 2.0 - 1.0;
  // Taper sharply at both tips like a swift sumi sword stroke with dark ink outer edge
  float taper = max(0.001, 1.0 - x * x);
  float d = abs(y) / taper;
  float body = 1.0 - smoothstep(0.28, 0.98, d);
  float mid = 1.0 - smoothstep(0.14, 0.58, d);
  float core = 1.0 - smoothstep(0.0, 0.24, d);
  float alpha = body * smoothstep(0.0, 0.22, vLife) * 0.96;
  if (alpha < 0.01) discard;
  // Dark sumi outline -> pigment wash -> crisp ivory highlight (readable on both Xuan paper & storm!)
  vec3 col = mix(vec3(0.06, 0.08, 0.10), vColor * 0.95, mid);
  col = mix(col, vec3(0.96, 0.94, 0.86), core * 0.78);
  gl_FragColor = vec4(min(col, vec3(1.03)), alpha);
}
`;

export const ENEMY_ORB_FRAG = /* glsl */ `
varying vec3 vColor;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;
  float n = fbm(p * 3.4);
  float outerHalo = (1.0 - smoothstep(0.32, 0.98, d + (n - 0.5) * 0.26)) * 0.65;
  float inkRim = (1.0 - smoothstep(0.0, 0.16, abs(d - 0.52))) * 0.78;
  float darkCore = 1.0 - smoothstep(0.0, 0.48, d);
  float eye = 1.0 - smoothstep(0.0, 0.20, d);
  vec3 col = mix(vColor * 0.75, vec3(0.10, 0.06, 0.16), inkRim * 0.85 + darkCore * 0.55);
  col = mix(col, vec3(0.94, 0.82, 0.68), eye * 0.75);
  float alpha = clamp(outerHalo + inkRim * 0.45 + darkCore * 0.65, 0.0, 0.92);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Bespoke SDF visuals for orbiting main artifacts:
 * mode 0 = Qiankun Compass Disc, 1 = Purple Thunder Seal, 2 = Bronze Fire Furnace.
 */
export const WEAPON_ARTIFACT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const WEAPON_ARTIFACT_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMode; // 0 = compass disc, 1 = thunder seal, 2 = bronze furnace
uniform vec3 uColor;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);

  if (uMode < 0.5) {
    // 0: Dual counter-rotating Bagua Luopan Compass Disc (乾坤阵盘)
    if (r > 0.98) discard;
    float outer = 1.0 - smoothstep(0.0, 0.055, abs(r - 0.88));
    float mid = 1.0 - smoothstep(0.0, 0.042, abs(r - 0.58));
    float f1 = fract((ang + uTime * 0.9) / 0.785398);
    float f2 = fract((ang - uTime * 1.4) / 0.785398);
    float tri1 = step(0.14, f1) * step(f1, 0.86) * (1.0 - smoothstep(0.0, 0.075, abs(r - 0.73)));
    float tri2 = step(0.24, f2) * step(f2, 0.76) * (1.0 - smoothstep(0.0, 0.055, abs(r - 0.44)));
    float body = (1.0 - smoothstep(0.84, 0.96, r)) * 0.78;
    float eye = 1.0 - smoothstep(0.10, 0.24, r);
    float glow = 1.0 - smoothstep(0.76, 0.98, r);
    vec3 col = mix(vec3(0.12, 0.10, 0.07), uColor * 1.12, outer * 0.95 + mid * 0.85 + tri1 * 0.92 + tri2 * 0.8);
    col = mix(col, vec3(0.28, 0.88, 0.82) * 1.08, eye * 0.9);
    col += vec3(0.95, 0.78, 0.30) * outer * 0.22;
    float alpha = clamp(body + outer * 0.55 + tri1 * 0.45 + glow * 0.25, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  } else if (uMode < 1.5) {
    // 1: Hand-carved archaic Thunder Seal (紫霄雷印) with chipped ink border & crackling rim arcs
    float sq = max(abs(p.x), abs(p.y));
    float chip = (fbm(p * 7.5) - 0.5) * 0.09;
    float esq = sq + chip;
    if (esq > 0.98) discard;
    float spark = (1.0 - smoothstep(0.0, 0.055, abs(esq - (0.80 + sin(ang * 7.0 + uTime * 24.0) * 0.06)))) * smoothstep(0.42, 0.92, sin(ang * 3.0 - uTime * 16.0));
    float bevel = 1.0 - smoothstep(0.62, 0.74, esq);
    float frame = 1.0 - smoothstep(0.0, 0.05, abs(esq - 0.58));
    // Archaic stylized seal glyph (雷纹篆书)
    float rain = (1.0 - smoothstep(0.018, 0.055, abs(p.y - 0.28))) * (1.0 - smoothstep(0.30, 0.38, abs(p.x)));
    float drop = (1.0 - smoothstep(0.018, 0.052, abs(p.y - 0.14))) * step(0.10, abs(p.x)) * (1.0 - smoothstep(0.26, 0.34, abs(p.x)));
    float stem = (1.0 - smoothstep(0.018, 0.052, abs(p.x))) * (1.0 - smoothstep(0.0, 0.40, abs(p.y - 0.02)));
    float field = (1.0 - smoothstep(0.018, 0.050, abs(max(abs(p.x), abs(p.y + 0.18)) - 0.24)));
    float midH = (1.0 - smoothstep(0.018, 0.048, abs(p.y + 0.18))) * (1.0 - smoothstep(0.18, 0.25, abs(p.x)));
    float glyph = clamp(rain + drop + stem + field + midH, 0.0, 1.0);
    float glow = 0.62 + 0.38 * sin(uTime * 11.0);
    vec3 jadeInk = vec3(0.11, 0.09, 0.18);
    vec3 sealCol = mix(jadeInk, mix(uColor * 1.15, vec3(1.12, 1.02, 1.25), glyph * 0.55), clamp(frame * 0.9 + glyph * (0.78 + glow * 0.22), 0.0, 1.0));
    vec3 col = mix(vec3(0.95, 0.88, 1.22), sealCol, clamp(bevel * 1.05, 0.0, 1.0));
    col += vec3(0.86, 0.72, 1.20) * spark * 0.95;
    float alpha = clamp(bevel * 0.94 + frame * 0.28 + spark * 0.85, 0.0, 0.98);
    gl_FragColor = vec4(col, alpha);
  } else {
    // 2: Calligraphic Three-Legged Bronze Pill Furnace (离火丹炉) with thick sumi contour & rising embers
    vec2 q = p;
    float nF = fbm(q * 6.5 - vec2(0.0, uTime * 4.2));
    float bowlR = length(vec2(q.x * 0.90, (q.y + 0.10) * 1.18));
    float bowl = 1.0 - smoothstep(0.42, 0.49, bowlR);
    float rim = (1.0 - smoothstep(0.0, 0.055, abs(q.y - 0.24))) * (1.0 - smoothstep(0.36, 0.47, abs(q.x)));
    float earL = (1.0 - smoothstep(0.09, 0.14, length(q - vec2(-0.50, 0.24)))) * smoothstep(0.03, 0.07, length(q - vec2(-0.50, 0.24)));
    float earR = (1.0 - smoothstep(0.09, 0.14, length(q - vec2(0.50, 0.24)))) * smoothstep(0.03, 0.07, length(q - vec2(0.50, 0.24)));
    float legL = (1.0 - smoothstep(0.045, 0.095, abs(q.x + 0.28 + (q.y + 0.50) * 0.14))) * step(-0.78, q.y) * step(q.y, -0.32);
    float legR = (1.0 - smoothstep(0.045, 0.095, abs(q.x - 0.28 - (q.y + 0.50) * 0.14))) * step(-0.78, q.y) * step(q.y, -0.32);
    float legC = (1.0 - smoothstep(0.04, 0.085, abs(q.x))) * step(-0.72, q.y) * step(q.y, -0.38);
    float vent = (1.0 - smoothstep(0.05, 0.17, length(vec2(q.x * 1.15, q.y + 0.10)))) * (0.72 + 0.28 * sin(uTime * 11.0));
    float flame = (1.0 - smoothstep(0.0, 0.30, abs(q.x + (nF - 0.5) * 0.12))) * smoothstep(0.20, 0.38, q.y) * (1.0 - smoothstep(0.52, 0.96, q.y + (nF - 0.5) * 0.32));
    float inkOutline = (1.0 - smoothstep(0.0, 0.075, abs(bowlR - 0.46))) * 0.92 + (1.0 - smoothstep(0.0, 0.038, abs(q.y - 0.28))) * (1.0 - smoothstep(0.36, 0.48, abs(q.x))) * 0.72;
    float taotie = (1.0 - smoothstep(0.0, 0.032, abs(q.y + 0.10 - sin(q.x * 12.0) * 0.05))) * (1.0 - smoothstep(0.26, 0.38, abs(q.x))) * 0.65;
    float body = clamp(bowl + rim + earL + earR + legL + legR + legC, 0.0, 1.0);
    float alpha = clamp(body * 0.97 + flame * 0.90 + inkOutline * 0.42, 0.0, 0.98);
    if (alpha < 0.02) discard;
    vec3 bronze = mix(vec3(0.14, 0.09, 0.06), vec3(0.54, 0.34, 0.17), smoothstep(-0.34, 0.26, q.y));
    vec3 col = mix(bronze, vec3(0.06, 0.04, 0.03), clamp(inkOutline * 0.85, 0.0, 1.0));
    col = mix(col, vec3(0.84, 0.66, 0.28), taotie * 0.55);
    col = mix(col, vec3(1.16, 0.52, 0.20), vent * 0.90);
    col = mix(col, mix(vec3(0.95, 0.26, 0.12), vec3(1.18, 0.84, 0.34), smoothstep(0.25, 0.70, q.y) * 0.8), flame * (1.0 - body * 0.72));
    gl_FragColor = vec4(col, alpha);
  }
}
`;

export const LUNGE_LINE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const LUNGE_LINE_FRAG = /* glsl */ `
uniform float uProgress;
varying vec2 vUv;
void main() {
  float mid = 1.0 - smoothstep(0.0, 0.48, abs(vUv.y - 0.5) * 2.0);
  float sweep = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
  float pulse = 0.55 + 0.45 * step(vUv.x, uProgress);
  float alpha = mid * sweep * pulse * 0.72;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(0.76, 0.22, 0.16, alpha);
}
`;

export const BOLT_RIBBON_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BOLT_RIBBON_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float jitter = (vnoise(vec2(vUv.y * 18.0, uTime * 36.0)) - 0.5) * 0.14;
  float dx = abs(vUv.x - 0.5 + jitter) * 2.0;
  float outer = 1.0 - smoothstep(0.42, 1.0, dx);
  float mid = 1.0 - smoothstep(0.16, 0.66, dx);
  float core = 1.0 - smoothstep(0.0, 0.24, dx);
  // Soft fade into sky at top (vUv.y=0) and bright hot tip at ground (vUv.y=1)
  float lenFade = smoothstep(0.0, 0.18, vUv.y) * (0.86 + 0.28 * smoothstep(0.68, 1.0, vUv.y));
  vec3 edgeInk = vec3(0.05, 0.03, 0.14);
  vec3 col = mix(edgeInk, uColor * 0.96, mid);
  col = mix(col, vec3(1.18, 1.12, 1.22), core * 0.96);
  float alpha = max(outer * 0.64, mid * 0.94 + core * 0.98) * lenFade * uOpacity;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.18)), clamp(alpha, 0.0, 0.98));
}
`;

export const SOFT_ORB_FRAG = /* glsl */ `
varying vec3 vColor;
varying vec2 vUv;
void main() {
  float d = length(vUv * 2.0 - 1.0);
  if (d > 1.0) discard;
  float core = 1.0 - smoothstep(0.0, 0.45, d);
  float halo = (1.0 - smoothstep(0.12, 1.0, d)) * 0.62;
  vec3 col = mix(vColor * 0.85, vec3(0.92, 0.96, 0.94), core * 0.55);
  gl_FragColor = vec4(col, clamp(halo + core * 0.45, 0.0, 0.86));
}
`;

export const SOFT_DISC_FRAG = /* glsl */ `
varying vec3 vColor;
varying vec2 vUv;
void main() {
  float d = length(vUv * 2.0 - 1.0);
  if (d > 1.0) discard;
  float alpha = (1.0 - smoothstep(0.18, 1.0, d)) * 0.72;
  gl_FragColor = vec4(vColor, alpha);
}
`;

export const SOFT_DISC_VERT = /* glsl */ `
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
varying vec3 vColor;
varying vec2 vUv;
void main() {
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(0.18, 0.42, 0.41);
  #endif
  vec4 center = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float sx = length(instanceMatrix[0].xyz);
  vec3 worldPos = center.xyz + uCameraRight * (position.x * sx) + uCameraUp * (position.y * sx);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

/**
 * 3D Crossed-Plane Hand-Painted Gongbi-Shuimo Ancient Flying Sword / Colossal Town-Peak Sword.
 * aSwordMeta: x=lifeRatio(0..1), y=colossalFlag(0/1), z=impactGlow(0..1), w=seed
 */
export const ANCIENT_SWORD_VERT = /* glsl */ `
attribute vec4 aSwordMeta;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aSwordMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ANCIENT_SWORD_FRAG = /* glsl */ `
uniform float uTime;
uniform sampler2D uSwordTex;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
${NOISE_GLSL}
void main() {
  vec4 tex = texture2D(uSwordTex, vUv);
  if (tex.a < 0.16) discard;

  float lifeRatio = clamp(vMeta.x, 0.0, 1.0);
  float isColossal = vMeta.y;
  float impactGlow = clamp(vMeta.z, 0.0, 1.0);
  float seed = vMeta.w;

  vec3 raw = tex.rgb;
  float lum = dot(raw, vec3(0.299, 0.587, 0.114));
  // Preserve antique bronze dragon crossguard & dark sumi outlines while tinting celadon-jade blade segments
  float maxGB = max(raw.g, raw.b);
  float jadeExcess = maxGB - raw.r;
  float isJade = smoothstep(0.012, 0.068, jadeExcess) * smoothstep(0.08, 0.24, jadeExcess / max(0.04, maxGB));
  float isBladeY = 1.0 - smoothstep(0.62, 0.72, vUv.y);
  vec3 targetTint = isColossal > 0.5 ? mix(vTint, vec3(1.06, 0.84, 0.34), 0.72) : vTint;
  vec3 tinted = clamp(targetTint * (0.58 + lum * 0.92), vec3(0.0), vec3(1.14));
  vec3 col = mix(raw, tinted, isJade * isBladeY * 0.78);

  // Flowing HDR rune pulse down the blade spine
  float spine = (1.0 - smoothstep(0.0, 0.045, abs(vUv.x - 0.5))) * smoothstep(0.10, 0.20, vUv.y) * isBladeY;
  float runeWave = 0.55 + 0.45 * sin(vUv.y * 26.0 - uTime * 8.5 + seed * 5.0);
  vec3 glowCol = isColossal > 0.5 ? vec3(1.18, 0.96, 0.46) : mix(vTint * 1.12, vec3(0.96, 1.12, 1.14), 0.45);
  col += glowCol * (spine * runeWave * 0.38 + impactGlow * 0.42 * isBladeY);

  float alpha = smoothstep(0.0, 0.24, lifeRatio) * tex.a;
  if (alpha < 0.04) discard;
  gl_FragColor = vec4(min(col, vec3(1.16)), alpha);
}
`;

/**
 * Camera-facing tapered ink-silk trail ribbon for orbiting swords / artifacts.
 */
export const RIBBON_TRAIL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const RIBBON_TRAIL_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  // vUv.y: 0=tail, 1=head near weapon; vUv.x: 0..1 across ribbon width
  float across = abs(vUv.x - 0.5) * 2.0;
  float taper = smoothstep(0.0, 0.95, vUv.y);
  float n = fbm(vec2(vUv.x * 4.0, vUv.y * 8.0 - uTime * 3.0));
  float outerW = across / max(0.2, 0.35 + 0.65 * taper);
  float body = (1.0 - smoothstep(0.18, 0.98, outerW)) * taper;
  float mid = (1.0 - smoothstep(0.08, 0.68, outerW)) * taper;
  float core = (1.0 - smoothstep(0.0, 0.24, across)) * smoothstep(0.42, 1.0, vUv.y);
  float inkTail = mix(0.48, 1.0, smoothstep(0.20, 0.72, n));
  vec3 col = mix(vec3(0.04, 0.08, 0.10), uColor * 0.92, smoothstep(0.06, 0.70, mid));
  col = mix(col, vec3(0.98, 1.00, 0.94), core * 0.76);
  float alpha = body * inkTail * uOpacity * 1.08;
  if (alpha < 0.015) discard;
  gl_FragColor = vec4(min(col, vec3(1.06)), clamp(alpha, 0.0, 0.96));
}
`;

/**
 * Multi-style ink-wash player projectile InstancedMesh shader (sampled with hand-painted brush slash texture!).
 * aProjMeta: x=kindId (0=sword_arc, 1=willow_wheel, 2=thunder_spear, 3=lotus_blade, 4=fire_orb, 5=leaf_blade), y=lifeRatio, z=spin, w=extra
 */
export const PLAYER_PROJ_VERT = /* glsl */ `
attribute vec4 aProjMeta;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aProjMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PLAYER_PROJ_FRAG = /* glsl */ `
uniform float uTime;
uniform sampler2D uBrushTex;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float kind = vMeta.x;
  float life = clamp(vMeta.y, 0.0, 1.0);
  float spin = vMeta.z;
  float alpha = 0.0;
  vec3 col = vTint;

  if (kind < 0.5) {
    // 0: Wide crescent dry-brush sword wave (剑影分光) — travels toward +X
    vec2 q = p;
    float arcD = length(q + vec2(0.45, 0.0)) - 1.02;
    float maskX = smoothstep(-0.35, 0.25, q.x) * (1.0 - smoothstep(0.68, 1.0, q.x));
    float taper = max(0.06, 1.0 - q.y * q.y * 0.90);
    float bU = clamp(q.y * 0.5 + 0.5, 0.0, 1.0);
    float bV = clamp((arcD / max(0.04, 0.36 * taper)) * 0.5 + 0.5, 0.0, 1.0);
    float bTex = texture2D(uBrushTex, vec2(bU, bV)).a;
    float brush = clamp(bTex * 1.18 + (fbm(vec2(q.y * 8.0, q.x * 10.0 - uTime * 6.0)) - 0.5) * 0.22, 0.0, 1.0);
    float outline = (1.0 - smoothstep(0.18 * taper, 0.42 * taper, abs(arcD))) * maskX * (0.4 + 0.6 * smoothstep(0.06, 0.45, bTex));
    float body = (1.0 - smoothstep(0.04 * taper, 0.28 * taper, abs(arcD))) * maskX * mix(0.45, 1.0, brush);
    float core = (1.0 - smoothstep(0.0, 0.08 * taper, abs(arcD))) * maskX * (0.55 + 0.45 * bTex);
    alpha = clamp(max(outline * 0.88, body * 0.98), 0.0, 0.98);
    col = mix(vec3(0.03, 0.06, 0.09), vTint * 0.96, smoothstep(0.08, 0.65, body));
    col = mix(col, vec3(1.04, 1.14, 1.08), core * 0.88);
  } else if (kind < 1.5) {
    // 1: Spinning 4-blade willow wind wheel (回风拂柳剑)
    float cs = cos(spin);
    float sn = sin(spin);
    vec2 q = mat2(cs, -sn, sn, cs) * p;
    float ang = atan(q.y, q.x);
    float petals = smoothstep(0.12, 0.82, cos(ang * 4.0 + r * 3.2));
    float outerHalo = (1.0 - smoothstep(0.18, 0.98, r)) * smoothstep(0.12, 0.38, r) * smoothstep(0.02, 0.45, cos(ang * 4.0 + r * 3.2));
    float blade = (1.0 - smoothstep(0.20, 0.92, r)) * smoothstep(0.18, 0.42, r) * petals;
    float ring = (1.0 - smoothstep(0.0, 0.068, abs(r - 0.78))) * 0.82;
    float ringHalo = 1.0 - smoothstep(0.032, 0.11, abs(r - 0.78));
    float hub = 1.0 - smoothstep(0.08, 0.24, r);
    alpha = clamp(max(max(outerHalo * 0.78, ringHalo * 0.72), blade * 0.96 + ring + hub * 0.90), 0.0, 0.98);
    col = mix(vec3(0.04, 0.08, 0.09), vTint * 0.92, clamp(blade * 0.95 + ring * 0.70, 0.0, 1.0));
    col = mix(col, vec3(1.04, 1.10, 0.92), hub * 0.84 + ring * 0.30);
  } else if (kind < 2.5) {
    // 2: Jagged violet thunder spear (紫霄雷矛)
    float lenM = 1.0 - smoothstep(0.75, 1.0, abs(p.x));
    float outerTip = (1.0 - smoothstep(0.14, 0.56, abs(p.y) / max(0.06, 1.0 - abs(p.x) * 0.88))) * lenM;
    float tip = 1.0 - smoothstep(0.0, 0.38, abs(p.y) / max(0.06, 1.0 - abs(p.x) * 0.88));
    float jig = sin(p.x * 16.0 - uTime * 34.0) * 0.14;
    float arc = 1.0 - smoothstep(0.0, 0.13, abs(p.y - jig));
    float core = (1.0 - smoothstep(0.0, 0.10, abs(p.y))) * lenM;
    alpha = clamp(max(outerTip * 0.82, (tip * 0.84 + arc * 0.78) * lenM), 0.0, 0.98);
    col = mix(vec3(0.06, 0.04, 0.12), vTint * 0.94, clamp(tip * 0.92 + arc * 0.65, 0.0, 1.0));
    col = mix(col, vec3(1.12, 1.02, 1.18), core * 0.90);
  } else if (kind < 3.5) {
    // 3: Curved Cyan-Gold Lotus Petal Blade (青莲剑刃) with dry-brush feibai streaks
    float curveD = p.y - (p.x * p.x * 0.28 - 0.12);
    float taper = max(0.06, 1.0 - p.x * p.x * 0.92);
    float bTex = texture2D(uBrushTex, vec2(clamp(p.x * 0.5 + 0.5, 0.0, 1.0), clamp((curveD / max(0.05, 0.42 * taper)) * 0.5 + 0.5, 0.0, 1.0))).a;
    float outline = (1.0 - smoothstep(0.18 * taper, 0.46 * taper, abs(curveD))) * (0.4 + 0.6 * smoothstep(0.05, 0.42, bTex));
    float blade = (1.0 - smoothstep(0.05 * taper, 0.30 * taper, abs(curveD))) * mix(0.55, 1.0, bTex);
    float core = (1.0 - smoothstep(0.0, 0.10 * taper, abs(curveD))) * (0.55 + 0.45 * bTex);
    alpha = clamp(max(outline * 0.86, blade * 0.96), 0.0, 0.98);
    col = mix(vec3(0.04, 0.08, 0.09), vTint * 0.94, clamp(blade * 1.12, 0.0, 1.0));
    col = mix(col, vec3(1.12, 1.02, 0.56), core * 0.84);
  } else if (kind < 4.5) {
    // 4: Blazing tossed fire pill orb with comet tail (离火抛丹)
    float n = fbm(p * 4.5 - vec2(uTime * 6.0, 0.0));
    float orbHalo = 1.0 - smoothstep(0.45, 0.88, length(p - vec2(0.22, 0.0)));
    float orb = 1.0 - smoothstep(0.26, 0.72, length(p - vec2(0.22, 0.0)));
    float tail = smoothstep(-0.98, 0.18, p.x) * (1.0 - smoothstep(0.0, 0.54, abs(p.y) + (n - 0.5) * 0.26)) * (1.0 - smoothstep(0.26, 0.58, p.x));
    float core = 1.0 - smoothstep(0.0, 0.30, length(p - vec2(0.22, 0.0)));
    alpha = clamp(max(orbHalo * 0.86, orb * 0.98 + tail * 0.88), 0.0, 0.98);
    col = mix(vec3(0.08, 0.03, 0.03), vec3(0.96, 0.28, 0.10), clamp(tail * 0.88 + orb * 0.65, 0.0, 1.0));
    col = mix(col, vec3(1.16, 0.88, 0.34), core * 0.92);
  } else {
    // 5: Sharp ink bamboo leaf / bronze stele blade
    float d = abs(p.y) / max(0.05, 1.0 - p.x * p.x * 0.95);
    float outline = 1.0 - smoothstep(0.28, 0.66, d);
    float body = 1.0 - smoothstep(0.08, 0.46, d);
    float spine = 1.0 - smoothstep(0.0, 0.11, d);
    alpha = clamp(max(outline * 0.82, body * 0.94), 0.0, 0.98);
    col = mix(vec3(0.04, 0.06, 0.06), vTint * 0.88, clamp(body * 1.15, 0.0, 1.0));
    col = mix(col, vec3(0.96, 0.94, 0.76), spine * 0.65);
  }

  alpha *= smoothstep(0.0, 0.15, life);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.14)), alpha);
}
`;

/**
 * Meteor Ember falling fireball comet & towering impact fire plume (流火飞星).
 * aMeteorMeta: x=phase(0=falling comet, 1=rising plume), y=progress(0..1), z=seed, w=scale
 */
export const METEOR_VERT = /* glsl */ `
attribute vec4 aMeteorMeta;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aMeteorMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const METEOR_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
${NOISE_GLSL}
void main() {
  float phase = vMeta.x;
  float prog = clamp(vMeta.y, 0.0, 1.0);
  float seed = vMeta.z;
  vec2 p = vUv * 2.0 - 1.0;

  if (phase < 0.5) {
    // Comet head at y=-0.62, roaring painterly ink-flame & dark sumi smoke trail upward to y=+1.0
    float n = fbm(vec2(p.x * 5.0 + seed, p.y * 4.5 - uTime * 7.0));
    float lick = fbm(vec2(p.x * 11.0 - seed, p.y * 8.0 - uTime * 11.5));
    float headD = length((p - vec2(0.0, -0.58)) * vec2(1.0, 1.25));
    float core = 1.0 - smoothstep(0.0, 0.28, headD);
    float mid = 1.0 - smoothstep(0.14, 0.48, headD + (n - 0.5) * 0.22);
    float outer = 1.0 - smoothstep(0.26, 0.66, headD + (n - 0.5) * 0.26 + (lick - 0.5) * 0.14);
    float tailW = mix(0.48, 0.14, clamp((p.y + 0.6) / 1.6, 0.0, 1.0));
    float tail = step(-0.62, p.y) * (1.0 - smoothstep(tailW * 0.30, tailW + 0.20, abs(p.x + (n - 0.5) * 0.28))) * (1.0 - smoothstep(0.22, 1.0, p.y));
    vec3 smoke = mix(vec3(0.05, 0.025, 0.035), vec3(0.96, 0.26, 0.08), smoothstep(0.20, 0.90, 1.0 - (p.y + 0.6) * 0.65));
    vec3 col = mix(smoke, vec3(1.16, 0.88, 0.32), clamp(core * 1.15 + mid * 0.44, 0.0, 1.0));
    float alpha = clamp(outer * 0.96 + tail * 0.92, 0.0, 0.98);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(min(col, vec3(1.16)), alpha);
  } else {
    // Impact rising karma-flame plume with seamless ground-intersection feathering (NO flat bottom cut!)
    float fade = 1.0 - prog;
    float n1 = fbm(vec2(p.x * 4.5 + seed, vUv.y * 5.2 - uTime * 7.2));
    float n2 = fbm(vec2(p.x * 10.5 - seed * 0.6, vUv.y * 9.0 - uTime * 11.0));
    float bottomFeather = smoothstep(0.0, 0.16, vUv.y);
    float baseFlare = (1.0 - smoothstep(0.02, 0.34, vUv.y)) * 0.32;
    float width = (mix(0.68, 0.30, vUv.y) + baseFlare) * (0.76 + 0.44 * prog);
    float warp = (n1 - 0.5) * 0.34 + (n2 - 0.5) * 0.16;
    float absX = abs(p.x + warp * (0.35 + 0.65 * vUv.y));
    float topTaper = 1.0 - smoothstep(0.38, 0.98, vUv.y + (n2 - 0.5) * 0.24);
    float outer = (1.0 - smoothstep(width * 0.46, width + 0.24, absX)) * topTaper;
    float body = (1.0 - smoothstep(width * 0.22, width + 0.08, absX)) * topTaper;
    float hotCore = (1.0 - smoothstep(0.0, width * 0.38, abs(p.x + (n2 - 0.5) * 0.12))) * (1.0 - smoothstep(0.14, 0.72, vUv.y)) * smoothstep(0.02, 0.20, vUv.y);
    // Crisp dark ink flame-tongues along outer contour
    float inkOutline = outer * (1.0 - smoothstep(0.15, 0.65, body));
    vec3 col = mix(vec3(0.06, 0.025, 0.025), vec3(0.96, 0.26, 0.08), smoothstep(0.08, 0.58, body));
    col = mix(col, vec3(0.05, 0.02, 0.02), inkOutline * 0.58);
    col = mix(col, vec3(1.18, 0.90, 0.34), clamp(hotCore * fade * 1.25, 0.0, 1.0));
    float alpha = max(outer * 0.80, body) * bottomFeather * smoothstep(0.0, 0.18, fade) * 0.94;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(min(col, vec3(1.16)), alpha);
  }
}
`;

/**
 * Multi-style blooming lotus / fire wave / Bagua shockwave / thunder-crack blast seal.
 * aLotusMeta: x=style (0=cyan lotus, 1=karma red lotus, 2=samadhi fire ring, 3=bagua shock ring, 4=thunder/talisman seal),
 *             y=progress (0..1), z=seed, w=layerId
 */
export const LOTUS_BLOOM_VERT = /* glsl */ `
attribute vec4 aLotusMeta;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aLotusMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const LOTUS_BLOOM_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);
  float style = vMeta.x;
  float prog = clamp(vMeta.y, 0.0, 1.0);
  float seed = vMeta.z;
  float fade = 1.0 - smoothstep(0.68, 1.0, prog);

  float alpha = 0.0;
  vec3 col = vTint;

  // Subtle grounded sumi shadow disc anchors blooming VFX firmly onto both pale jade and dark magma floors
  float underWash = (1.0 - smoothstep(0.18, 0.98, r)) * 0.34 * fade;

  if (style < 1.5) {
    // 0 = 青莲剑歌 (malachite-cyan ink lotus), 1 = 红莲业火阵 (vermilion karma fire lotus)
    float isRed = step(0.5, style);
    float bloom = smoothstep(0.0, 0.24, prog);
    float rr = r / max(0.28, 0.42 + 0.58 * bloom);
    float rotA = ang + uTime * (isRed > 0.5 ? 0.65 : 0.42) + seed;
    float pOuter = 0.54 + 0.38 * abs(cos(rotA * 4.0));
    float pInner = 0.34 + 0.26 * abs(cos(rotA * 4.0 + 0.39));
    float outerHalo = 1.0 - smoothstep(0.025, 0.088, abs(rr - pOuter));
    float outerFill = (1.0 - smoothstep(pOuter - 0.09, pOuter + 0.03, rr)) * smoothstep(0.14, 0.30, rr);
    float outerEdge = 1.0 - smoothstep(0.0, 0.042, abs(rr - pOuter));
    float innerHalo = 1.0 - smoothstep(0.022, 0.075, abs(rr - pInner));
    float innerFill = (1.0 - smoothstep(pInner - 0.08, pInner + 0.03, rr)) * smoothstep(0.08, 0.20, rr);
    float innerEdge = 1.0 - smoothstep(0.0, 0.038, abs(rr - pInner));
    float veins = step(0.92, abs(cos(rotA * 4.0))) * (1.0 - smoothstep(0.12, pOuter - 0.06, rr));
    float heart = 1.0 - smoothstep(0.06, 0.24, rr);
    float petalMask = clamp(outerFill * 0.72 + outerEdge * 0.94 + innerFill * 0.80 + innerEdge * 0.92 + heart * 0.98, 0.0, 1.0);
    float darkMask = max(outerHalo * 0.82, innerHalo * 0.76);
    alpha = clamp(max(underWash, max(darkMask, petalMask) * fade), 0.0, 0.96);
    vec3 rimDark = isRed > 0.5 ? vec3(0.09, 0.02, 0.02) : vec3(0.04, 0.07, 0.08);
    vec3 bodyBase = isRed > 0.5 ? vec3(0.86, 0.19, 0.10) : vTint * 0.88;
    vec3 petalTone = mix(rimDark, bodyBase, smoothstep(0.16, 0.68, outerFill * 0.65 + innerFill * 0.75));
    petalTone = mix(petalTone, isRed > 0.5 ? vec3(1.00, 0.66, 0.22) : vec3(0.88, 1.02, 0.98), max(outerEdge, innerEdge) * 0.58 + veins * 0.24);
    col = mix(petalTone, vec3(1.04, 0.84, 0.30), heart * 0.92);
    col = mix(vec3(0.06, 0.05, 0.07), col, smoothstep(0.02, 0.28, petalMask));
  } else if (style < 2.5) {
    // 2: 三昧丹火环 (expanding roaring double-layer amber-cinnabar fire wave with charred border)
    float n = fbm(vec2(ang * 3.0 + seed, r * 6.0 - uTime * 3.2));
    float waveR = 0.22 + 0.68 * smoothstep(0.0, 0.85, prog);
    float waveHalo = 1.0 - smoothstep(0.08, 0.28, abs(r - waveR + (n - 0.5) * 0.14));
    float wave = 1.0 - smoothstep(0.0, 0.17, abs(r - waveR + (n - 0.5) * 0.14));
    float inner = 1.0 - smoothstep(0.0, 0.11, abs(r - max(0.08, waveR - 0.16)));
    float ember = (1.0 - smoothstep(0.0, 0.075, abs(r - waveR))) * smoothstep(0.32, 0.75, n);
    float fireMask = clamp(wave * 0.94 + inner * 0.68, 0.0, 1.0);
    alpha = clamp(max(underWash * 0.8, max(waveHalo * 0.78, fireMask) * fade), 0.0, 0.96);
    col = mix(vec3(0.07, 0.03, 0.03), vTint * 0.94, smoothstep(0.08, 0.78, wave * 0.92 + inner * 0.35));
    col = mix(col, vec3(1.04, 0.76, 0.24), ember * 0.82 + inner * 0.48);
  } else if (style < 3.5) {
    // 3: 乾坤/奇门/万剑镇岳 Bagua golden compass shockwave ring with dark sumi halo
    float waveR = 0.18 + 0.74 * smoothstep(0.0, 0.82, prog);
    float ringHalo = 1.0 - smoothstep(0.03, 0.115, abs(r - waveR));
    float ringA = 1.0 - smoothstep(0.0, 0.058, abs(r - waveR));
    float ringB = 1.0 - smoothstep(0.0, 0.040, abs(r - max(0.06, waveR - 0.16)));
    float runes = step(0.35, sin(ang * 12.0 + uTime * 2.2)) * (1.0 - smoothstep(0.0, 0.062, abs(r - max(0.05, waveR - 0.08))));
    float octR = max(abs(p.x) * 0.707 + abs(p.y) * 0.707, max(abs(p.x), abs(p.y)));
    float oct = (1.0 - smoothstep(0.0, 0.04, abs(octR - waveR * 0.92))) * 0.82;
    float fgMask = clamp(ringA * 0.96 + ringB * 0.70 + runes * 0.78 + oct * 0.72, 0.0, 1.0);
    alpha = clamp(max(underWash * 0.7, max(ringHalo * 0.80, fgMask) * fade), 0.0, 0.98);
    col = mix(vec3(0.06, 0.05, 0.04), mix(vTint * 0.86, vec3(1.00, 0.84, 0.34), ringA * 0.72 + runes * 0.48), smoothstep(0.05, 0.45, fgMask));
  } else {
    // 4: 神霄天雷 / 九天落雷 / 朱砂爆符 radial lightning cracks or octagonal fire seal
    float n = fbm(p * 6.0 + seed * 3.0);
    float waveR = 0.25 + 0.66 * smoothstep(0.0, 0.65, prog);
    float ringHalo = 1.0 - smoothstep(0.036, 0.125, abs(r - waveR));
    float ring = 1.0 - smoothstep(0.0, 0.070, abs(r - waveR));
    float cracks = step(0.64, abs(sin(ang * 6.0 + n * 4.2))) * (1.0 - smoothstep(0.15, 0.92, r));
    float core = 1.0 - smoothstep(0.0, 0.30, r);
    float fgMask = clamp(ring * 0.94 + cracks * 0.88 + core * 0.76 * (1.0 - prog * 0.6), 0.0, 1.0);
    alpha = clamp(max(underWash, max(ringHalo * 0.82, fgMask) * fade), 0.0, 0.96);
    col = mix(vec3(0.06, 0.04, 0.10), mix(vTint * 0.88, vec3(1.04, 0.96, 0.82), core * 0.82 + ring * 0.40), smoothstep(0.05, 0.42, fgMask));
  }

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.08)), alpha);
}
`;

/**
 * Overhead monster tag billboard:
 * kind=0 -> yellow paper cinnabar talisman (朱砂镇邪符); kind=1 -> rotating violet thunder mark magatama (雷印勾玉).
 * aTagMeta: x=kind, y=urgencyOrCount, z=seed, w=scale
 */
export const MONSTER_TAG_VERT = /* glsl */ `
attribute vec4 aTagMeta;
attribute vec3 aTint;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aTagMeta;
  vTint = aTint;
  vec4 center = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = aTagMeta.w;
  vec3 wp = center.xyz + uCameraRight * (position.x * s) + uCameraUp * (position.y * s);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

export const MONSTER_TAG_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float kind = vMeta.x;
  float param = vMeta.y;
  float seed = vMeta.z;

  if (kind < 0.5) {
    // Yellow paper talisman fluttering & pulsing urgent vermilion before detonation
    float sway = sin(uTime * 8.0 + seed * 6.0) * 0.08 * p.y;
    vec2 q = vec2(p.x + sway, p.y);
    if (abs(q.x) > 0.44 || abs(q.y) > 0.88) discard;
    float border = (1.0 - smoothstep(0.32, 0.42, abs(q.x))) * (1.0 - smoothstep(0.76, 0.86, abs(q.y)));
    float glyphV = (1.0 - smoothstep(0.0, 0.09, abs(q.x))) * step(-0.62, q.y) * step(q.y, 0.58);
    float glyphH1 = (1.0 - smoothstep(0.0, 0.08, abs(q.y - 0.34))) * step(abs(q.x), 0.28);
    float glyphH2 = (1.0 - smoothstep(0.0, 0.075, abs(q.y + 0.06))) * step(abs(q.x), 0.24);
    float glyphH3 = (1.0 - smoothstep(0.0, 0.08, abs(q.y + 0.40))) * step(abs(q.x), 0.22);
    float ink = clamp(glyphV + glyphH1 + glyphH2 + glyphH3, 0.0, 1.0);
    float pulse = 0.5 + 0.5 * sin(uTime * (12.0 + param * 26.0));
    vec3 paper = mix(vec3(0.92, 0.78, 0.42), vec3(1.18, 0.62, 0.32), param * pulse * 0.68);
    vec3 cinnabar = vec3(0.96, 0.16, 0.10) * (1.0 + param * 0.28);
    vec3 col = mix(paper, cinnabar, ink);
    col = mix(vec3(0.16, 0.08, 0.06), col, border);
    gl_FragColor = vec4(col, 0.96);
  } else {
    // 1 or 2 hovering violet thunder mark magatama beads
    float count = param;
    float spin = uTime * 3.8 + seed;
    float a1 = spin;
    float a2 = spin + 3.14159265;
    vec2 c1 = vec2(cos(a1) * (count > 1.5 ? 0.42 : 0.0), sin(a1) * (count > 1.5 ? 0.16 : 0.0));
    vec2 c2 = vec2(cos(a2) * 0.42, sin(a2) * 0.16);
    float d1 = 1.0 - smoothstep(0.12, 0.32, length(p - c1));
    float d2 = count > 1.5 ? (1.0 - smoothstep(0.12, 0.32, length(p - c2))) : 0.0;
    float alpha = clamp(d1 + d2, 0.0, 1.0);
    if (alpha < 0.02) discard;
    float core = (1.0 - smoothstep(0.0, 0.14, length(p - c1))) + (count > 1.5 ? (1.0 - smoothstep(0.0, 0.14, length(p - c2))) : 0.0);
    vec3 col = mix(vec3(0.56, 0.38, 1.04), vec3(1.22, 1.12, 1.28), clamp(core, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha * 0.96);
  }
}
`;

/**
 * Energy links connecting Bagua pillars, Thunder Prison ponds, and Starry Array death chains.
 * aLinkMeta: x=mode (0=bagua gold rope, 1=thunder prison arc, 2=starry link), y=lifeRatio, z=seed, w=len
 */
export const ARRAY_LINK_VERT = /* glsl */ `
attribute vec4 aLinkMeta;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aLinkMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ARRAY_LINK_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  float mode = vMeta.x;
  float life = clamp(vMeta.y, 0.0, 1.0);
  float seed = vMeta.z;
  float y = vUv.y * 2.0 - 1.0;

  if (mode < 0.5) {
    // Pulsing gilt rune beam between Bagua pillars with dark sumi rim
    float pulse = 0.76 + 0.24 * sin(vUv.x * 16.0 - uTime * 7.5 + seed);
    float outer = 1.0 - smoothstep(0.38, 0.98, abs(y));
    float mid = 1.0 - smoothstep(0.14, 0.62, abs(y));
    float core = 1.0 - smoothstep(0.0, 0.24, abs(y));
    float endF = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    vec3 col = mix(vec3(0.07, 0.05, 0.04), vTint * 0.88, mid);
    col = mix(col, vec3(1.02, 0.86, 0.36), core * 0.86);
    gl_FragColor = vec4(min(col, vec3(1.06)), clamp(max(outer * 0.68, mid * 0.94 + core * 0.96) * pulse * endF * life, 0.0, 0.98));
  } else if (mode < 1.5) {
    // Crackling violet-white electric fence between Thunder Prison ponds with deep indigo halo
    float jig = sin(vUv.x * 18.0 - uTime * 30.0 + seed) * 0.34;
    float outer = 1.0 - smoothstep(0.24, 0.66, abs(y - jig));
    float arc = 1.0 - smoothstep(0.0, 0.30, abs(y - jig));
    float core = 1.0 - smoothstep(0.0, 0.12, abs(y - jig));
    vec3 col = mix(vec3(0.06, 0.04, 0.14), vec3(0.54, 0.34, 0.92), arc);
    col = mix(col, vec3(1.04, 0.96, 1.08), core * 0.88);
    gl_FragColor = vec4(min(col, vec3(1.08)), clamp(max(outer * 0.72, arc * 0.96) * life, 0.0, 0.98));
  } else {
    // Shimmering golden constellation link on Starry Array kill relay
    float outer = 1.0 - smoothstep(0.24, 0.76, abs(y));
    float core = 1.0 - smoothstep(0.0, 0.34, abs(y));
    float dash = smoothstep(0.12, 0.48, sin(vUv.x * 20.0 - uTime * 12.0));
    vec3 col = mix(vec3(0.06, 0.06, 0.10), vTint * 0.92, core);
    col = mix(col, vec3(1.02, 0.90, 0.44), core * dash * 0.82);
    gl_FragColor = vec4(min(col, vec3(1.06)), clamp(max(outer * 0.56, core * mix(0.50, 1.0, dash)) * life * 0.94, 0.0, 0.96));
  }
}
`;

/**
 * Twin Orbit Ring (两仪旋灵阵): dual swirling yin-yang silk ribbons + two luminous jade-gold pearls.
 */
export const TWIN_ORBIT_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);
  float bandHalo = 1.0 - smoothstep(0.04, 0.145, abs(r - 0.86));
  float band = 1.0 - smoothstep(0.0, 0.088, abs(r - 0.86));
  float wave = 0.5 + 0.5 * sin(ang * 2.0 - uTime * 4.5);
  vec2 orb1 = vec2(cos(uTime * 2.25) * 0.86, sin(uTime * 2.25) * 0.86);
  vec2 orb2 = -orb1;
  float g1Halo = 1.0 - smoothstep(0.10, 0.22, length(p - orb1));
  float g2Halo = 1.0 - smoothstep(0.10, 0.22, length(p - orb2));
  float g1 = 1.0 - smoothstep(0.04, 0.14, length(p - orb1));
  float g2 = 1.0 - smoothstep(0.04, 0.14, length(p - orb2));
  float fg = clamp(band * (0.64 + wave * 0.36) + (g1 + g2), 0.0, 1.0);
  vec3 cRing = mix(vec3(0.10, 0.56, 0.54), vec3(0.94, 0.72, 0.24), wave);
  vec3 col = mix(vec3(0.04, 0.07, 0.08), cRing, smoothstep(0.08, 0.55, band));
  col = mix(col, vec3(1.02, 0.96, 0.78), clamp(g1 + g2, 0.0, 1.0) * 0.88);
  float alpha = clamp(max(bandHalo * 0.68 + (g1Halo + g2Halo) * 0.52, fg * 0.96), 0.0, 0.96);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.06)), alpha);
}
`;

/**
 * v3.3 Back Regalia Billboard (流霞仙绫 / 金丹圆光轮 / 六翼·十翼剑羽 / 重轮天命神环·紫金仙冠)
 * Centered on measured immortal.png shoulder/back anatomy so it stays locked when facing flips.
 */
export const IMMORTAL_HALO_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const IMMORTAL_HALO_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFormTier;
uniform float uMoveAmt;
uniform float uLevelBurst;
uniform vec3 uSchoolColor;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float t1 = clamp(uFormTier, 0.0, 1.0);
  float t2 = clamp(uFormTier - 1.0, 0.0, 1.0);
  float t3 = clamp(uFormTier - 2.0, 0.0, 1.0);
  float t4 = clamp(uFormTier - 3.0, 0.0, 1.0);
  float boost = clamp(uLevelBurst, 0.0, 1.0);

  if (t1 < 0.02 && boost < 0.02) discard;

  vec3 sDir = normalize(max(uSchoolColor, vec3(0.05)));
  vec3 vividSchool = clamp(mix(sDir * 1.18, uSchoolColor * 1.35, 0.25), vec3(0.0), vec3(1.22));
  vec3 brightGold = vec3(1.18, 0.96, 0.46);
  vec3 paleWhiteGold = vec3(1.22, 1.16, 0.88);
  vec3 coreGlowCol = mix(vividSchool, brightGold, 0.36);

  vec3 accCol = vec3(0.0);
  float accA = 0.0;

  vec2 hp = p - vec2(0.0, 0.04);
  float r = length(hp);
  float ang = atan(hp.y, hp.x);

  // 1) Tier 1+: Soft breathing elemental spirit-qi aura behind shoulders
  if (t1 > 0.01 || boost > 0.02) {
    float auraR = 0.50 + 0.10 * t2 + 0.12 * t4 + 0.04 * sin(uTime * 2.2) + 0.12 * boost;
    float auraNoise = fbm(vec2(hp.x * 3.8, hp.y * 4.2 - uTime * 1.4));
    float auraFade = (1.0 - smoothstep(0.05, auraR, r)) * (0.65 + 0.35 * auraNoise);
    float aAura = clamp(auraFade * (0.20 * t1 + 0.10 * t2 + 0.12 * t3 + 0.10 * t4 + 0.28 * boost), 0.0, 0.46);
    if (aAura > 0.01) {
      accCol = mix(vividSchool, coreGlowCol, 0.4 * (1.0 - smoothstep(0.0, 0.35, r)));
      accA = aAura;
    }
  }

  // 2) Tier 4: 16 Rotating Divine Sun-Mandala God-Rays (化神万丈神曦) behind the 9-sword array
  if (t4 > 0.01) {
    float rayAng = ang - uTime * 0.24;
    float rayWave = pow(0.5 + 0.5 * cos(rayAng * 16.0), 4.0);
    float rayAlt = pow(0.5 + 0.5 * cos((rayAng + 0.1963) * 8.0), 3.0);
    float rayLen = 0.68 + 0.26 * rayAlt + 0.05 * sin(uTime * 3.0 + rayAng * 6.0);
    float rayMask = smoothstep(0.20, 0.34, r) * (1.0 - smoothstep(0.32, rayLen, r)) * (rayWave * 0.72 + rayAlt * 0.28);
    float aRay = clamp(rayMask * 0.56 * t4, 0.0, 0.58);
    if (aRay > 0.01) {
      vec3 rCol = mix(vividSchool, brightGold, smoothstep(0.26, 0.78, r));
      rCol = mix(rCol, paleWhiteGold, smoothstep(0.22, 0.42, r) * rayWave * 0.48);
      accCol = mix(accCol, rCol, clamp(aRay / max(0.01, accA + aRay), 0.0, 1.0));
      accA = min(0.92, accA + aRay * (1.0 - accA * 0.55));
    }
  }

  // 3) Tier 3+: Soft-feathered translucent curving elemental light-plumes flanking the sword wing fan
  if (t3 > 0.01) {
    vec2 mp = vec2(abs(p.x), p.y - 0.04);
    float breath = sin(uTime * 2.5) * 0.035 + uMoveAmt * 0.05 + boost * 0.06;
    float plumeGlow = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float xSpan = smoothstep(0.18, 0.30, mp.x) * (1.0 - smoothstep(0.68 + fi * 0.05, 0.88 + fi * 0.05, mp.x));
      float curveY = (0.14 - fi * 0.14) + (0.28 - fi * 0.12) * pow(max(0.0, mp.x - 0.16), 1.15)
        + sin(mp.x * 7.5 - uTime * 2.8 + fi * 1.4) * (0.028 + breath * 0.4);
      float dist = abs(mp.y - curveY);
      float w = mix(0.058, 0.018, smoothstep(0.22, 0.86, mp.x));
      float pSoft = (1.0 - smoothstep(0.0, w * 1.65, dist)) * xSpan;
      float pCore = (1.0 - smoothstep(0.0, w * 0.48, dist)) * xSpan;
      plumeGlow = max(plumeGlow, pSoft * 0.55 + pCore * 0.45);
    }
    if (plumeGlow > 0.02) {
      float ap = clamp(plumeGlow * 0.58 * t3, 0.0, 0.62);
      vec3 pc = mix(vividSchool, brightGold, smoothstep(0.45, 0.92, plumeGlow));
      accCol = mix(accCol, pc, clamp(ap / max(0.01, accA + ap), 0.0, 1.0));
      accA = min(0.92, accA + ap * (1.0 - accA * 0.5));
    }
  }

  // 4) Tier 2+: Luminous rotating Golden-Core Dharma Ring + 8 glowing spirit pearls
  if (t2 > 0.01) {
    float rIn = 0.33;
    float rOut = 0.415;
    float w1 = (1.0 - smoothstep(0.0, 0.022, abs(r - rIn)));
    float w1Soft = (1.0 - smoothstep(0.0, 0.052, abs(r - rIn))) * 0.42;
    float w2 = (1.0 - smoothstep(0.0, 0.020, abs(r - rOut)));
    float w2Soft = (1.0 - smoothstep(0.0, 0.048, abs(r - rOut))) * 0.38;
    float seg = 0.38 + 0.62 * smoothstep(0.05, 0.45, sin((ang - uTime * 0.52) * 8.0));
    float spoke = (1.0 - smoothstep(0.0, 0.085, abs(sin((ang - uTime * 0.52) * 4.0))))
      * smoothstep(rIn - 0.01, rIn + 0.015, r) * (1.0 - smoothstep(rOut - 0.015, rOut + 0.01, r));
    float ringAmt = max(max(w1, w2 * seg), max(spoke * 0.85, max(w1Soft, w2Soft) * 0.72)) * t2;
    float ringCore = max(max(w1, w2 * seg), spoke * 0.75) * t2;
    if (ringAmt > 0.02) {
      vec3 rc = mix(vividSchool, brightGold, smoothstep(0.18, 0.75, ringCore));
      rc = mix(rc, paleWhiteGold, smoothstep(0.75, 0.98, ringCore) * 0.55);
      float ra = clamp(ringAmt * 0.82, 0.0, 0.86);
      accCol = mix(accCol, rc, clamp(ra / max(0.01, accA + ra), 0.0, 1.0));
      accA = max(accA, ra);
    }

    // 8 pulsing dharma pearls
    float pStep = 0.78539816;
    float pRot = mod(ang - uTime * 0.52 + pStep * 0.5, pStep) - pStep * 0.5;
    vec2 pearlP = vec2(cos(pRot), sin(pRot)) * r;
    float pd = length(pearlP - vec2(0.455, 0.0));
    float pGlow = (1.0 - smoothstep(0.0, 0.048, pd)) * t2;
    float pCore = (1.0 - smoothstep(0.0, 0.020, pd)) * t2;
    if (pGlow > 0.02) {
      vec3 pc = mix(vividSchool, paleWhiteGold, smoothstep(0.15, 0.75, pCore));
      float pa = clamp(pGlow * 0.88, 0.0, 0.94);
      accCol = mix(accCol, pc, pa);
      accA = max(accA, pa);
    }
  }

  // 5) Tier 3+: Counter-rotating Astral Rune Ring (r = 0.51)
  if (t3 > 0.01) {
    float rAst = 0.51;
    float segA = smoothstep(0.10, 0.42, sin((ang + uTime * 0.68) * 10.0));
    float astCore = (1.0 - smoothstep(0.0, 0.016, abs(r - rAst))) * segA * t3;
    float astGlow = (1.0 - smoothstep(0.0, 0.042, abs(r - rAst))) * segA * 0.48 * t3;
    float astAmt = max(astCore, astGlow);
    if (astAmt > 0.02) {
      vec3 ac = mix(vividSchool, paleWhiteGold, smoothstep(0.25, 0.85, astCore));
      accCol = mix(accCol, ac, clamp(astAmt * 0.85, 0.0, 0.9));
      accA = max(accA, astAmt * 0.82);
    }
  }

  // 6) Tier 4: Blazing outer 12-arc Celestial Astrolabe Ring (r = 0.64) + 12 starlight nodes
  if (t4 > 0.01) {
    float rRing = 0.64 + 0.012 * sin(uTime * 2.1);
    float seg4 = 0.35 + 0.65 * smoothstep(0.08, 0.40, sin((ang + uTime * 0.42) * 12.0));
    float c4 = (1.0 - smoothstep(0.0, 0.018, abs(r - rRing))) * seg4 * t4;
    float g4 = (1.0 - smoothstep(0.0, 0.048, abs(r - rRing))) * seg4 * 0.44 * t4;
    float m4 = max(c4, g4);
    if (m4 > 0.02) {
      vec3 rc4 = mix(vividSchool, brightGold, smoothstep(0.12, 0.72, c4));
      rc4 = mix(rc4, paleWhiteGold, c4 * 0.45);
      accCol = mix(accCol, rc4, clamp(m4 * 0.88, 0.0, 0.92));
      accA = max(accA, m4 * 0.85);
    }
    float aStep = 0.52359878;
    float rotA = mod(ang + uTime * 0.42 + aStep * 0.5, aStep) - aStep * 0.5;
    vec2 nodeP = vec2(cos(rotA), sin(rotA)) * r;
    float nd = length(nodeP - vec2(rRing, 0.0));
    float nGlow = (1.0 - smoothstep(0.0, 0.046, nd)) * t4;
    float nCore = (1.0 - smoothstep(0.0, 0.019, nd)) * t4;
    if (nGlow > 0.02) {
      vec3 nc = mix(brightGold, paleWhiteGold, smoothstep(0.15, 0.75, nCore));
      accCol = mix(accCol, nc, nGlow * 0.92);
      accA = max(accA, nGlow * 0.92);
    }
  }

  // 7) Tier 1+: Flowing translucent elemental S-curve qi wisps (no dark cartoon outline!)
  if (t1 > 0.01 || boost > 0.02) {
    float rStrength = max(t1, boost * 0.85);
    float ax = abs(p.x);
    float span = smoothstep(0.14, 0.25, ax) * (1.0 - smoothstep(0.76, 0.94, ax));
    float flutter = (0.04 + 0.04 * uMoveAmt) * sin(ax * 10.5 - uTime * 4.0 + 0.5);
    float yWisp = 0.08 - 0.14 * smoothstep(0.18, 0.65, ax) + 0.14 * smoothstep(0.54, 0.92, ax) + flutter;
    float wWidth = mix(0.048, 0.014, smoothstep(0.20, 0.90, ax));
    float dW = abs(p.y - yWisp);
    float wGlow = (1.0 - smoothstep(0.0, wWidth * 1.9, dW)) * span * rStrength;
    float wCore = (1.0 - smoothstep(0.0, wWidth * 0.52, dW)) * span * rStrength;
    if (wGlow > 0.02) {
      vec3 wc = mix(vividSchool, brightGold, smoothstep(0.15, 0.75, wCore) * (0.35 + 0.25 * t2));
      float wa = clamp(wGlow * 0.52 + wCore * 0.34, 0.0, 0.72);
      accCol = mix(accCol, wc, clamp(wa / max(0.01, accA + wa), 0.0, 1.0));
      accA = max(accA, wa);
    }
  }

  // 8) Rising glowing spirit fireflies / starlight sparks (count scales with tier)
  int sparkCount = t4 > 0.2 ? 12 : t3 > 0.2 ? 10 : 6;
  for (int i = 0; i < 12; i++) {
    if (i >= sparkCount) break;
    float fi = float(i);
    float phase = fract(uTime * (0.32 + 0.06 * mod(fi, 4.0)) + fi * 0.371);
    float sx = sin(fi * 2.399 + uTime * (1.2 + mod(fi, 3.0) * 0.35)) * (0.28 + 0.32 * mod(fi, 3.0) * 0.5);
    float sy = -0.34 + phase * 0.92;
    float fade = sin(phase * 3.14159265);
    float sd = length(p - vec2(sx, sy));
    float sRad = 0.016 + 0.014 * (t4 + boost * 0.6);
    float spGlow = (1.0 - smoothstep(0.0, sRad * 2.2, sd)) * fade * (0.65 + 0.35 * max(t1, boost));
    float spCore = (1.0 - smoothstep(0.0, sRad * 0.65, sd)) * fade;
    if (spGlow > 0.02) {
      vec3 sc = mix(vividSchool, paleWhiteGold, smoothstep(0.1, 0.7, spCore) * 0.75 + mod(fi, 2.0) * 0.25);
      accCol = mix(accCol, sc, clamp(spGlow * 0.9, 0.0, 0.95));
      accA = max(accA, clamp(spGlow * 0.92, 0.0, 0.95));
    }
  }

  if (accA < 0.02) discard;
  gl_FragColor = vec4(min(accCol, vec3(1.24)), clamp(accA, 0.0, 0.92));
}
`;

/**
 * v3.4 Grounded Immortal Pedestal (莲座法台):
 * Luminous school-tinted compass -> 8-petal lotus -> 12-petal sword lotus -> Nine-Palace ring + cloud mist + pulse wave.
 */
export const IMMORTAL_PEDESTAL_FRAG = /* glsl */ `
uniform float uTime;
uniform float uFormTier;
uniform vec3 uSchoolColor;
uniform float uLevelBurst;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);

  float t1 = clamp(uFormTier, 0.0, 1.0);
  float t2 = clamp(uFormTier - 1.0, 0.0, 1.0);
  float t3 = clamp(uFormTier - 2.0, 0.0, 1.0);
  float t4 = clamp(uFormTier - 3.0, 0.0, 1.0);
  float boost = clamp(uLevelBurst, 0.0, 1.0);

  if (t1 < 0.02 && boost < 0.02) discard;

  vec3 sDir = normalize(max(uSchoolColor, vec3(0.05)));
  vec3 vividSchool = clamp(mix(sDir * 1.18, uSchoolColor * 1.32, 0.24), vec3(0.0), vec3(1.22));
  vec3 brightGold = vec3(1.16, 0.94, 0.44);
  vec3 paleGold = vec3(1.22, 1.14, 0.80);
  vec3 baseMix = mix(vividSchool, brightGold, 0.36);

  vec3 col = vividSchool * 0.45;
  float alpha = 0.0;

  // Outward-expanding Spirit-Qi Pulse Wave (Tier 1+)
  if (t1 > 0.01 || boost > 0.02) {
    float waveP = fract(uTime * 0.42);
    float waveR = mix(0.22, 0.96, waveP);
    float waveFade = (1.0 - waveP) * sin(waveP * 3.14159265);
    float waveRing = (1.0 - smoothstep(0.0, 0.065, abs(r - waveR))) * waveFade * (0.45 + 0.35 * t3 + 0.3 * boost);
    if (waveRing > 0.01) {
      col = mix(col, mix(vividSchool, paleGold, 0.35), clamp(waveRing, 0.0, 1.0));
      alpha = max(alpha, waveRing * 0.68);
    }
  }

  // Tier 1+: Rotating luminous school compass ring (r = 0.38) + 4 cardinal ticks
  if (t1 > 0.01 || boost > 0.02) {
    float s1 = max(t1, boost * 0.8);
    float ringGlow = (1.0 - smoothstep(0.0, 0.062, abs(r - 0.38))) * 0.48;
    float ringCore = 1.0 - smoothstep(0.0, 0.022, abs(r - 0.38));
    float ticks = (1.0 - smoothstep(0.0, 0.085, abs(sin((ang + uTime * 0.48) * 2.0))))
      * smoothstep(0.32, 0.35, r) * (1.0 - smoothstep(0.42, 0.47, r));
    float mAmt = max(max(ringCore, ringGlow), ticks * 0.9) * s1;
    float mCore = max(ringCore, ticks * 0.85) * s1;
    vec3 c1 = mix(vividSchool, paleGold, smoothstep(0.25, 0.85, mCore) * 0.42);
    col = mix(col, c1, clamp(mAmt, 0.0, 1.0));
    alpha = max(alpha, mAmt * 0.86);
  }

  // Tier 2+: 8-petal glowing elemental Golden Lotus Dharma Seat (r = 0.50)
  if (t2 > 0.01) {
    float petalR = 0.33 + 0.17 * pow(abs(cos((ang - uTime * 0.38) * 4.0)), 0.72);
    float pGlow = (1.0 - smoothstep(0.0, 0.056, abs(r - petalR))) * 0.65;
    float pCore = 1.0 - smoothstep(0.0, 0.020, abs(r - petalR));
    float pFill = (1.0 - smoothstep(0.28, petalR, r)) * smoothstep(0.16, 0.30, r) * 0.36;
    vec3 c2 = mix(vividSchool, brightGold, smoothstep(0.20, 0.78, pCore) * 0.75);
    float a2 = max(max(pGlow, pCore * 0.95), pFill) * t2;
    if (pFill > 0.02 && alpha < pFill) col = mix(col, vividSchool, pFill * 0.8);
    col = mix(col, c2, clamp(max(pGlow, pCore) * t2, 0.0, 1.0));
    alpha = max(alpha, a2);
  }

  // Tier 3+: Counter-rotating 12-petal Sword Lotus (r = 0.68) + soft swirling cloud mist
  if (t3 > 0.01) {
    float mistN = fbm(vec2(p.x * 4.5 + uTime * 0.35, p.y * 4.5 - uTime * 0.25));
    float mist = (1.0 - smoothstep(0.12, 0.56, r)) * smoothstep(0.32, 0.78, mistN) * 0.34 * t3;
    if (mist > 0.02) {
      col = mix(col, mix(vividSchool, paleGold, 0.45), mist);
      alpha = max(alpha, mist);
    }
    float petal12 = 0.51 + 0.18 * pow(abs(sin((ang + uTime * 0.34) * 6.0)), 0.62);
    float g12 = (1.0 - smoothstep(0.0, 0.052, abs(r - petal12))) * 0.58;
    float c12 = 1.0 - smoothstep(0.0, 0.019, abs(r - petal12));
    vec3 col12 = mix(vividSchool, brightGold, smoothstep(0.15, 0.72, c12) * 0.65);
    col = mix(col, col12, clamp(max(g12, c12) * t3, 0.0, 1.0));
    alpha = max(alpha, max(g12, c12 * 0.92) * t3);
  }

  // Tier 4: Nine-Palace constellation ring (r = 0.86) + 8 comet-tailed orbiting spirit pearls
  if (t4 > 0.01) {
    float dash4 = 0.34 + 0.66 * smoothstep(0.06, 0.34, sin(ang * 9.0 - uTime * 0.52));
    float g4 = (1.0 - smoothstep(0.0, 0.050, abs(r - 0.86))) * dash4 * 0.56 * t4;
    float c4 = (1.0 - smoothstep(0.0, 0.020, abs(r - 0.86))) * dash4 * t4;
    col = mix(col, mix(vividSchool, brightGold, smoothstep(0.18, 0.75, c4) * 0.68), clamp(max(g4, c4), 0.0, 1.0));
    alpha = max(alpha, max(g4, c4 * 0.92));

    float pStep = 0.78539816;
    float mRot = mod(ang + uTime * 0.72 + pStep * 0.5, pStep) - pStep * 0.5;
    float tailMask = smoothstep(-0.34, 0.0, mRot) * step(mRot, 0.04) * (1.0 - smoothstep(0.0, 0.032, abs(r - 0.86)));
    vec2 moteP = vec2(cos(mRot), sin(mRot)) * r;
    float md = length(moteP - vec2(0.86, 0.0));
    float moteGlow = (1.0 - smoothstep(0.0, 0.052, md)) * t4;
    float moteCore = (1.0 - smoothstep(0.0, 0.020, md)) * t4;
    float comet = max(tailMask * 0.58 * t4, moteGlow);
    col = mix(col, mix(vividSchool, paleGold, smoothstep(0.1, 0.75, moteCore)), clamp(comet, 0.0, 1.0));
    alpha = max(alpha, clamp(comet * 0.96, 0.0, 0.96));
  }

  // Ground surge during level-up
  if (boost > 0.02) {
    float flare = (1.0 - smoothstep(0.05, 0.72, r)) * boost * 0.44;
    col = mix(col, mix(baseMix, paleGold, 0.65), flare);
    alpha = max(alpha, flare);
  }

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.24)), clamp(alpha, 0.0, 0.94));
}
`;

/**
 * v3.4 Ascension Sky Pillar (破境冲天光柱):
 * Vivid school-colored outer sheath, radiant golden core, dual helical ribbons, sparks & torsoWindow cutout.
 */
export const ASCENSION_PILLAR_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const ASCENSION_PILLAR_FRAG = /* glsl */ `
uniform float uTime;
uniform float uBurst;
uniform vec3 uSchoolColor;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  float b = clamp(uBurst, 0.0, 1.0);
  if (b < 0.01) discard;

  float x = (vUv.x - 0.5) * 2.0; // -1..1
  float y = vUv.y;               // 0 base -> 1 sky
  float ax = abs(x);

  float halfW = mix(0.68, 0.24, smoothstep(0.0, 0.95, y)) * (0.74 + 0.34 * b);
  float vFade = smoothstep(0.0, 0.06, y) * (1.0 - smoothstep(0.58, 1.0, y));

  float outerVeil = 1.0 - smoothstep(halfW * 0.70, halfW * 1.28, ax);
  float body = 1.0 - smoothstep(0.0, halfW, ax);
  float core = 1.0 - smoothstep(0.0, halfW * 0.34, ax);

  // Dual upward-spiraling helical energy ribbons
  float helixA = sin(y * 15.0 - uTime * 7.5);
  float helixB = sin(y * 15.0 - uTime * 7.5 + 3.14159265);
  float ribX = halfW * 0.74;
  float ribbonA = (1.0 - smoothstep(0.015, 0.14, abs(x - helixA * ribX))) * smoothstep(0.0, 0.30, cos(y * 15.0 - uTime * 7.5) + 0.45);
  float ribbonB = (1.0 - smoothstep(0.015, 0.14, abs(x - helixB * ribX))) * smoothstep(0.0, 0.30, cos(y * 15.0 - uTime * 7.5 + 3.14159265) + 0.45);
  float ribbons = clamp(ribbonA + ribbonB, 0.0, 1.0);

  // Dense rising starlight motes & flowing energy grain
  float streaks = fbm(vec2(x * 8.0, y * 10.0 - uTime * 5.6));
  vec2 mg = vec2(vUv.x * 13.0, vUv.y * 26.0 - uTime * 8.8);
  vec2 mid = floor(mg);
  vec2 mf = fract(mg) - 0.5;
  float mh = hash21(mid + 5.7);
  float mote = step(0.79, mh) * (1.0 - smoothstep(0.03, 0.20, length(mf))) * (1.0 - smoothstep(halfW * 0.28, halfW * 1.18, ax));

  // Warm grounded base flare + torsoWindow cutout keeping the evolved character crisp inside
  float baseFlare = (1.0 - smoothstep(0.0, 0.20, y)) * (1.0 - smoothstep(0.22, 0.96, ax));
  float torsoWindow = (1.0 - smoothstep(0.0, 0.36, ax)) * smoothstep(0.01, 0.06, y) * (1.0 - smoothstep(0.11, 0.26, y));

  vec3 sDir = normalize(max(uSchoolColor, vec3(0.05)));
  vec3 vividSchool = clamp(mix(sDir * 1.20, uSchoolColor * 1.32, 0.22), vec3(0.0), vec3(1.22));
  vec3 gold = vec3(1.18, 0.95, 0.46);
  vec3 paleGold = vec3(1.24, 1.18, 0.88);
  vec3 sheathHue = mix(vividSchool, gold, 0.34);

  vec3 col = mix(vividSchool * 0.72, sheathHue, smoothstep(0.08, 0.64, body * (0.76 + 0.44 * streaks)));
  col = mix(col, gold, clamp(core * 0.55 + ribbons * 0.42, 0.0, 0.85));
  col = mix(col, paleGold, clamp(core * 0.52 + ribbons * 0.48 + mote * 0.92 + baseFlare * 0.48, 0.0, 1.0));

  float coreAlpha = outerVeil * 0.24 + body * 0.44 + core * 0.26 + baseFlare * 0.38;
  float alpha = clamp((coreAlpha * (1.0 - 0.72 * torsoWindow) + ribbons * 0.62 + mote * 0.88) * vFade * b, 0.0, 0.82);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.24)), alpha);
}
`;

/**
 * 3D Battlefield Loot Pillar Beacon (1 InstancedMesh draw call for all active drops).
 * aLootMeta: x = rarityRank (0..5), y = age, z = seed, w = heightScale
 */
export const LOOT_PILLAR_VERT = /* glsl */ `
attribute vec4 aLootMeta;
attribute vec3 aTint;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vUv = uv;
  vMeta = aLootMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const LOOT_PILLAR_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  float rank = vMeta.x;
  float seed = vMeta.z;
  float pulse = 0.84 + 0.16 * sin(uTime * 5.2 + seed);
  float bottomGlow = (1.0 - smoothstep(0.0, 0.22, vUv.y));
  float vFade = smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.18, 1.0, vUv.y));
  float edge = 0.45 + 0.55 * sin(vUv.x * 6.28318 * 2.0 + uTime * 2.4 + seed);
  float highTier = smoothstep(2.5, 5.0, rank);
  float intensity = mix(0.68, 1.18, highTier) * pulse;
  vec3 core = mix(vTint, vec3(1.16, 1.08, 0.82), clamp(bottomGlow * 0.72 + highTier * 0.28, 0.0, 1.0));
  float alpha = clamp((vFade * (0.44 + 0.36 * edge) + bottomGlow * 0.65) * mix(0.62, 0.94, highTier), 0.0, 0.94);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(core * intensity, vec3(1.20)), alpha);
}
`;


/**
 * v6.0 Song-Yuan carved 3D architecture shader (platforms, stairs, paifang pillars, walls, crags)
 * Includes directional ink-rim lighting, Xuan-paper micro-grain, and foreground occlusion fade!
 */
export const ARCH_STONE_VERT = /* glsl */ `
attribute vec3 aColorTint;
attribute float aMatType;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTint;
varying float vMatType;
varying vec2 vUv;
void main() {
  vTint = aColorTint;
  vMatType = aMatType;
  vUv = uv;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ARCH_STONE_FRAG = /* glsl */ `
uniform vec3 uPlayerPos;
uniform vec3 uFogColor;
uniform float uDarkMix;
uniform sampler2D uFacadeTex;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTint;
varying float vMatType;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec3 lightDir = normalize(vec3(0.45, 0.85, 0.42));
  vec3 nrm = normalize(vNormal);
  float ndl = max(0.0, dot(nrm, lightDir));
  vec3 baseCol = vTint;

  if (vMatType > 2.5) {
    // 3: Song-Yuan building facade wall (青砖勒脚 + 粉墙木构 + 彩绘额枋斗拱 + 檐下暗影带)
    if (abs(nrm.y) < 0.7) {
      vec3 fac = texture2D(uFacadeTex, vec2(vUv.x * 2.0, vUv.y)).rgb;
      float microGrain = (fbm(vWorldPos.xz * 0.35 + vWorldPos.y * 0.25) - 0.5) * 0.06;
      baseCol = vTint * fac * (mix(0.54, 1.04, ndl) + microGrain);
    } else {
      float topGrain = (fbm(vWorldPos.xz * 0.38) - 0.5) * 0.08;
      baseCol = vTint * (mix(0.48, 0.92, ndl) + topGrain);
    }
  } else if (vMatType > 1.5) {
    // 2: Warm horizontal timber floorboards (decks/bridges) & lacquered cylindrical columns (vertical sides)
    if (abs(nrm.y) > 0.6) {
      float plankSeam = smoothstep(0.44, 0.50, abs(fract(vWorldPos.x * 1.15) - 0.5)) * 0.24;
      float boardCross = smoothstep(0.48, 0.50, abs(fract(vWorldPos.z * 0.22 + floor(vWorldPos.x * 1.15) * 0.37) - 0.5)) * 0.14;
      float grain = (fbm(vec2(vWorldPos.x * 0.35, vWorldPos.z * 2.4)) - 0.5) * 0.14;
      float toneVar = (hash21(vec2(floor(vWorldPos.x * 1.15), 1.3)) - 0.5) * 0.10;
      float woodShade = mix(0.50, 0.98, ndl) + grain + toneVar - plankSeam - boardCross;
      baseCol = vTint * woodShade;
    } else {
      float vGrain = (fbm(vec2(vUv.x * 10.0, vWorldPos.y * 0.85)) - 0.5) * 0.12;
      float bottomAO = mix(0.76, 1.0, smoothstep(0.0, 0.14, vUv.y));
      float topAO = mix(1.0, 0.72, smoothstep(0.86, 1.0, vUv.y));
      float stoneBaseMix = (1.0 - smoothstep(0.08, 0.13, vUv.y));
      vec3 lacquer = vTint * (mix(0.48, 1.02, ndl) + vGrain) * bottomAO * topAO;
      vec3 drumStone = vec3(0.66, 0.65, 0.62) * mix(0.50, 0.96, ndl);
      baseCol = mix(lacquer, drumStone, stoneBaseMix * 0.55);
    }
  } else if (vMatType > 0.5) {
    // 1: Song-Yuan axe-cut ink rock (斧劈皴) for cliffs, crags & cave archways (no square tiles!)
    float strata = (fbm(vec2(vWorldPos.x * 0.22 + vWorldPos.z * 0.22, vWorldPos.y * 0.08)) - 0.5) * 0.24;
    float crackField = abs(fbm(vec2(vWorldPos.x * 0.48 - vWorldPos.z * 0.38, vWorldPos.y * 0.14)) - 0.5);
    float fissure = (1.0 - smoothstep(0.0, 0.065, crackField)) * 0.28;
    float mossMask = smoothstep(0.55, 0.92, nrm.y) * smoothstep(0.35, 0.72, fbm(vWorldPos.xz * 0.18));
    float rockShade = mix(0.38, 0.94, ndl) + strata - fissure;
    baseCol = mix(vTint * rockShade, mix(vTint, vec3(0.24, 0.36, 0.30), 0.48) * mix(0.55, 0.96, ndl), mossMask * 0.52);
  } else {
    // 0: Carved Song-Yuan architecture stone plinths, stairs, fortress walls & balustrades
    float grain = (fbm(vWorldPos.xz * 0.42 + vWorldPos.y * 0.35) - 0.5) * 0.14;
    float edgeX = abs(fract(vWorldPos.x * 0.25) - 0.5);
    float edgeZ = abs(fract(vWorldPos.z * 0.25) - 0.5);
    float edgeY = abs(fract(vWorldPos.y * 0.5) - 0.5);
    float seam = max(smoothstep(0.46, 0.50, edgeX), max(smoothstep(0.46, 0.50, edgeZ), smoothstep(0.45, 0.50, edgeY))) * 0.22;
    float contactAO = mix(0.84, 1.0, smoothstep(0.0, 0.22, vUv.y));
    float baseShade = (mix(0.44, 0.96, ndl) + grain - seam) * contactAO;
    baseCol = vTint * baseShade;
  }

  vec3 fogged = mix(baseCol, uFogColor, smoothstep(130.0, 480.0, length(vWorldPos.xz - uPlayerPos.xz)) * 0.54);

  // Foreground occlusion fade when tall pillars/arches sit directly between camera and player
  float isTall = smoothstep(1.3, 2.2, vWorldPos.y);
  float inFrontZ = smoothstep(uPlayerPos.z + 0.6, uPlayerPos.z + 2.8, vWorldPos.z)
                 * (1.0 - smoothstep(cameraPosition.z - 5.0, cameraPosition.z, vWorldPos.z));
  float nearX = 1.0 - smoothstep(2.0, 5.4, abs(vWorldPos.x - uPlayerPos.x));
  float occFade = isTall * inFrontZ * nearX;
  float alpha = mix(1.0, 0.30, occFade);
  float maxBright = mix(0.86, 0.72, uDarkMix);
  gl_FragColor = vec4(min(fogged, vec3(maxBright)), alpha);
}
`;

/**
 * v7.1 Gilt architectural accents, Song-Yuan glowing lattice windows/doors (accentType 1) & hanging palace lanterns (accentType 2)
 */
export const ARCH_ACCENT_VERT = /* glsl */ `
attribute vec3 aColorTint;
attribute float aAccentType;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTint;
varying float vAccentType;
varying vec2 vUv;
void main() {
  vTint = aColorTint;
  vAccentType = aAccentType;
  vUv = uv;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ARCH_ACCENT_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uPlayerPos;
uniform sampler2D uLatticeTex;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTint;
varying float vAccentType;
varying vec2 vUv;
void main() {
  float pulse = 0.88 + 0.12 * sin(uTime * 3.2 + vWorldPos.x * 0.4 + vWorldPos.z * 0.3);
  float ndl = max(0.0, dot(normalize(vNormal), normalize(vec3(0.4, 0.9, 0.5))));
  vec3 col = vTint;

  if (vAccentType > 1.5) {
    // 2: Hanging Song-Yuan palace lantern (dark bronze caps + ribbed glowing vermilion-amber silk belly)
    float isCap = step(vUv.y, 0.14) + step(0.86, vUv.y);
    float rib = 0.78 + 0.22 * abs(sin(vUv.x * 12.56637));
    float core = 1.0 - smoothstep(0.0, 0.52, length(vUv - vec2(0.5, 0.5)));
    vec3 silk = mix(vec3(0.76, 0.20, 0.12), vTint * 1.18, clamp(core * 0.85 + 0.25, 0.0, 1.0)) * rib * pulse;
    silk = mix(silk, vec3(1.18, 1.02, 0.68), core * 0.52 * pulse);
    col = mix(silk, vec3(0.14, 0.10, 0.08), clamp(isCap, 0.0, 1.0));
  } else if (vAccentType > 0.5) {
    // 1: Song-Yuan carved wooden lattice window/door with warm translucent glowing paper panes
    vec3 tex = texture2D(uLatticeTex, vUv).rgb;
    float luma = dot(tex, vec3(0.299, 0.587, 0.114));
    float woodMask = 1.0 - smoothstep(0.24, 0.42, luma);
    vec3 paneGlow = tex * vTint * (1.02 + 0.14 * pulse);
    vec3 darkWood = tex * vec3(0.88, 0.78, 0.68) * (0.62 + 0.42 * ndl);
    col = mix(paneGlow, darkWood, woodMask);
  } else {
    // 0: Gilt ridge beam, finial, plaque border, beacon & brazier accents
    col = vTint * (0.68 + 0.44 * ndl) * pulse;
  }

  float isTall = smoothstep(1.3, 2.2, vWorldPos.y);
  float inFrontZ = smoothstep(uPlayerPos.z + 0.6, uPlayerPos.z + 2.8, vWorldPos.z)
                 * (1.0 - smoothstep(cameraPosition.z - 5.0, cameraPosition.z, vWorldPos.z));
  float nearX = 1.0 - smoothstep(2.0, 5.4, abs(vWorldPos.x - uPlayerPos.x));
  float occFade = isTall * inFrontZ * nearX;
  float alpha = mix(1.0, 0.25, occFade);
  gl_FragColor = vec4(min(col, vec3(1.18)), alpha);
}
`;

/**
 * v6.0 Swirling cyan-gold dimensional gateway disc for 山门传送阵 inside 云深仙镇
 */
export const TOWN_PORTAL_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  float swirl = sin(a * 4.0 + r * 9.0 - uTime * 2.6) * 0.5 + 0.5;
  float ringOuter = 1.0 - smoothstep(0.0, 0.06, abs(r - 0.92));
  float ringMid = 1.0 - smoothstep(0.0, 0.05, abs(r - 0.64));
  float core = 1.0 - smoothstep(0.0, 0.42, r);
  float discFade = 1.0 - smoothstep(0.88, 1.0, r);
  vec3 jade = vec3(0.22, 0.78, 0.74);
  vec3 gold = vec3(0.95, 0.78, 0.32);
  vec3 col = mix(vec3(0.08, 0.16, 0.20), jade, swirl * 0.72 + core * 0.42);
  col = mix(col, gold, clamp(ringOuter * 0.92 + ringMid * 0.65 + core * 0.28, 0.0, 1.0));
  float alpha = clamp((0.42 + swirl * 0.32 + ringOuter * 0.65 + core * 0.52) * discFade, 0.0, 0.94);
  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * v7.0 Vast Song-Yuan ocean / sea shader (沧溟海、血海、寒海、星海) with animated coastal surf foam
 */
export const OCEAN_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const OCEAN_FRAG = /* glsl */ `
uniform float uTime;
uniform float uArenaRadius;
uniform float uRimStyle;
uniform float uHasBay;
uniform vec3 uOceanDeep;
uniform vec3 uOceanShallow;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform vec3 uPlayerPos;
varying vec3 vWorldPos;
${NOISE_GLSL}

float oceanRimLimit(float ang, float rimStyle, float baseR) {
  if (rimStyle > 0.5 && rimStyle < 1.5) {
    return baseR * 0.955 + 7.5 * sin(ang * 3.0 + 0.7) + 4.5 * cos(ang * 5.0 - 0.4);
  }
  if (rimStyle >= 1.5 && rimStyle < 2.5) {
    float stepA = 0.78539816;
    float halfA = 0.39269908;
    float sec = mod(ang + halfA, stepA) - halfA;
    return (baseR * 0.935) / max(0.9238, cos(sec));
  }
  if (rimStyle >= 2.5) {
    return baseR * 0.905 + 11.5 * cos(ang * 4.0);
  }
  return baseR;
}

float oceanLandRim(float ang, float rimStyle, float baseR, float hasBay) {
  float r = oceanRimLimit(ang, rimStyle, baseR);
  if (hasBay > 0.5) {
    float d = atan(sin(ang + 0.78), cos(ang + 0.78));
    if (abs(d) < 0.62) {
      float t = 0.5 + 0.5 * cos((d / 0.62) * 3.14159265);
      r -= baseR * 0.27 * t * t;
    }
  }
  return r;
}

void main() {
  vec2 p = vWorldPos.xz;
  float dist = length(p);
  float ang = atan(p.y, p.x);

  float shoreR = oceanLandRim(ang, uRimStyle, uArenaRadius, uHasBay);
  float outFromShore = dist - shoreR;

  float w1 = fbm(p * 0.022 + vec2(uTime * 0.045, -uTime * 0.028));
  float w2 = fbm(p * 0.048 - vec2(uTime * 0.032, uTime * 0.055) + vec2(w1 * 1.1));
  float waveLines = sin(dist * 0.28 - uTime * 1.65 + w1 * 4.2) * 0.5 + 0.5;
  float sparkle = smoothstep(0.64, 0.90, fbm(vec2(p.x * 0.065 + uTime * 0.14, p.y * 0.19 - uTime * 0.09 + w1 * 2.2))) * (0.45 + 0.55 * w2);

  float shallowMask = 1.0 - smoothstep(-8.0, 62.0, outFromShore);
  vec3 seaCol = mix(uOceanDeep, uOceanShallow, clamp(shallowMask * 0.68 + w2 * 0.28 + waveLines * 0.14, 0.0, 1.0));
  seaCol = mix(seaCol, uFoamColor, sparkle * 0.26);

  // Rolling coastal surf foam bands hugging the shoreline and southeast bay
  float foamZone = (1.0 - smoothstep(0.0, 22.0, max(0.0, outFromShore))) * smoothstep(-10.0, 0.0, outFromShore);
  float surfWave = smoothstep(0.42, 0.84, sin(outFromShore * 0.85 - uTime * 2.1 + w1 * 3.0) * 0.5 + 0.5);
  float edgeFoam = (1.0 - smoothstep(0.0, 4.8, abs(outFromShore))) * (0.65 + 0.35 * w2);
  seaCol = mix(seaCol, uFoamColor, clamp(edgeFoam * 0.82 + foamZone * surfWave * 0.56, 0.0, 0.86));

  float camDist = length(p - uPlayerPos.xz);
  float fogMix = smoothstep(220.0, 820.0, camDist) * 0.78;
  seaCol = mix(seaCol, uFogColor, fogMix);
  gl_FragColor = vec4(min(seaCol, vec3(0.88)), 0.96);
}
`;

/**
 * v7.1 Batched Song-Yuan glazed tiled roofs (uRoofTex + 瓦当, aRoofStyle=0) & axe-cut mountain rock spires (aRoofStyle=1)
 */
export const ARCH_ROOF_VERT = /* glsl */ `
attribute vec3 aColorTint;
attribute float aRoofStyle;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTint;
varying vec2 vUv;
varying float vRoofStyle;
void main() {
  vTint = aColorTint;
  vRoofStyle = aRoofStyle;
  vUv = uv;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ARCH_ROOF_FRAG = /* glsl */ `
uniform vec3 uPlayerPos;
uniform vec3 uFogColor;
uniform float uDarkMix;
uniform sampler2D uRoofTex;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vTint;
varying vec2 vUv;
varying float vRoofStyle;
${NOISE_GLSL}

void main() {
  vec3 lightDir = normalize(vec3(0.42, 0.88, 0.38));
  vec3 nrm = normalize(vNormal);
  float ndl = max(0.0, dot(nrm, lightDir));
  vec3 baseCol = vTint;

  if (vRoofStyle > 0.5) {
    // 1: Song-Yuan axe-cut ink rock spire (zero glazed roof tiles on cliffs/crags/caves!)
    float strata = (fbm(vec2(vWorldPos.x * 0.24 + vWorldPos.z * 0.24, vWorldPos.y * 0.12)) - 0.5) * 0.26;
    float crackField = abs(fbm(vec2(vWorldPos.x * 0.52 - vWorldPos.z * 0.42, vWorldPos.y * 0.16)) - 0.5);
    float fissure = (1.0 - smoothstep(0.0, 0.075, crackField)) * 0.28;
    float moss = smoothstep(0.50, 0.90, nrm.y) * smoothstep(0.32, 0.72, fbm(vWorldPos.xz * 0.18));
    float shade = mix(0.38, 0.96, ndl) + strata - fissure;
    baseCol = mix(vTint * shade, mix(vTint, vec3(0.24, 0.36, 0.30), 0.50) * mix(0.52, 0.96, ndl), moss * 0.55);
  } else {
    // 0: Glazed Song-Yuan barrel tile courses & circular lotus 瓦当 along bottom eaves
    vec3 tileSample = texture2D(uRoofTex, vec2(vUv.x * 3.0, vUv.y)).rgb;
    float tileLum = dot(tileSample, vec3(0.299, 0.587, 0.114));
    float eavesTrim = (1.0 - smoothstep(0.0, 0.12, vUv.y));
    float ridgeInk = smoothstep(0.86, 0.99, vUv.y);
    float grain = (fbm(vWorldPos.xz * 0.30 + vWorldPos.y * 0.22) - 0.5) * 0.08;
    vec3 glazed = vTint * mix(tileLum, 1.0, 0.18) * (mix(0.46, 1.06, ndl) + grain);
    // Warm gilt-ivory 瓦当 drip-tile highlights along eaves
    vec3 wadangTint = mix(vTint * 1.15, tileSample * vec3(1.06, 0.98, 0.80), 0.72);
    baseCol = mix(glazed, wadangTint, eavesTrim * 0.62);
    // Crisp dark ink hip ridge trim crowning the roof
    baseCol = mix(baseCol, vec3(0.14, 0.13, 0.12), ridgeInk * 0.52);
  }

  vec3 fogged = mix(baseCol, uFogColor, smoothstep(140.0, 520.0, length(vWorldPos.xz - uPlayerPos.xz)) * 0.56);

  float isTall = smoothstep(1.3, 2.2, vWorldPos.y);
  float inFrontZ = smoothstep(uPlayerPos.z + 0.6, uPlayerPos.z + 2.8, vWorldPos.z)
                 * (1.0 - smoothstep(cameraPosition.z - 5.0, cameraPosition.z, vWorldPos.z));
  float nearX = 1.0 - smoothstep(2.0, 5.4, abs(vWorldPos.x - uPlayerPos.x));
  float occFade = isTall * inFrontZ * nearX;
  float alpha = mix(1.0, 0.24, occFade);
  float maxBright = mix(0.88, 0.76, uDarkMix);
  gl_FragColor = vec4(min(fogged, vec3(maxBright)), alpha);
}
`;

/**
 * v7.1 Batched ground contact AO + directional ink-wash cast shadow under buildings, towers, walls & bridges
 */
export const ARCH_SHADOW_VERT = /* glsl */ `
attribute float aShadowStrength;
varying vec2 vUv;
varying float vStrength;
void main() {
  vUv = uv;
  vStrength = aShadowStrength;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ARCH_SHADOW_FRAG = /* glsl */ `
uniform float uDarkMix;
varying vec2 vUv;
varying float vStrength;
void main() {
  vec2 p = vUv - 0.5;
  // Tight architectural footprint contact AO + soft directional shadow shifted opposite key light
  float boxD = max(abs(p.x), abs(p.y));
  float contact = 1.0 - smoothstep(0.28, 0.48, boxD);
  vec2 sp = p + vec2(0.11, 0.13);
  float castD = max(abs(sp.x), abs(sp.y));
  float castShadow = 1.0 - smoothstep(0.24, 0.49, castD);
  float maxAlpha = mix(0.46, 0.52, uDarkMix);
  float alpha = clamp((contact * 0.42 + castShadow * 0.26) * vStrength, 0.0, maxAlpha);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(0.04, 0.05, 0.07, alpha);
}
`;

/**
 * v7.0 Flowing cliffside ink-wash waterfall ribbons with base mist
 */
export const WATERFALL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const WATERFALL_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uWaterColor;
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  float edgeX = smoothstep(0.0, 0.20, vUv.x) * (1.0 - smoothstep(0.80, 1.0, vUv.x));
  float flow = fbm(vec2(vUv.x * 6.0, vUv.y * 3.5 + uTime * 2.4));
  float streaks = smoothstep(0.28, 0.80, sin(vUv.x * 24.0 + flow * 3.6) * 0.5 + 0.5) * 0.55 + flow * 0.55;
  float baseMist = 1.0 - smoothstep(0.0, 0.24, vUv.y);
  float topFade = 1.0 - smoothstep(0.90, 1.0, vUv.y);
  vec3 col = mix(uWaterColor, vec3(0.92, 0.96, 0.96), clamp(streaks * 0.65 + baseMist * 0.68, 0.0, 1.0));
  float alpha = clamp((streaks * 0.72 + baseMist * 0.62) * edgeX * topFade, 0.0, 0.90);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(0.95)), alpha);
}
`;

/**
 * v7.0 Mystical arched cliff cave entrance portal (glowing spirit vortex before exploration, serene jade afterwards)
 */
export const CAVE_PORTAL_VERT = /* glsl */ `
attribute vec3 aColorTint;
attribute float aExplored;
varying vec2 vUv;
varying vec3 vTint;
varying float vExplored;
void main() {
  vUv = uv;
  vTint = aColorTint;
  vExplored = aExplored;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CAVE_PORTAL_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vTint;
varying float vExplored;
${NOISE_GLSL}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
  // Arch silhouette: flat floor + rounded top dome
  float domeDist = length(vec2(p.x, max(0.0, p.y - 0.48) * 1.92));
  float inside = 1.0 - smoothstep(0.86, 0.96, max(abs(p.x), domeDist));
  if (inside < 0.02) discard;

  float r = length(vec2(p.x, (p.y - 0.48) * 1.1));
  float ang = atan(p.y - 0.48, p.x);
  float swirl = fbm(vec2(r * 3.8 - uTime * 0.9, ang * 2.0 + uTime * 0.7));
  float rim = smoothstep(0.55, 0.90, max(abs(p.x), domeDist)) * inside;
  float ring = 1.0 - smoothstep(0.0, 0.08, abs(r - (0.42 + sin(uTime * 2.2) * 0.04)));

  float glowPower = mix(1.0, 0.36, clamp(vExplored, 0.0, 1.0));
  vec3 voidCol = vec3(0.03, 0.04, 0.07);
  vec3 portalCol = mix(voidCol, vTint, clamp((swirl * 0.65 + ring * 0.85) * glowPower, 0.0, 1.0));
  portalCol = mix(portalCol, vec3(0.10, 0.12, 0.14), rim * 0.82);
  float alpha = inside * clamp(0.86 + rim * 0.12, 0.0, 0.98);
  gl_FragColor = vec4(min(portalCol, vec3(1.12)), alpha);
}
`;
