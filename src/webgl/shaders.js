/**
 * @fileoverview Shared GLSL vertex/fragment shaders and safe WebGL program compiler/linker.
 */

export const BASE_VS = `
attribute vec3 aPos0, aPos1, aPos2, aCol0, aCol1, aVec;
attribute vec4 aSF;
uniform mat3 uR;
uniform float uT, uBloom, uF, uAsp, uPs, uAlpha, uBias, uHair, uZoom, uPulse, uDur, uYOff, uInk, uPtsKeep, uLineKeep, uAtmoKeep, uMotion, uWind, uGlow;
uniform vec2 uMouseNDC, uMouseVel;
varying vec4 vC;
varying float vMode;

vec3 flow(vec3 p, float t){
  return vec3(
    sin(p.y * 1.9 + t * 0.55) + 0.6 * sin(p.z * 3.1 + p.x * 1.3 + t * 0.37),
    sin(p.x * 2.2 + t * 0.47 + 1.7) + 0.6 * sin(p.z * 2.7 - t * 0.41 + p.y * 0.9),
    sin(p.x * 2.9 + p.y * 1.1 + t * 0.43) + 0.6 * sin(p.y * 2.5 - t * 0.52)
  );
}

vec3 bloomPos(vec3 p0, vec3 p1, vec3 p2, float b){
  vec3 ctrl = 2.0 * p1 - 0.5 * (p0 + p2);
  float inv = 1.0 - b;
  return inv * inv * p0 + 2.0 * inv * b * ctrl + b * b * p2;
}

vec3 toInk(vec3 c) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 chroma = c - lum;
  float baseLum = mix(0.66, 0.13, smoothstep(0.05, 1.0, lum));
  return clamp(vec3(baseLum) + chroma * 0.72, 0.04, 0.78);
}

void main(){
  float s = aSF.x;
  float tip = aSF.y;
  float delay = aSF.z;
  float uCoord = aSF.w;

  // Atmosphere: Rain streaks (-5.0)
  if (uCoord < -4.5) {
    if (s > uAtmoKeep) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vMode = 1.0; return; }
    float fall = fract(uT * uMotion * (0.45 + 0.35 * s) + delay);
    vec3 p = aPos0 + vec3(-0.32 * uWind, -4.5, 0.0) * fall + aPos1 * tip;
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    gl_PointSize = 1.0;
    vec3 col = mix(aCol1, vec3(0.22, 0.28, 0.36), uInk);
    vC = vec4(col, uAlpha * sin(fall * 3.14159));
    vMode = 1.0;
    return;
  }

  // Atmosphere: Blinking Fireflies (-4.0) with bloom gather & cursor lantern attraction
  if (uCoord < -3.5) {
    if (s > uAtmoKeep) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vMode = 2.0; return; }
    float life = fract(uT * 0.035 * uMotion + s * 15.1);
    vec3 p = aPos0 + aPos1 * life + aPos2 * sin(life * 6.28318 + s * 20.0);
    p = mix(p, p * 0.72 + vec3(0.0, 0.22, 0.18), 0.36 * uBloom);
    p += 0.14 * uMotion * uWind * flow(p * 1.1, uT * 0.8);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
    float md = length(sp - uMouseNDC);
    vec2 lantern = (uMouseNDC - sp) * exp(-md * md * 2.6) * 0.55;
    q += vec3(lantern.x + uMouseVel.x * 0.16, lantern.y - uMouseVel.y * 0.16, 0.22) * exp(-md * md * 1.8) * uMotion;
    w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    float blink = pow(0.5 + 0.5 * sin(uT * uMotion * (1.7 + s * 2.1) + delay * 40.0), 2.5);
    gl_PointSize = uPs * (6.0 / w) * sqrt(uZoom) * (2.2 + 2.4 * blink);
    vec3 col = mix(aCol1 * uGlow, vec3(0.74, 0.44, 0.08), uInk);
    vC = vec4(col, uAlpha * (0.14 + 0.86 * blink) * sin(life * 3.14159));
    vMode = 2.0;
    return;
  }

  if (uCoord < -0.5) {
    if (s > uPtsKeep) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vMode = 2.0; return; }
    float isAmbient = step(uCoord, -1.5);
    float isPetal = step(uCoord, -2.5);
    float vis = mix(smoothstep(delay, delay + 0.18, uBloom), 1.0, isAmbient);
    if (isPetal > 0.5) vis = smoothstep(delay, delay + 0.25, uBloom);
    if (vis < 0.005) {
      gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
      gl_PointSize = 0.0;
      vC = vec4(0.0);
      vMode = 2.0;
      return;
    }
    float spd = isPetal > 0.5 ? 0.048 : mix(0.06, 0.032, isAmbient);
    float life = fract(uT * spd * uMotion + s * 13.7);
    vec3 p = aPos0 + aPos1 * life + aPos2 * sin(life * 6.28318 + s * 24.0);
    p += 0.08 * uMotion * uWind * flow(p * 1.3, uT * 0.9);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
    float md = length(sp - uMouseNDC);
    q += vec3(uMouseVel.x, -uMouseVel.y, 0.25) * exp(-md * md * 10.0) * (isPetal > 0.5 ? 0.45 : 0.24) * uMotion;
    w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    float fade = sin(life * 3.14159);
    float pScale = isPetal > 0.5 ? 3.2 : mix(1.4, 2.2, isAmbient);
    gl_PointSize = uPs * (6.0 / w) * sqrt(uZoom) * pScale * (0.65 + 0.55 * s);
    vec3 col = aCol1 * uGlow * (1.0 + 0.35 * uPulse);
    col = mix(col, toInk(col), uInk);
    vC = vec4(col, uAlpha * vis * fade * mix(0.92, 0.48, isAmbient - isPetal * 0.4));
    vMode = isPetal > 0.5 ? 3.0 + fract(uT * 0.16 * uMotion + s * 7.3) : 2.0;
    return;
  }

  // Adaptive vertex thinning (uPtsKeep for opaque points, uLineKeep for hair/conn lines)
  if (s > uPtsKeep && uAlpha >= 0.99) {
    gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
    gl_PointSize = 0.0;
    vC = vec4(0.0);
    vMode = 1.0;
    return;
  }
  if (s > uLineKeep && uAlpha < 0.99) {
    gl_Position = vec4(9.0, 9.0, 9.0, 1.0);
    gl_PointSize = 0.0;
    vC = vec4(0.0);
    vMode = 1.0;
    return;
  }

  if (uCoord > 1.5) {
    float ripplePhase = fract(uT * 0.22 * uMotion + (uCoord - 2.0));
    float scale = 0.65 + 0.55 * ripplePhase;
    vec3 p = vec3(aPos2.x * scale, aPos2.y, aPos2.z * scale);
    vec3 q = uR * p;
    float w = 6.0 - q.z;
    gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
    gl_PointSize = 1.0;
    vec3 col = mix(aCol1, toInk(aCol1), uInk);
    vC = vec4(col, uAlpha * sin(ripplePhase * 3.14159) * smoothstep(0.05, 0.4, uBloom));
    vMode = 1.0;
    return;
  }

  float raw = clamp((uBloom - delay) / uDur, 0.0, 1.0);
  float bS = raw * raw * (3.0 - 2.0 * raw);
  float b = mix(bS, 1.0 - pow(1.0 - raw, 2.3), 0.32);
  b += 0.014 * uMotion * sin(raw * 9.42477) * sin(raw * 3.14159);
  b = clamp(b, 0.0, 1.02);

  vec3 p = bloomPos(aPos0, aPos1, aPos2, b);
  float breathScale = (0.65 + 0.35 * b) * uMotion * uWind;
  p += 0.042 * breathScale * flow(p, uT);
  p += 0.011 * breathScale * flow(p * 3.7 + 4.0, uT * 1.9);
  p += 0.003 * uMotion * uWind * vec3(sin(uT * 2.3 + s * 90.0), cos(uT * 2.9 + s * 70.0), sin(uT * 1.7 + s * 50.0));

  float hairScale = 0.22 + 0.78 * smoothstep(0.10, 0.92, b);
  vec3 hv = aVec * uHair * hairScale * (0.7 + 0.5 * uMotion * uWind * sin(uT * 1.4 + s * 40.0));
  hv += length(aVec) * 0.38 * hairScale * uMotion * uWind * vec3(sin(uT * 2.1 + s * 61.0), cos(uT * 1.7 + s * 47.0), sin(uT * 1.3 + s * 29.0));
  p += tip * hv;

  vec3 q = uR * p;
  float w = 6.0 - q.z;
  vec2 sp = vec2(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom) / w;
  float md = length(sp - uMouseNDC);
  float breeze = exp(-md * md * 18.0);
  q += vec3(uMouseVel.x, -uMouseVel.y, -0.35) * breeze * (0.06 + 0.14 * tip) * (0.4 + 0.6 * b) * uMotion;
  if (uPulse > 0.001) {
    float wave = sin(length(p) * 5.0 - (1.0 - uPulse) * 14.0);
    q += normalize(q + vec3(0.001)) * uPulse * 0.03 * wave * uMotion;
  }

  w = 6.0 - q.z;
  gl_Position = vec4(q.x * uF * uZoom / uAsp, (q.y + uYOff) * uF * uZoom, (-q.z * 0.15 - uBias) * w, w);
  gl_PointSize = uPs * (6.0 / w) * mix(1.0, sqrt(uZoom), 0.7);

  float colReveal = smoothstep(0.08, 0.85, b);
  vec3 col = mix(aCol0, aCol1, colReveal);
  float openingGlow = sin(raw * 3.14159) * 0.22 * uGlow;
  float pulseGlow = uPulse * 0.25 * (0.5 + 0.5 * sin(uCoord * 6.0 + s * 10.0)) * uGlow;
  float depthCue = mix(1.0, clamp(0.86 + 0.16 * q.z, 0.74, 1.08), 1.0 - uInk);
  col = min(vec3(1.0), col * depthCue * (1.0 + openingGlow + pulseGlow));
  col = mix(col, toInk(col), uInk);

  vC = vec4(col, uAlpha * (1.0 - 0.45 * tip));
  vMode = 1.0;
}`;

