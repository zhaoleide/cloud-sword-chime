/**
 * Post-processing shader placed AFTER OutputPass (in sRGB display space):
 * - Radial air shockwave distortion on unsheathe cleave and thunder strikes
 * - High-contrast monochrome ink inversion during Nascent Inner-Demon Tribulation
 * - Delicate Xuan rice-paper vignette and micro fiber grain
 */
export const InkPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uShockCenter: { value: [0.5, 0.5] },
    uShockRadius: { value: 0.0 },
    uShockAmp: { value: 0.0 },
    uMonoMix: { value: 0.0 },
    uFlashMix: { value: 0.0 },
    uCinemaDim: { value: 0.0 },
    uVignette: { value: 0.32 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uShockCenter;
    uniform float uShockRadius;
    uniform float uShockAmp;
    uniform float uMonoMix;
    uniform float uFlashMix;
    uniform float uCinemaDim;
    uniform float uVignette;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;

      // Radial air distortion shockwave
      if (uShockAmp > 0.0005) {
        vec2 diff = uv - uShockCenter;
        float dist = length(diff);
        float wave = exp(-pow((dist - uShockRadius) * 16.0, 2.0));
        vec2 dir = dist > 0.0001 ? diff / dist : vec2(0.0);
        uv += dir * wave * uShockAmp;
      }

      vec4 tex = texture2D(tDiffuse, clamp(uv, 0.001, 0.999));
      vec3 col = tex.rgb;

      // High-contrast monochrome inner-demon world shift (keeps cinnabar/gold hints subtle)
      if (uMonoMix > 0.001) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        float inkContrast = smoothstep(0.16, 0.84, lum);
        vec3 inverted = vec3(1.0 - inkContrast * 0.92);
        col = mix(col, inverted, uMonoMix * 0.82);
      }

      // Brief thunder flash silhouette accent (never blinding pure white)
      if (uFlashMix > 0.001) {
        col = mix(col, vec3(0.92, 0.94, 0.98), uFlashMix * 0.55);
      }

      // Cinematic climax dimming ("天地失色、唯有一剑"): dim pale paper & ink horde, preserve glowing VFX cores!
      float effVig = uVignette;
      if (uCinemaDim > 0.002) {
        float lumC = dot(col, vec3(0.299, 0.587, 0.114));
        float mxC = max(col.r, max(col.g, col.b));
        float mnC = min(col.r, min(col.g, col.b));
        float satC = mxC > 0.001 ? (mxC - mnC) / mxC : 0.0;
        float vfxMask = smoothstep(0.56, 0.88, lumC + satC * 0.58);
        vec3 dimmedBg = col * mix(vec3(0.54, 0.58, 0.64), vec3(1.0), vfxMask * 0.92);
        col = mix(col, dimmedBg, uCinemaDim * 0.88);
        col *= 1.0 + uCinemaDim * vfxMask * 0.12;
        effVig += uCinemaDim * 0.26;
      }

      // Rice-paper micro fiber texture
      float grain = (rand(uv * 480.0 + fract(uTime * 0.05)) - 0.5) * 0.022;
      col += grain;

      // Ancient scroll soft vignette
      float d = length((vUv - 0.5) * vec2(1.12, 1.0));
      float vig = smoothstep(0.36, 0.95, d);
      col *= (1.0 - vig * effVig);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};
