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
uniform vec3 uBaseColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAccentColor;
uniform vec3 uFogColor;
uniform sampler2D uInkMap;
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
    float spoke = (1.0 - smoothstep(0.0, 0.018, abs(sin(ang * 4.0)))) * (1.0 - smoothstep(22.0, 23.5, dist)) * smoothstep(8.2, 9.6, dist);
    float compass = (ring1 * 0.28 + ring2 * 0.32 + ring3 * 0.30 + ring4 * 0.30 + ring5 * 0.38 + ring6 * 0.30 + spoke * 0.20);
    float sectorAng = mod(ang + 3.14159265 + 0.39269908, 0.78539816) - 0.39269908;
    float perpDist = abs(sin(sectorAng)) * dist;
    float roadSpan = smoothstep(21.5, 23.0, dist) * (1.0 - smoothstep(125.0, 127.0, dist));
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
    float edgeWash = smoothstep(78.0, uArenaRadius, dist);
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

  // Dynamic fading ink splatters left by slain monsters and sword cleaves
  vec2 inkUv = p / (uArenaRadius * 2.25) + 0.5;
  vec4 splat = texture2D(uInkMap, clamp(inkUv, 0.0, 1.0));
  col = mix(col, splat.rgb, splat.a * 0.58);

  // Shaped outer terrace rim matching TS getArenaRadiusAtAngle() 1:1
  float baseRim = rimLimit(ang, uRimStyle, uArenaRadius);
  float rimNoise = (fbm(p * 0.075 + vec2(3.1, 7.4)) - 0.5) * (uRimStyle > 1.5 ? 2.2 : 5.8);
  float alpha = 1.0 - smoothstep(baseRim - 4.5 + rimNoise, baseRim + 2.4 + rimNoise, dist);
  if (alpha < 0.02) discard;

  // Atmospheric edge mist fading seamlessly into each world's sky/cloud sea
  col = mix(col, uFogColor, smoothstep(baseRim - 16.0, baseRim + 2.5, dist) * 0.52);
  // Keep matte surfaces <= 0.81 to avoid bloom wash, letting glowing magma/star veins shine selectively
  col = min(col, vec3(mix(0.81, 0.96, allowGlow)));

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
  float billow = fbm(wp.xz * 0.032 + vec2(uTime * uDrift * 0.04, uTime * uDrift * 0.02));
  wp.y += billow * 2.8 - 1.0;
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDrift;
uniform float uOpacity;
uniform vec3 uColorA;
uniform vec3 uColorB;
varying vec2 vUv;
varying vec3 vWorldPos;
${NOISE_GLSL}
void main() {
  vec2 q = vWorldPos.xz * 0.036 + vec2(uTime * uDrift * 0.06, -uTime * uDrift * 0.028);
  float n1 = fbm(q);
  float n2 = fbm(q * 1.9 + vec2(n1 * 1.4, uTime * 0.02));
  float mist = smoothstep(0.28, 0.82, n2);
  vec3 col = mix(uColorB, uColorA, mist);
  float edgeFade = 1.0 - smoothstep(136.0, 295.0, length(vWorldPos.xz));
  float alpha = mist * uOpacity * edgeFade;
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
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 pos = position;
  // Subtle billowing robe sway stronger near upper/outer edges while feet stay anchored at y=0
  float swayMask = smoothstep(0.08, 0.9, vUv.y);
  pos.x += sin(uTime * 2.6 + vUv.y * 4.5) * (0.045 + uMoveAmt * 0.08) * swayMask;
  pos.x += uBossRecoilX * swayMask * 0.14;
  pos.z += cos(uTime * 2.1 + vUv.x * 3.0) * 0.03 * swayMask;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

export const IMMORTAL_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uHitFlash;
uniform float uMeditate;
uniform vec3 uAuraColor;
uniform vec3 uEnvTint;
uniform float uEnvMix;
uniform float uDemonSilhouette;
varying vec2 vUv;
void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.02) discard;
  vec3 col = mix(tex.rgb, tex.rgb * uEnvTint, uEnvMix);
  if (uDemonSilhouette > 0.01) {
    // Heart-sword demon / inner demon rendered as a dark-ink shadow phantom with muted indigo rim
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 shadowCol = mix(vec3(0.06, 0.05, 0.09), vec3(0.28, 0.24, 0.36), lum * 0.55);
    col = mix(col, shadowCol, uDemonSilhouette);
  }
  // Subtle jade meditation rim luminance (kept restrained to avoid Bloom whiteout)
  float edge = (1.0 - smoothstep(0.08, 0.55, tex.a)) * uMeditate;
  col = mix(col, uAuraColor * 1.02, edge * 0.45);
  // Preserves ink linework on hit (never flat chalk white)
  col = mix(col, col * vec3(1.26, 0.86, 0.78) + vec3(0.10, 0.03, 0.02), uHitFlash * 0.6);
  gl_FragColor = vec4(min(col, vec3(1.06)), tex.a);
}
`;

/**
 * Instanced bottom-anchored Camera-Aligned Billboard for monsters with:
 * - soft wind/breathing motion
 * - cyan-white hit flash
 * - crack darkening as hpRatio drops
 * - Perlin/FBM scorched-ink dissolve on death
 */
export const MONSTER_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aState; // x: hpRatio, y: hitFlash, z: dissolve, w: scale
attribute vec4 aExtra; // x: seed, y: facing (-1/+1), z: thunderMarks, w: burnFlag
attribute vec3 aDeathColor;
attribute float aHitTilt;

uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform float uTime;

varying vec2 vUv;
varying vec4 vState;
varying vec4 vExtra;
varying vec3 vDeathColor;

void main() {
  vUv = vec2(aExtra.y < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vState = aState;
  vExtra = aExtra;
  vDeathColor = aDeathColor;

  float scale = aState.w;
  float hf = clamp(aState.y, 0.0, 1.0);
  float seed = aExtra.x;
  float impactWave = sin(hf * 3.14159265);
  float squashX = 1.0 + impactWave * 0.19;
  float squashY = 1.0 - impactWave * 0.13;
  float upperMask = smoothstep(0.05, 1.0, uv.y);
  float recoil = aHitTilt * hf * upperMask * 0.36 * scale;
  float shudder = sin(uTime * 74.0 + seed * 17.0) * smoothstep(0.35, 1.0, hf) * 0.045 * scale;

  float idleDamp = 1.0 - hf * 0.85;
  float bob = sin(uTime * 3.8 + seed * 12.0) * 0.04 * scale * idleDamp;
  float sway = sin(uTime * 2.9 + seed * 9.0 + uv.y * 2.5) * 0.055 * smoothstep(0.1, 0.9, uv.y) * scale * idleDamp;

  // Quad geometry spans x: [-0.5, 0.5], y: [0, 1] so feet are strictly grounded at y=0
  vec3 worldPos = aOffset
    + uCameraRight * ((position.x * scale * squashX) + sway + recoil + shudder)
    + uCameraUp * ((position.y * scale * squashY) + bob);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const MONSTER_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform vec3 uEnvTint;
uniform float uEnvMix;
uniform float uDarkMode;
varying vec2 vUv;
varying vec4 vState;
varying vec4 vExtra;
varying vec3 vDeathColor;
${NOISE_GLSL}

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.03) discard;

  float hpRatio = clamp(vState.x, 0.0, 1.0);
  float hitFlash = vState.y;
  float dissolve = vState.z;
  float seed = vExtra.x;
  float marks = vExtra.z;
  float burn = vExtra.w;

  // Harmonize monster ink tones with storm/night lighting so stone golems don't read as pale gravel
  vec3 col = mix(tex.rgb, tex.rgb * uEnvTint, uEnvMix);
  if (uDarkMode > 0.01) {
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 cooled = vec3(lum * 0.34, lum * 0.39, lum * 0.44);
    col = mix(col, cooled, 0.78 * uDarkMode);
  }

  // Subtle ink cracks deepening when injured (zero damage numbers replacement!)
  if (hpRatio < 0.65) {
    float crackN = abs(vnoise(vUv * 12.0 + seed * 7.0) - 0.5);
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

  // Burning cinnabar ember rim (clear crimson-amber danger cue for ember_imp & burning foes!)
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
    float n = fbm(vUv * 7.0 + vec2(seed * 4.3, seed * 2.1));
    float threshold = dissolve * 1.15;
    if (n < threshold - 0.14) discard;
    // Narrow scorched-ink / school-pigment dissolve rim
    float rim = 1.0 - smoothstep(threshold - 0.11, threshold + 0.02, n);
    col = mix(col, vDeathColor * 0.75, rim * 0.72);
    alpha *= smoothstep(threshold - 0.14, threshold + 0.04, n) * (1.0 - dissolve * 0.52);
  }

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.02)), alpha);
}
`;