export const FS_PTS = `
precision mediump float;
varying vec4 vC;
varying float vMode;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (vMode > 2.5) {
    float ang = (vMode - 3.0) * 6.28318;
    float c = cos(ang), sn = sin(ang);
    vec2 q = vec2(uv.x * c - uv.y * sn, uv.x * sn + uv.y * c);
    float m = smoothstep(0.24, 0.10, q.x * q.x * 1.2 + q.y * q.y * 3.8);
    if (m < 0.02) discard;
    gl_FragColor = vec4(vC.rgb, vC.a * m);
  } else if (vMode > 1.5) {
    float g = exp(-r2 * 14.0) * smoothstep(0.25, 0.02, r2);
    if (g < 0.01) discard;
    gl_FragColor = vec4(vC.rgb, vC.a * g);
  } else {
    if (r2 > 0.27) discard;
    gl_FragColor = vC;
  }
}`;

export const FS_LINE = `
precision mediump float;
varying vec4 vC;
varying float vMode;
void main(){
  gl_FragColor = vC;
}`;

export const ATTRIB_NAMES = ['aPos0', 'aPos1', 'aPos2', 'aCol0', 'aCol1', 'aVec', 'aSF'];
export const UNIFORM_NAMES = [
     'uR', 'uT', 'uBloom', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair',
     'uZoom', 'uPulse', 'uDur', 'uYOff', 'uInk', 'uPtsKeep', 'uLineKeep', 'uAtmoKeep',
     'uMotion', 'uWind', 'uGlow', 'uMouseNDC', 'uMouseVel', 'uCustom'
];

export function compileShader(gl, type, src) {
     const s = gl.createShader(type);
     gl.shaderSource(s, src);
     gl.compileShader(s);
     if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
     return s;
}

export function createShaderProgram(gl, vsSource, fsSrc) {
     let p = null, vs = null, fs = null;
     try {
          p = gl.createProgram();
          vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
          fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
          gl.attachShader(p, vs);
          gl.attachShader(p, fs);
          // Pin attribute locations deterministically to 0..6 so enableVertexAttribArray runs once at init
          for (let i = 0; i < ATTRIB_NAMES.length; i++) {
               gl.bindAttribLocation(p, i, ATTRIB_NAMES[i]);
          }
          gl.linkProgram(p);
          if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
     } catch (err) {
          if (vs) gl.deleteShader(vs);
          if (fs) gl.deleteShader(fs);
          if (p) gl.deleteProgram(p);
          throw err;
     }
     gl.deleteShader(vs);
     gl.deleteShader(fs);
     const loc = {};
     for (let i = 0; i < ATTRIB_NAMES.length; i++) loc[ATTRIB_NAMES[i]] = gl.getAttribLocation(p, ATTRIB_NAMES[i]);
     const U = {};
     for (const n of UNIFORM_NAMES) U[n] = gl.getUniformLocation(p, n);
     return { p, loc, U, frameTag: -1 };
}