export const SHADOW_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute float aScale;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 worldPos = vec3(aOffset.x + position.x * aScale, 0.03, aOffset.z + position.y * aScale * 0.72);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const SHADOW_FRAG = /* glsl */ `
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float alpha = (1.0 - smoothstep(0.18, 0.96, r)) * 0.54;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(0.05, 0.06, 0.08, alpha);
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
    // Lower SDF Yin-Yang domain & radial sword-intent gauge arc
    float outerRing = 1.0 - smoothstep(0.0, 0.025, abs(r - 0.92));
    float innerRing = 1.0 - smoothstep(0.0, 0.022, abs(r - 0.60));
    float taijiR = 0.42;
    float rotAng = uTime * 0.55;
    mat2 rm = mat2(cos(rotAng), -sin(rotAng), sin(rotAng), cos(rotAng));
    vec2 tp = rm * p;
    float tr = length(tp);
    float sCurve = 0.0;
    if (tr < taijiR) {
      float halfC = (1.0 - smoothstep(0.0, 0.018, abs(length(tp - vec2(0.0, taijiR * 0.5)) - taijiR * 0.5))) * step(0.0, tp.x)
                  + (1.0 - smoothstep(0.0, 0.018, abs(length(tp - vec2(0.0, -taijiR * 0.5)) - taijiR * 0.5))) * step(tp.x, 0.0);
      float eye1 = 1.0 - smoothstep(0.045, 0.065, length(tp - vec2(0.0, taijiR * 0.5)));
      float eye2 = 1.0 - smoothstep(0.045, 0.065, length(tp - vec2(0.0, -taijiR * 0.5)));
      float sideFill = (1.0 - smoothstep(-0.02, 0.02, tp.x)) * 0.14;
      sCurve = halfC * 0.72 + eye1 * 0.85 + eye2 * 0.85 + sideFill;
    }
    float taijiRim = 1.0 - smoothstep(0.0, 0.02, abs(tr - taijiR));

    // Diegetic 0..100% sword intent arc around ring r=0.77
    float normAng = fract((ang + 3.14159265) / 6.2831853);
    float arcMask = step(normAng, uIntent);
    float arcBand = 1.0 - smoothstep(0.01, 0.048, abs(r - 0.77));
    float arcBg = arcBand * 0.14;
    float arcFg = arcBand * arcMask * (uIntent >= 0.99 ? 1.05 : 0.85);

    ink = outerRing * 0.42 + innerRing * 0.34 + taijiRim * 0.52 + sCurve * 0.7 + arcBg + arcFg;
    float glowBoost = arcFg > 0.3 ? (uIntent >= 0.99 ? 1.18 : 1.02) : 0.92;
    col = mix(uColor, vec3(0.88, 0.95, 0.93), arcFg * 0.28) * glowBoost;

    // 《周天星斗大阵》 deep ink-indigo dome wash + 28-mansion constellations
    if (uStarry > 0.01) {
      float dome = (1.0 - smoothstep(0.18, 0.98, r)) * 0.54;
      float starAngle = ang + uTime * 0.16;
      float slot28 = abs(sin(starAngle * 14.0));
      float mansionDots = (1.0 - smoothstep(0.0, 0.022, abs(r - 0.84))) * smoothstep(0.92, 0.99, slot28);
      float midDots = (1.0 - smoothstep(0.0, 0.024, abs(r - 0.68))) * smoothstep(0.93, 0.995, abs(sin((starAngle + 0.18) * 7.0)));
      float orbits = (1.0 - smoothstep(0.0, 0.012, abs(r - 0.84))) * 0.55 + (1.0 - smoothstep(0.0, 0.012, abs(r - 0.68))) * 0.42 + (1.0 - smoothstep(0.0, 0.014, abs(r - 0.48))) * 0.35;
      float starLine = (1.0 - smoothstep(0.0, 0.014, abs(sin(starAngle * 3.5)))) * (1.0 - smoothstep(0.82, 0.90, r)) * smoothstep(0.42, 0.52, r);
      vec3 nightCol = mix(vec3(0.06, 0.10, 0.22), vec3(0.96, 0.82, 0.42), clamp(orbits * 0.5 + starLine * 0.72 + (mansionDots + midDots) * 1.4, 0.0, 1.0));
      col = mix(col, nightCol * (1.0 + (mansionDots + midDots) * 0.45), uStarry);
      ink = max(ink, (dome + orbits * 0.48 + starLine * 0.4 + (mansionDots + midDots) * 1.25) * uStarry);
    }
  } else {
    // Upper floating Bagua trigram dashes rotating slowly counter-clockwise
    float ringBand = 1.0 - smoothstep(0.04, 0.085, abs(r - 0.82));
    float seg = floor((ang + 3.14159265) / (6.2831853 / 8.0));
    float localA = fract((ang + 3.14159265) / (6.2831853 / 8.0));
    float trigramMask = step(0.18, localA) * step(localA, 0.82);
    float bar1 = 1.0 - smoothstep(0.0, 0.016, abs(r - 0.88));
    float bar2 = (1.0 - smoothstep(0.0, 0.016, abs(r - 0.82))) * (mod(seg, 2.0) < 0.5 ? 1.0 : step(0.08, abs(localA - 0.5)));
    float bar3 = (1.0 - smoothstep(0.0, 0.016, abs(r - 0.76))) * (mod(seg, 3.0) < 0.5 ? 1.0 : step(0.08, abs(localA - 0.5)));
    float extraStars = uStarry > 0.01
      ? (1.0 - smoothstep(0.0, 0.025, abs(r - 0.94))) * smoothstep(0.90, 0.99, abs(sin((ang - uTime * 0.25) * 6.0))) * 1.15
      : 0.0;
    ink = (bar1 + bar2 + bar3) * trigramMask * 0.88 + ringBand * 0.06 + extraStars * uStarry;
    col = mix(uColor, vec3(1.06, 0.88, 0.42), uStarry * 0.65) * (0.92 + uIntent * 0.22);
  }

  float alpha = clamp(ink * uOpacity, 0.0, 0.96);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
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
varying vec2 vUv;
${NOISE_GLSL}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);

  float halfSpan = uArcSpan * 0.5;
  float angMask = 1.0 - smoothstep(halfSpan - 0.30, halfSpan + 0.08, abs(ang));
  // Double-layer calligraphic dry-brush sweep (飞白 + 鎏金锋刃)
  float thickness = mix(0.012, uIsFull > 0.5 ? 0.165 : 0.125, angMask * angMask) * (0.58 + 0.42 * uLife);
  float radCenter = 0.68 + (1.0 - uLife) * 0.24;
  float distToBlade = abs(r - radCenter);
  float dryBrush = fbm(vec2(ang * 13.0, r * 20.0 + uLife * 2.8));
  float bristle = smoothstep(0.24, 0.76, dryBrush);
  float blade = (1.0 - smoothstep(thickness * 0.10, thickness, distToBlade)) * angMask;
  blade *= mix(0.38, 1.0, bristle);

  float trailOuter = (1.0 - smoothstep(0.0, thickness * 1.45, abs(r - (radCenter - 0.08)))) * angMask * 0.38 * bristle;
  float core = (1.0 - smoothstep(0.0, thickness * 0.32, distToBlade)) * angMask;

  vec3 inkEdge = mix(vec3(0.03, 0.08, 0.10), uColor * 0.78, 0.56);
  vec3 coreCol = uIsFull > 0.5 ? vec3(1.18, 1.04, 0.68) : vec3(0.96, 1.06, 1.04);
  vec3 col = mix(inkEdge, uColor * 1.08, trailOuter);
  col = mix(col, coreCol, core * (uIsFull > 0.5 ? 0.90 : 0.72));
  float alpha = clamp((blade + trailOuter * 0.72) * smoothstep(0.0, 0.26, uLife) * 0.96, 0.0, 0.98);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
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
    float rim = (1.0 - smoothstep(0.0, 0.036, abs(r - (0.90 + jag)))) * brushNoise;
    float growing = 1.0 - smoothstep(0.0, 0.026, abs(r - mix(0.16, 0.90, uProgress)));
    float runes = step(0.42, sin(ang * 8.0 + uTime * 1.4)) * (1.0 - smoothstep(0.0, 0.024, abs(r - 0.76)));
    float fill = (uTriggered > 0.5) ? (1.0 - smoothstep(0.0, 0.95, r)) * 0.36 : uProgress * 0.09 * (1.0 - r * 0.45);
    alpha = clamp(rim * 0.68 + growing * 0.52 + runes * 0.36 + fill, 0.0, 0.76);
    vec3 baseCol = mix(vec3(0.24, 0.25, 0.36), uColor * 0.76, 0.55);
    col = mix(baseCol, vec3(0.86, 0.76, 0.52), runes * 0.55 + (uTriggered > 0.5 ? 0.32 : 0.0));
  } else if (uMotif < 1.5) {
    // 1: Taiji Spring — rippling celadon-jade water rings & twin qi droplets
    float waveA = 1.0 - smoothstep(0.0, 0.035, abs(r - fract(uTime * 0.28)));
    float waveB = 1.0 - smoothstep(0.0, 0.032, abs(r - fract(uTime * 0.28 + 0.5)));
    float outerRim = 1.0 - smoothstep(0.0, 0.035, abs(r - 0.90));
    float d1 = 1.0 - smoothstep(0.06, 0.14, length(p - vec2(cos(uTime * 1.3), sin(uTime * 1.3)) * 0.36));
    float d2 = 1.0 - smoothstep(0.06, 0.14, length(p - vec2(-cos(uTime * 1.3), -sin(uTime * 1.3)) * 0.36));
    float pool = (1.0 - smoothstep(0.0, 0.92, r)) * 0.22;
    alpha = clamp((waveA + waveB) * 0.38 + outerRim * 0.52 + (d1 + d2) * 0.65 + pool, 0.0, 0.74);
    col = mix(uColor * 0.78, vec3(0.80, 0.94, 0.90), d1 * 0.45 + d2 * 0.45 + waveA * 0.25);
  } else if (uMotif < 2.5) {
    // 2: Bamboo Wind Vortex — 3-arm logarithmic spiral + swirling bamboo-leaf slivers
    float spiral = sin(ang * 3.0 - r * 11.0 + uTime * 3.2);
    float arms = smoothstep(0.38, 0.92, spiral) * (1.0 - smoothstep(0.65, 0.96, r)) * smoothstep(0.08, 0.26, r);
    float leafAng = ang + uTime * 2.1;
    float leaves = step(0.82, cos(leafAng * 5.0)) * (1.0 - smoothstep(0.0, 0.06, abs(r - (0.56 + 0.18 * sin(uTime * 1.8)))));
    float rim = (1.0 - smoothstep(0.0, 0.03, abs(r - 0.90))) * 0.38;
    alpha = clamp(arms * 0.68 + leaves * 0.72 + rim, 0.0, 0.78);
    col = mix(vec3(0.14, 0.34, 0.26), vec3(0.62, 0.86, 0.72), arms * 0.45 + leaves * 0.6);
  } else if (uMotif < 3.5) {
    // 3: Sword Stele — octagonal carved border + central ancient sword silhouette + charge arc
    float octR = max(abs(p.x) + abs(p.y) * 0.414, max(abs(p.y) + abs(p.x) * 0.414, max(abs(p.x), abs(p.y)) * 1.08));
    float octRim = (1.0 - smoothstep(0.0, 0.035, abs(octR - 0.86))) * brushNoise;
    float blade = (1.0 - smoothstep(0.02, 0.075, abs(p.x))) * (1.0 - smoothstep(0.1, 0.56, abs(p.y)));
    float guard = (1.0 - smoothstep(0.02, 0.05, abs(p.y + 0.22))) * (1.0 - smoothstep(0.05, 0.26, abs(p.x)));
    float normAng = fract((ang + 3.14159265) / 6.2831853);
    float arc = step(normAng, uProgress) * (1.0 - smoothstep(0.0, 0.042, abs(r - 0.72)));
    float slab = (1.0 - smoothstep(0.0, 0.88, octR)) * 0.14;
    alpha = clamp(octRim * 0.65 + (blade + guard) * 0.78 + arc * 0.82 + slab, 0.0, 0.82);
    col = mix(vec3(0.32, 0.21, 0.13), vec3(0.92, 0.74, 0.38), arc * 0.75 + blade * 0.35 + guard * 0.4);
  } else if (uMotif < 4.5) {
    // 4: Frost Lotus — 6-petal crystalline ice lotus & frost veins
    float petalEdge = 0.52 + 0.34 * abs(cos(ang * 3.0));
    float petals = (1.0 - smoothstep(petalEdge - 0.07, petalEdge + 0.02, r)) * smoothstep(0.1, 0.26, r);
    float petalOutline = 1.0 - smoothstep(0.0, 0.035, abs(r - petalEdge));
    float veins = step(0.94, abs(cos(ang * 3.0))) * (1.0 - smoothstep(0.12, 0.85, r));
    float innerCore = 1.0 - smoothstep(0.05, 0.20, r);
    float chargeRing = step(fract((ang + 3.14159265) / 6.2831853), uProgress) * (1.0 - smoothstep(0.0, 0.032, abs(r - 0.90)));
    alpha = clamp(petals * 0.28 + petalOutline * 0.75 + veins * 0.48 + innerCore * (0.35 + uProgress * 0.5) + chargeRing * 0.72, 0.0, 0.82);
    col = mix(vec3(0.28, 0.52, 0.72), vec3(0.86, 0.95, 1.0), petalOutline * 0.5 + innerCore * 0.65 + uProgress * 0.25);
  } else if (uMotif < 5.5) {
    // 5: Scorched Fire Pool / Frost Nova — organic FBM burning ink blot (NO hard circle!)
    float n = fbm(p * 3.6 + vec2(uTime * 0.28, -uTime * 0.22));
    float blot = 1.0 - smoothstep(0.32, 0.88, r + (n - 0.5) * 0.46);
    float emberRim = (1.0 - smoothstep(0.0, 0.12, abs(r + (n - 0.5) * 0.44 - 0.64))) * smoothstep(0.2, 0.6, n);
    float core = (1.0 - smoothstep(0.0, 0.52, r)) * smoothstep(0.35, 0.85, n);
    alpha = clamp(blot * 0.46 + emberRim * 0.74 + core * 0.34, 0.0, 0.78);
    vec3 charCol = mix(vec3(0.16, 0.08, 0.06), uColor * 0.92, emberRim * 0.8 + core * 0.5);
    col = mix(charCol, vec3(0.96, 0.64, 0.32), core * 0.55);
  } else if (uMotif < 6.5) {
    // 6: Thunder Pond — billowing storm ink pool + octagonal lattice + writhing violet-gold arcs
    float octR = max(abs(p.x) * 0.707 + abs(p.y) * 0.707, max(abs(p.x), abs(p.y)));
    float n = fbm(p * 4.2 + vec2(uTime * 0.4, -uTime * 0.3));
    float rim = (1.0 - smoothstep(0.0, 0.042, abs(octR - 0.86))) * brushNoise;
    float grid = (1.0 - smoothstep(0.0, 0.024, abs(sin(p.x * 10.0)))) + (1.0 - smoothstep(0.0, 0.024, abs(sin(p.y * 10.0))));
    float arc1 = 1.0 - smoothstep(0.0, 0.055, abs(sin(ang * 4.0 + r * 10.0 - uTime * 11.0 + n * 2.2)));
    float arc2 = 1.0 - smoothstep(0.0, 0.042, abs(sin(ang * 3.0 - r * 12.0 + uTime * 8.5)));
    float mask = 1.0 - smoothstep(0.72, 0.92, octR);
    float cloud = (0.28 + 0.32 * n) * mask;
    alpha = clamp(rim * 0.82 + (grid * 0.16 + arc1 * 0.68 + arc2 * 0.48) * mask + cloud, 0.0, 0.88);
    vec3 stormBase = mix(vec3(0.10, 0.08, 0.22), vec3(0.56, 0.42, 0.94), arc1 * 0.65 + rim * 0.35);
    col = mix(stormBase, vec3(1.12, 1.02, 1.24), max(arc1, arc2) * 0.42);
  } else {
    // 7: Qimen Luopan Pull Vortex / Array Pillar — deep ink-gold gravity well
    float sp = sin(ang * 6.0 + r * 16.0 - uTime * 6.2);
    float rays = smoothstep(0.45, 0.94, sp) * (1.0 - smoothstep(0.58, 0.98, r));
    float ringA = 1.0 - smoothstep(0.0, 0.032, abs(r - 0.88));
    float ringB = 1.0 - smoothstep(0.0, 0.026, abs(r - 0.56));
    float well = (1.0 - smoothstep(0.0, 0.42, r)) * 0.58;
    float core = 1.0 - smoothstep(0.04, 0.18, r);
    alpha = clamp(rays * 0.68 + ringA * 0.78 + ringB * 0.6 + well + core * 0.5, 0.0, 0.90);
    vec3 base = mix(uColor * 0.84, vec3(0.08, 0.06, 0.04), well * 0.82);
    col = mix(base, vec3(1.10, 0.90, 0.44), ringA * 0.48 + rays * 0.56 + core * 0.35);
  }

  if (alpha < 0.01) discard;
  gl_FragColor = vec4(min(col, vec3(1.0)), alpha);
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
varying vec2 vUv;
void main() {
  float dx = abs(vUv.x - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.0, 0.28, dx);
  float halo = (1.0 - smoothstep(0.08, 1.0, dx));
  // Soft fade into sky at top (vUv.y=0) and bright hot tip at ground (vUv.y=1)
  float lenFade = smoothstep(0.0, 0.22, vUv.y) * (0.82 + 0.40 * smoothstep(0.70, 1.0, vUv.y));
  vec3 col = mix(uColor * 1.04, vec3(1.22, 1.18, 1.06), core * 0.92);
  float alpha = (core * 0.96 + halo * 0.56) * lenFade * uOpacity;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.24)), alpha);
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
 * 3D Ancient Flying Sword / Colossal Town-Peak Sword (explicit InstancedBufferAttributes, no USE_INSTANCING_COLOR dependency).
 * aSwordMeta: x=lifeRatio(0..1), y=colossalFlag(0/1), z=impactGlow(0..1), w=seed
 */
export const ANCIENT_SWORD_VERT = /* glsl */ `
attribute vec4 aSwordMeta;
attribute vec3 aTint;
varying vec3 vLocalPos;
varying vec3 vNormalDir;
varying vec4 vMeta;
varying vec3 vTint;
void main() {
  vLocalPos = position;
  vNormalDir = normalize(normal);
  vMeta = aSwordMeta;
  vTint = aTint;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ANCIENT_SWORD_FRAG = /* glsl */ `
uniform float uTime;
varying vec3 vLocalPos;
varying vec3 vNormalDir;
varying vec4 vMeta;
varying vec3 vTint;
${NOISE_GLSL}
void main() {
  float lifeRatio = clamp(vMeta.x, 0.0, 1.0);
  float isColossal = vMeta.y;
  float impactGlow = clamp(vMeta.z, 0.0, 1.0);
  float seed = vMeta.w;

  // Geometry local space: tip at y=0, guard near y=2.0, pommel near y=2.75
  float y = vLocalPos.y;
  float isGuardOrHilt = smoothstep(1.86, 2.02, y);
  float isTipEdge = 1.0 - smoothstep(0.0, 0.45, y);
  float spine = 1.0 - smoothstep(0.0, 0.08, abs(vLocalPos.x));
  float rim = pow(clamp(1.0 - abs(vNormalDir.z), 0.0, 1.0), 1.4);
  float sheen = 0.55 + 0.45 * vNormalDir.y + 0.25 * abs(vNormalDir.x);

  // Dark sumi spine -> jade/cyan steel blade -> antique brass-gold guard & rune veins
  vec3 steel = mix(vec3(0.08, 0.14, 0.16), vTint * (0.98 + isColossal * 0.24), clamp(rim * 0.85 + 0.32, 0.0, 1.0));
  vec3 bladeCol = mix(steel, vec3(1.12, 1.18, 1.14), (1.0 - spine) * 0.38 + isTipEdge * 0.42);
  float rune = step(0.62, sin(y * 14.0 + uTime * 3.0 + seed * 5.0)) * spine * (1.0 - isGuardOrHilt);
  bladeCol += mix(vTint, vec3(1.22, 0.98, 0.48), isColossal * 0.78) * (rune * 0.35 + impactGlow * 0.52);

  vec3 brass = mix(vec3(0.28, 0.20, 0.09), vec3(1.08, 0.86, 0.38), sheen * 0.82);
  vec3 col = mix(bladeCol, brass, isGuardOrHilt);
  if (isColossal > 0.5) {
    float goldVein = (1.0 - smoothstep(0.0, 0.06, abs(fbm(vec2(vLocalPos.x * 12.0, y * 4.5)) - 0.5))) * (1.0 - isGuardOrHilt);
    col = mix(col, vec3(1.24, 1.02, 0.48), goldVein * 0.65);
  }

  float alpha = smoothstep(0.0, 0.24, lifeRatio) * 0.96;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.26)), alpha);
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
  float body = (1.0 - smoothstep(0.10, 0.98, across / max(0.2, 0.35 + 0.65 * taper))) * taper;
  float core = (1.0 - smoothstep(0.0, 0.32, across)) * smoothstep(0.42, 1.0, vUv.y);
  float inkTail = mix(0.42, 1.0, smoothstep(0.20, 0.72, n));
  vec3 col = mix(vec3(0.08, 0.14, 0.16), uColor * 1.08, smoothstep(0.05, 0.65, vUv.y));
  col = mix(col, vec3(1.16, 1.18, 1.12), core * 0.78);
  float alpha = body * inkTail * uOpacity;
  if (alpha < 0.015) discard;
  gl_FragColor = vec4(min(col, vec3(1.22)), alpha);
}
`;

/**
 * Multi-style ink-wash player projectile InstancedMesh shader (replaces flat solid rectangles!).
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
    float arcD = abs(length(q + vec2(0.45, 0.0)) - 1.02);
    float maskX = smoothstep(-0.35, 0.25, q.x) * (1.0 - smoothstep(0.68, 1.0, q.x));
    float taper = max(0.05, 1.0 - q.y * q.y * 0.92);
    float brush = smoothstep(0.22, 0.78, fbm(vec2(q.y * 8.0, q.x * 10.0 - uTime * 6.0)));
    float body = (1.0 - smoothstep(0.05 * taper, 0.28 * taper, arcD)) * maskX;
    float core = (1.0 - smoothstep(0.0, 0.09 * taper, arcD)) * maskX;
    alpha = body * mix(0.45, 1.0, brush) * 0.96;
    col = mix(vec3(0.05, 0.14, 0.16), vTint * 1.12, smoothstep(0.0, 0.5, body));
    col = mix(col, vec3(1.16, 1.22, 1.18), core * 0.85);
  } else if (kind < 1.5) {
    // 1: Spinning 4-blade willow wind wheel (回风拂柳剑)
    float cs = cos(spin);
    float sn = sin(spin);
    vec2 q = mat2(cs, -sn, sn, cs) * p;
    float ang = atan(q.y, q.x);
    float petals = smoothstep(0.12, 0.82, cos(ang * 4.0 + r * 3.2));
    float blade = (1.0 - smoothstep(0.20, 0.94, r)) * smoothstep(0.18, 0.42, r) * petals;
    float ring = (1.0 - smoothstep(0.0, 0.065, abs(r - 0.78))) * 0.78;
    float hub = 1.0 - smoothstep(0.08, 0.24, r);
    alpha = clamp(blade * 0.94 + ring + hub * 0.85, 0.0, 0.98);
    col = mix(vec3(0.06, 0.16, 0.15), vTint * 1.12, blade * 0.8 + ring * 0.5);
    col = mix(col, vec3(1.14, 1.18, 1.02), hub * 0.82 + ring * 0.35);
  } else if (kind < 2.5) {
    // 2: Jagged violet thunder spear (紫霄雷矛)
    float tip = 1.0 - smoothstep(0.0, 0.42, abs(p.y) / max(0.06, 1.0 - abs(p.x) * 0.88));
    float jig = sin(p.x * 16.0 - uTime * 34.0) * 0.14;
    float arc = 1.0 - smoothstep(0.0, 0.14, abs(p.y - jig));
    float lenM = 1.0 - smoothstep(0.75, 1.0, abs(p.x));
    float core = (1.0 - smoothstep(0.0, 0.12, abs(p.y))) * lenM;
    alpha = clamp((tip * 0.78 + arc * 0.72) * lenM, 0.0, 0.98);
    col = mix(vTint * 1.10, vec3(1.22, 1.14, 1.28), core * 0.88);
  } else if (kind < 3.5) {
    // 3: Curved Cyan-Gold Lotus Petal Blade (青莲剑刃)
    float curve = abs(p.y - (p.x * p.x * 0.28 - 0.12));
    float taper = max(0.05, 1.0 - p.x * p.x * 0.95);
    float blade = 1.0 - smoothstep(0.06 * taper, 0.34 * taper, curve);
    float core = 1.0 - smoothstep(0.0, 0.12 * taper, curve);
    alpha = blade * 0.94;
    col = mix(vTint * 0.95, vec3(1.12, 1.04, 0.62), core * 0.78);
  } else if (kind < 4.5) {
    // 4: Blazing tossed fire pill orb with comet tail (离火抛丹)
    float n = fbm(p * 4.5 - vec2(uTime * 6.0, 0.0));
    float orb = 1.0 - smoothstep(0.28, 0.76, length(p - vec2(0.22, 0.0)));
    float tail = smoothstep(-0.98, 0.18, p.x) * (1.0 - smoothstep(0.0, 0.56, abs(p.y) + (n - 0.5) * 0.26)) * (1.0 - smoothstep(0.26, 0.58, p.x));
    float core = 1.0 - smoothstep(0.0, 0.36, length(p - vec2(0.22, 0.0)));
    alpha = clamp(orb * 0.98 + tail * 0.86, 0.0, 0.98);
    col = mix(vec3(0.20, 0.06, 0.04), vec3(1.06, 0.34, 0.14), tail * 0.85 + orb * 0.5);
    col = mix(col, vec3(1.24, 0.92, 0.38), core * 0.92);
  } else {
    // 5: Sharp ink bamboo leaf / bronze stele blade
    float d = abs(p.y) / max(0.05, 1.0 - p.x * p.x * 0.95);
    float body = 1.0 - smoothstep(0.10, 0.52, d);
    float spine = 1.0 - smoothstep(0.0, 0.14, d);
    alpha = body * 0.92;
    col = mix(vTint * 0.78, vec3(1.06, 1.04, 0.84), spine * 0.65);
  }

  alpha *= smoothstep(0.0, 0.15, life);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.28)), alpha);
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
    // Comet head at y=-0.62, roaring flame & dark sumi smoke trail upward to y=+1.0
    float n = fbm(vec2(p.x * 5.0 + seed, p.y * 4.5 - uTime * 7.0));
    float headD = length((p - vec2(0.0, -0.58)) * vec2(1.0, 1.25));
    float core = 1.0 - smoothstep(0.0, 0.34, headD);
    float outer = 1.0 - smoothstep(0.18, 0.56, headD + (n - 0.5) * 0.22);
    float tailW = mix(0.46, 0.14, clamp((p.y + 0.6) / 1.6, 0.0, 1.0));
    float tail = step(-0.62, p.y) * (1.0 - smoothstep(tailW * 0.35, tailW + 0.16, abs(p.x + (n - 0.5) * 0.24))) * (1.0 - smoothstep(0.2, 1.0, p.y));
    vec3 smoke = mix(vec3(0.08, 0.05, 0.05), vec3(0.96, 0.30, 0.12), smoothstep(0.3, 0.95, 1.0 - (p.y + 0.6) * 0.68));
    vec3 col = mix(smoke, vec3(1.26, 0.92, 0.36), clamp(core * 1.1 + outer * 0.42, 0.0, 1.0));
    float alpha = clamp(outer * 0.98 + tail * 0.88, 0.0, 0.98);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(min(col, vec3(1.30)), alpha);
  } else {
    // Impact rising fire pillar plume (fades out cleanly)
    float fade = 1.0 - prog;
    float n = fbm(vec2(p.x * 4.5 + seed, vUv.y * 5.0 - uTime * 6.5));
    float width = mix(0.68, 0.34, vUv.y) * (0.75 + 0.45 * prog);
    float body = (1.0 - smoothstep(width * 0.3, width + 0.14, abs(p.x + (n - 0.5) * 0.28))) * (1.0 - smoothstep(0.45, 0.98, vUv.y));
    float hotCore = (1.0 - smoothstep(0.0, width * 0.48, abs(p.x))) * (1.0 - smoothstep(0.18, 0.72, vUv.y));
    vec3 col = mix(vec3(0.18, 0.06, 0.04), vec3(1.06, 0.34, 0.14), smoothstep(0.1, 0.65, body));
    col = mix(col, vec3(1.26, 0.94, 0.42), hotCore * fade * 1.15);
    float alpha = body * smoothstep(0.0, 0.18, fade) * 0.90;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(min(col, vec3(1.28)), alpha);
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

  if (style < 1.5) {
    // 0 = 青莲剑歌 (cyan ink-jade lotus), 1 = 红莲业火阵 (vermilion karma fire lotus)
    float isRed = step(0.5, style);
    float bloom = smoothstep(0.0, 0.24, prog);
    float rr = r / max(0.28, 0.42 + 0.58 * bloom);
    float rotA = ang + uTime * (isRed > 0.5 ? 0.65 : 0.42) + seed;
    float pOuter = 0.54 + 0.38 * abs(cos(rotA * 4.0));
    float pInner = 0.34 + 0.26 * abs(cos(rotA * 4.0 + 0.39));
    float outerFill = (1.0 - smoothstep(pOuter - 0.09, pOuter + 0.03, rr)) * smoothstep(0.14, 0.30, rr);
    float outerEdge = 1.0 - smoothstep(0.0, 0.042, abs(rr - pOuter));
    float innerFill = (1.0 - smoothstep(pInner - 0.08, pInner + 0.03, rr)) * smoothstep(0.08, 0.20, rr);
    float innerEdge = 1.0 - smoothstep(0.0, 0.038, abs(rr - pInner));
    float veins = step(0.92, abs(cos(rotA * 4.0))) * (1.0 - smoothstep(0.12, pOuter - 0.06, rr));
    float heart = 1.0 - smoothstep(0.06, 0.24, rr);
    float lotusAlpha = clamp(outerFill * 0.62 + outerEdge * 0.90 + innerFill * 0.72 + innerEdge * 0.88 + heart * 0.95, 0.0, 0.96);
    alpha = lotusAlpha * fade;
    vec3 rimDark = isRed > 0.5 ? vec3(0.22, 0.04, 0.03) : vec3(0.05, 0.14, 0.14);
    vec3 petalTone = mix(rimDark, vTint * 1.12, smoothstep(0.18, 0.72, innerFill * 0.6 + outerFill * 0.5 + 0.25));
    petalTone = mix(petalTone, isRed > 0.5 ? vec3(1.22, 0.78, 0.30) : vec3(1.06, 1.20, 1.16), max(outerEdge, innerEdge) * 0.62 + veins * 0.28);
    col = mix(petalTone, vec3(1.24, 0.98, 0.42), heart * 0.95);
  } else if (style < 2.5) {
    // 2: 三昧丹火环 (expanding roaring double-layer amber-cinnabar fire wave)
    float n = fbm(vec2(ang * 3.0 + seed, r * 6.0 - uTime * 3.2));
    float waveR = 0.22 + 0.68 * smoothstep(0.0, 0.85, prog);
    float wave = 1.0 - smoothstep(0.0, 0.19, abs(r - waveR + (n - 0.5) * 0.14));
    float inner = 1.0 - smoothstep(0.0, 0.12, abs(r - max(0.08, waveR - 0.16)));
    float ember = (1.0 - smoothstep(0.0, 0.08, abs(r - waveR))) * smoothstep(0.32, 0.75, n);
    alpha = clamp(wave * 0.92 + inner * 0.64, 0.0, 0.96) * fade;
    col = mix(vec3(0.18, 0.06, 0.04), vTint * 1.12, wave * 0.85);
    col = mix(col, vec3(1.24, 0.88, 0.34), ember * 0.85 + inner * 0.55);
  } else if (style < 3.5) {
    // 3: 乾坤/奇门/万剑镇岳 Bagua golden compass shockwave ring
    float waveR = 0.18 + 0.74 * smoothstep(0.0, 0.82, prog);
    float ringA = 1.0 - smoothstep(0.0, 0.06, abs(r - waveR));
    float ringB = 1.0 - smoothstep(0.0, 0.04, abs(r - max(0.06, waveR - 0.16)));
    float runes = step(0.35, sin(ang * 12.0 + uTime * 2.2)) * (1.0 - smoothstep(0.0, 0.065, abs(r - max(0.05, waveR - 0.08))));
    float octR = max(abs(p.x) * 0.707 + abs(p.y) * 0.707, max(abs(p.x), abs(p.y)));
    float oct = (1.0 - smoothstep(0.0, 0.04, abs(octR - waveR * 0.92))) * 0.78;
    alpha = clamp(ringA * 0.96 + ringB * 0.66 + runes * 0.76 + oct * 0.7, 0.0, 0.98) * fade;
    col = mix(vTint * 0.92, vec3(1.22, 1.04, 0.50), ringA * 0.75 + runes * 0.48);
  } else {
    // 4: 神霄天雷 / 九天落雷 / 朱砂爆符 radial lightning cracks or octagonal fire seal
    float n = fbm(p * 6.0 + seed * 3.0);
    float waveR = 0.25 + 0.66 * smoothstep(0.0, 0.65, prog);
    float ring = 1.0 - smoothstep(0.0, 0.075, abs(r - waveR));
    float cracks = step(0.66, abs(sin(ang * 6.0 + n * 4.2))) * (1.0 - smoothstep(0.15, 0.92, r));
    float core = 1.0 - smoothstep(0.0, 0.34, r);
    alpha = clamp(ring * 0.92 + cracks * 0.85 + core * 0.72 * (1.0 - prog * 0.6), 0.0, 0.96) * fade;
    col = mix(vTint * 0.95, vec3(1.24, 1.18, 1.02), core * 0.85 + ring * 0.45);
  }

  if (alpha < 0.02) discard;
  gl_FragColor = vec4(min(col, vec3(1.28)), alpha);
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
    // Pulsing gilt rune beam between Bagua pillars
    float pulse = 0.72 + 0.28 * sin(vUv.x * 16.0 - uTime * 7.5 + seed);
    float core = 1.0 - smoothstep(0.0, 0.36, abs(y));
    float halo = 1.0 - smoothstep(0.18, 0.96, abs(y));
    float endF = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
    vec3 col = mix(vTint * 0.95, vec3(1.22, 1.02, 0.50), core * 0.85);
    gl_FragColor = vec4(col, (core * 0.92 + halo * 0.44) * pulse * endF * life);
  } else if (mode < 1.5) {
    // Crackling violet-white electric fence between Thunder Prison ponds
    float jig = sin(vUv.x * 18.0 - uTime * 30.0 + seed) * 0.34;
    float arc = 1.0 - smoothstep(0.0, 0.32, abs(y - jig));
    float core = 1.0 - smoothstep(0.0, 0.14, abs(y - jig));
    vec3 col = mix(vec3(0.60, 0.44, 1.08), vec3(1.24, 1.18, 1.30), core * 0.90);
    gl_FragColor = vec4(col, clamp(arc * 0.92, 0.0, 0.96) * life);
  } else {
    // Shimmering golden constellation link on Starry Array kill relay
    float core = 1.0 - smoothstep(0.0, 0.38, abs(y));
    float dash = smoothstep(0.12, 0.48, sin(vUv.x * 20.0 - uTime * 12.0));
    vec3 col = mix(vTint, vec3(1.20, 1.08, 0.62), core * 0.82);
    gl_FragColor = vec4(col, core * mix(0.45, 1.0, dash) * life * 0.92);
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
  float band = 1.0 - smoothstep(0.0, 0.095, abs(r - 0.86));
  float wave = 0.5 + 0.5 * sin(ang * 2.0 - uTime * 4.5);
  vec2 orb1 = vec2(cos(uTime * 2.25) * 0.86, sin(uTime * 2.25) * 0.86);
  vec2 orb2 = -orb1;
  float g1 = 1.0 - smoothstep(0.04, 0.16, length(p - orb1));
  float g2 = 1.0 - smoothstep(0.04, 0.16, length(p - orb2));
  vec3 cRing = mix(vec3(0.16, 0.62, 0.60), vec3(1.12, 0.90, 0.38), wave);
  vec3 col = mix(cRing, vec3(1.22, 1.18, 0.98), clamp(g1 + g2, 0.0, 1.0) * 0.85);
  float alpha = clamp(band * (0.48 + wave * 0.42) + (g1 + g2) * 0.95, 0.0, 0.96);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(col, alpha);
}
`;
