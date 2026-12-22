"use strict";
{
const $ = id => document.getElementById(id);

// ---- language: Korean, or English with ?lang=en ----
const EN = new URLSearchParams(location.search).get("lang") === "en", T = (ko, en) => EN ? en : ko;
if (EN) {
  document.documentElement.lang = "en"; document.title = "Liquid fire viewer";
  $("msg").textContent = "Lighting the fire"; $("ttl").textContent = "Liquid Fire";
  $("lead").textContent = "Fire that flows like a liquid in a glass. Click the glass to pour it out, and it fills up again.";
  $("clr").textContent = "Fire color"; $("fresh").textContent = "Start over"; $("shake").textContent = "Shake";
  $("stage").setAttribute("aria-label", "3D fire");
  $("hint").innerHTML = "<span><b>Click the glass</b> to pour</span><span><b>Drag inside</b> to stir</span><span><b>Drag empty space</b> to orbit</span>";
}

// ---- settings ----
const SLIDERS = [
  { id: "fill", name: T("불의 양", "Amount"), min: 0.15, max: 0.75, step: 0.05, lo: T("적게", "Little"), hi: T("가득", "Full"), x: 1 },
  { id: "visc", name: T("점성", "Thickness"), min: 0, max: 1, step: 0.02, lo: T("물처럼", "Like water"), hi: T("꿀처럼", "Like honey") },
  { id: "gravity", name: T("중력", "Gravity"), min: 0, max: 2, step: 0.05, lo: T("없음", "None"), hi: T("강하게", "Strong") },
  { id: "ratio", name: T("용기 비율", "Glass shape"), min: 0.6, max: 1.8, step: 0.1, lo: T("넓고 낮게", "Wide"), hi: T("좁고 높게", "Tall"), x: 1 },
  { id: "flame", name: T("불꽃 세기", "Flame"), min: 0, max: 2, step: 0.05, lo: T("약하게", "Low"), hi: T("세게", "High") },
  { id: "smoke", name: T("연기 양", "Smoke"), min: 0, max: 1, step: 0.05, lo: T("없음", "None"), hi: T("많이", "Heavy"), x: 1 },
];
const PRESETS = [
  { name: T("흐르는 불", "Flowing"), fill: 0.4, visc: 0, gravity: 1, ratio: 1, flame: 0.8, smoke: 0.25 },
  { name: T("뭉치는 불", "Clumping"), fill: 0.5, visc: 0.6, gravity: 1, ratio: 1, flame: 1.1, smoke: 0.4 },
  { name: T("무중력", "Weightless"), fill: 0.25, visc: 0.06, gravity: 0, ratio: 1, flame: 0.7, smoke: 0.3 },
];
// cool = colour deep inside, then ember, flame, hottest
const COLORS = [
  { name: T("붉은 불", "Red"), dot: "linear-gradient(#ffb13b 45%,#b3120a)", c: [[0.5, 0.012, 0.008], [0.9, 0.06, 0.01], [1, 0.33, 0.04], [1, 0.8, 0.36]] },
  { name: T("푸른 불", "Blue"), dot: "linear-gradient(#ff9a2e 45%,#2f55ff)", c: [[0.03, 0.12, 1], [0.95, 0.13, 0.015], [1, 0.42, 0.06], [1, 0.82, 0.4]] },
  { name: T("구리 불", "Copper"), dot: "linear-gradient(#b6ff7a 45%,#0a8f6a)", c: [[0, 0.22, 0.3], [0.01, 0.5, 0.2], [0.22, 0.95, 0.3], [0.85, 1, 0.6]] },
  { name: T("보라 불", "Violet"), dot: "linear-gradient(#ffa7d8 45%,#4a1fd1)", c: [[0.09, 0.03, 0.9], [0.5, 0.03, 0.75], [1, 0.16, 0.5], [1, 0.55, 0.62]] },
];
const state = { ...PRESETS[0], color: 0 }; delete state.name;
const phone = matchMedia("(max-width:820px)").matches && matchMedia("(pointer:coarse)").matches;
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

// ---- WebGL ----
const canvas = document.createElement("canvas"); $("stage").prepend(canvas);
const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
if (!gl) $("msg").textContent = T("이 기기에서는 3D 화면을 열 수 없어요. 다른 브라우저로 열어 주세요.", "This device cannot open the 3D view. Please try another browser.");
const HDR = gl && gl.getExtension("EXT_color_buffer_float"); gl?.getExtension("OES_texture_float_linear");
const VS = `#version 300 es
out vec2 uv; void main(){ uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0, 1); }`;
const MAIN = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 o;
uniform sampler3D liq, gas, spl; uniform vec3 dimS; uniform float spill;
uniform vec3 eye, ex, ey, ez, pos, dimG, dimL, org, c0, c1, c2, c3;
uniform mat3 rot;          // glass -> world
uniform vec2 asp; uniform float R, H, time, glow, hf, flame, floorY, seed;
const float WALL = .035, BASE = .085;
float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
vec2 L(vec3 p){ return texture(liq, (p + org) / dimL).rg; }
vec2 G(vec3 p){ return texture(gas, (p + org) / dimG).rg; }
vec3 fire(float t){ return t < .5 ? mix(c1 * .25, c1, t * 2.) : t < .8 ? mix(c1, c2, (t - .5) / .3) : mix(c2, c3, min(1., (t - .8) / .3)); }
// a dim room with two tall soft lights, only seen in reflections
vec3 room(vec3 d){ vec3 w = rot * d; float a = atan(w.x, w.z);
  float s = smoothstep(.34, .2, abs(a - .9)) * smoothstep(-.25, .1, w.y) * smoothstep(.95, .6, w.y) + .5 * smoothstep(.2, .1, abs(a + 1.9)) * smoothstep(-.3, .1, w.y) * smoothstep(.9, .6, w.y);
  return vec3(.75, .85, 1.) * s * 1.5 + mix(vec3(.02, .015, .012), vec3(.03, .035, .05), w.y * .5 + .5); }

// light collected through the glass; returns colour and what still shines through
vec4 volume(vec3 ro, vec3 rd, float tmax, float steps, float jit){
  vec3 a = (-org - ro) / rd, b = (dimG - org - ro) / rd, lo = min(a, b), hi = max(a, b);
  float t0 = max(0., max(lo.x, max(lo.y, lo.z))), t1 = min(tmax, min(hi.x, min(hi.y, hi.z)));
  vec3 col = vec3(0); float tr = 1.; if (t1 <= t0) return vec4(col, tr);
  float dt = (t1 - t0) / steps, t = t0 + dt * jit; float was = 0.; vec3 up = vec3(0, 1, 0) * rot;
  for (float i = 0.; i < steps; i++, t += dt) {
    vec3 p = ro + rd * t; float r = length(p.xz); bool in_ = p.y > 0. && (p.y < H ? r < R : p.y < H + .29 && r < R + .1);
    float d = 0.; vec2 l = vec2(0);
    if (in_) { l = L(p); d = smoothstep(.3, .46, l.r); }
    if (d > .01) {
      if (was < .5 && d >= .5) {                 // entering the liquid: a wet, shiny skin
        float e = hf * 1.6; vec3 n = -normalize(vec3(L(p+vec3(e,0,0)).r-L(p-vec3(e,0,0)).r, L(p+vec3(0,e,0)).r-L(p-vec3(0,e,0)).r, L(p+vec3(0,0,e)).r-L(p-vec3(0,0,e)).r) + 1e-5);
        if (r < R - hf * 1.2) { float f = .04 + .7 * pow(1. - abs(dot(n, rd)), 4.); col += tr * f * (room(reflect(rd, n)) + fire(.75) * .35 * glow); }
      }
      // veins of fire inside the liquid
      float n = noise(p * 9. + vec3(0, -time * .35, time * .2)) * .65 + noise(p * 21. - vec3(0, time * .6, 0)) * .35;
      float h = clamp(l.g * 1.25 + (n - .5) * .75 * smoothstep(.02, .35, l.g), 0., 1.15);
      float deep = (1. - smoothstep(.12, .5, h)) * (.5 + n);
      vec3 e = c0 * deep * .62 + fire(h) * smoothstep(.16, .8, h) * (1.1 + 3.4 * h * h);
      col += tr * e * d * dt; tr *= exp(-d * dt * (.35 + 3.4 * smoothstep(.2, .9, h)));
    } else if (p.y > -.0 && (p.y > H || r < R)) {
      vec2 g = G(p);
      if (g.r + g.g > .012) {
        vec3 q = p - up * time * 1.15; float n = noise(q * vec3(8.)) * .6 + noise(q * 17. - up * time * .8) * .4;
        float f = g.r * 1.7, k = clamp(f * 1.35 - (1. - n) * .72, 0., 1.);     // noise eats the thin parts: tongues
        vec3 e = fire(.12 + k * .82) * smoothstep(.0, .35, k) * (.7 + 3. * k * k) + c0 * .10 * smoothstep(.0, .2, k) * smoothstep(.45, .1, k);
        float s = 0.;                                                         // smoke: thin curling strands
        if (g.g > .02) { vec3 w = p * 2.6 - up * time * .85; w += (vec3(noise(w * 1.3), noise(w * 1.3 + 7.), noise(w * 1.3 + 15.)) - .5) * 1.7;
          float m = 1. - abs(noise(w * vec3(1.5, .9, 1.5)) * 2. - 1.), m2 = noise(w * 3.4); float high = 1. - smoothstep(.6, 1., (p.y + org.y) / dimG.y);
          s = g.g * high * pow(m, 5.) * (.35 + m2) * 7.; }
        col += tr * dt * (e * 1.9 + s * (vec3(.085, .085, .1) + fire(.6) * .16 * glow)); tr *= exp(-dt * (k * 1.5 + s * 2.6));
      }
    }
    was = d; if (tr < .02) break;
  }
  return vec4(col, tr);
}
// fire outside the glass, in the frame of the room: the falling stream and the puddle
vec4 outside(vec3 ro, vec3 rd, float ta, float tb, float steps, float jit){
  vec3 o0 = vec3(-dimS.x * .5, 0., -dimS.z * .5), a = (o0 - ro) / rd, b = (o0 + dimS - ro) / rd, lo = min(a, b), hi = max(a, b);
  float t0 = max(ta, max(lo.x, max(lo.y, lo.z))), t1 = min(tb, min(hi.x, min(hi.y, hi.z))); vec3 col = vec3(0); float tr = 1.; if (t1 <= t0) return vec4(col, 1.);
  float dt = (t1 - t0) / steps, t = t0 + dt * jit;
  for (float i = 0.; i < steps; i++, t += dt) {
    vec3 p = ro + rd * t; vec2 s = texture(spl, (p - o0) / dimS).rg; vec2 rim = dimS.xz * .5 - abs(p.xz); s *= smoothstep(.06, .5, min(rim.x, rim.y) + (noise(p * 5.) - .5) * .3); if (s.r + s.g < .015) continue;   // no straight cut where the computed space ends
    float n = noise(p * 9. - vec3(0, time * 1.3, 0)) * .6 + noise(p * 20. - vec3(0, time * 2.2, 0)) * .4;
    float d = smoothstep(.16, .5, s.r * (.7 + .6 * n)), h = clamp(.5 + (n - .5) * 1.1, 0., 1.);
    float k = clamp(s.g * 1.7 * 1.3 - (1. - n) * .85, 0., 1.);
    vec3 e = fire(h) * (1.1 + 3. * h * h) * d * 1.5 + fire(.12 + k * .8) * smoothstep(0., .35, k) * (.7 + 2.6 * k * k) * 1.9 * (1. - d);
    col += tr * e * dt; tr *= exp(-dt * (d * 5. + k * 1.6)); if (tr < .03) break;
  }
  return vec4(col, tr);
}
// thin shine of a glass surface at distance t
vec3 shine(vec3 p, vec3 rd, vec3 n){ float f = .03 + .85 * pow(1. - abs(dot(n, rd)), 4.); return room(reflect(rd, n)) * f + (fire(.7) * glow * .10 + vec3(.02)) * pow(1. - abs(dot(n, rd)), 3.); }
vec3 glass(vec3 ro, vec3 rd, float tmax){
  vec3 col = vec3(0); float a = dot(rd.xz, rd.xz);
  for (int i = 0; i < 2; i++) { float q = i == 0 ? R + WALL : R + .004, b = dot(ro.xz, rd.xz), c = dot(ro.xz, ro.xz) - q * q, D = b*b - a*c; if (D < 0.) continue; D = sqrt(D);
    for (int s = 0; s < 2; s++) { float t = (-b + (s == 0 ? -D : D)) / a; vec3 p = ro + rd * t; if (t < 0. || t > tmax || p.y > H || p.y < (i == 0 ? -BASE : 0.)) continue; col += shine(p, rd, vec3(p.x, 0, p.z) / q) * (s == 0 ? 1. : .55) * (i == 0 ? 1. : .5); } }
  float t, r; vec3 p;
  for (int s = 0; s < 2; s++) {                                                             // rounded rim, near and far side
    vec3 q = normalize(vec3(rd.x, 0, rd.z)) * (s == 0 ? -1. : 1.) * (R + WALL * .5); t = 0.;
    vec3 c = normalize(cross(rd, vec3(0, 1, 0))); float side = dot(ro, c); q = c * clamp(side, -R - WALL * .5, R + WALL * .5);
    float along = sqrt(max(0., (R + WALL * .5) * (R + WALL * .5) - dot(q, q))); q += normalize(vec3(rd.x, 0, rd.z)) * (s == 0 ? -along : along); q.y = H;
    for (int i = 0; i < 4; i++) { t = dot(q - ro, rd); p = ro + rd * t; vec2 e = normalize(p.xz) * (R + WALL * .5); q = vec3(e.x, H, e.y); }
    float d = length(ro + rd * dot(q - ro, rd) - q); vec3 n = normalize(p - q + 1e-5);
    col += (vec3(.10, .11, .13) + room(reflect(rd, n)) * .8 + fire(.72) * glow * .5) * smoothstep(WALL * .5, WALL * .22, d) * (s == 0 ? 1. : .6);
  }
  for (int i = 0; i < 2; i++) { t = ((i == 0 ? 0. : -BASE) - ro.y) / rd.y; p = ro + rd * t; r = length(p.xz);  // thick base, lit by the liquid above
    if (t > 0. && t < tmax && r < R + WALL) { vec2 l = L(vec3(p.xz * .92, .05).xzy); float ring = smoothstep(.09, .0, abs(r - R * .93)); col += (c0 * .10 + fire(l.g) * l.g * .5) * l.r * (.35 + 1.5 * ring) + vec3(.05) * ring; } }
  return col;
}
void main(){
  vec2 s = (uv * 2. - 1.) * asp; vec3 rd = normalize(ez + ex * s.x + ey * s.y);
  float jit = hash(vec3(gl_FragCoord.xy, seed));
  vec3 ro_ = (eye - pos) * rot, rd_ = rd * rot;                 // into the frame of the glass
  float tf = rd.y < 0. ? (floorY - eye.y) / rd.y : 1e5;
  vec3 col = vec3(.0065, .0065, .009) + vec3(.012, .011, .014) * exp(-6. * abs(rd.y + .12));
  vec3 lit = fire(.72) * glow;
  if (tf < 40.) {
    vec3 p = eye + rd * tf; float r = length(p.xz - pos.xz), under = pos.y - floorY;
    float fade = exp(-r * .42);
    vec3 pool = (lit * .30 + c0 * .05) / (.25 + r * r * 1.2 + under) * (1. - .75 * smoothstep(R + .12, R - .05, r) * smoothstep(1.2, .5, under / max(.01, H)));
    vec3 rr = reflect(rd, vec3(0, 1, 0)); vec4 m = volume((p - pos) * rot, rr * rot, 1e5, 22., jit);
    if (spill > .0) { vec4 q = outside(p, rr, 0., 1e5, 14., jit); m.rgb = m.rgb * q.a + q.rgb;                   // the table glows under and around the puddle
      vec3 u = vec3(p.x / dimS.x + .5, .05, p.z / dimS.z + .5); float g = 0.; for (float a = 0.; a < 6.28; a += 1.0472) g += texture(spl, u + vec3(cos(a), 0, sin(a)) * .055).g + texture(spl, u + vec3(cos(a + .5), .04, sin(a + .5)) * .12).g; pool += fire(.55) * g * .16; }
    float fr = .10 + .5 * pow(1. + rd.y, 5.);
    col = mix(col, vec3(.010, .0095, .011) + pool * .32 + m.rgb * fr * .8, fade);
  }
  float mid = dot(pos + rot * vec3(0, H * .5, 0) - eye, rd);
  if (spill > 0.) { vec4 q = outside(eye, rd, mid, tf, 26., jit); col = col * q.a + q.rgb; }
  vec4 v = volume(ro_, rd_, 1e5, STEPS, jit);
  col = col * v.a + v.rgb + glass(ro_, rd_, 1e5);
  if (spill > 0.) { vec4 q = outside(eye, rd, 0., min(mid, tf), 26., jit); col = col * q.a + q.rgb; }
  o = vec4(min(col, 24.), 1);
}`;
const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 d;
void main(){ vec3 c = texture(a, uv).rgb * .1964; c += (texture(a, uv + d * 1.411).rgb + texture(a, uv - d * 1.411).rgb) * .2969; c += (texture(a, uv + d * 3.294).rgb + texture(a, uv - d * 3.294).rgb) * .0945; c += (texture(a, uv + d * 5.176).rgb + texture(a, uv - d * 5.176).rgb) * .0104; o = vec4(c, 1); }`;
const FIN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a, b, c; uniform float t;
void main(){ vec3 x = texture(a, uv).rgb + texture(b, uv).rgb * .10 + texture(c, uv).rgb * .08; x *= .8;
  x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); vec2 q = uv - .5; x *= 1. - dot(q, q) * .5;
  x = pow(clamp(x, 0., 1.), vec3(1. / 2.2)); x += (fract(sin(dot(gl_FragCoord.xy + t, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 160.; o = vec4(x, 1); }`;
function program(fs) {
  const p = gl.createProgram();
  for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
}
const pMain = program(MAIN.replace("STEPS", phone ? "64." : "96.")), pBlur = program(BLUR), pFin = program(FIN);
gl.bindVertexArray(gl.createVertexArray());
const tex3 = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); return t; };
const tLiq = tex3(), tGas = tex3(), tOut = tex3(); let spill = 0;
let W = 0, Hh = 0, quality = phone ? 0.6 : 0.8, targets = null;
function target(w, h) {
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, HDR ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h };
}
function resize() {
  const s = $("stage"), px = Math.min(devicePixelRatio || 1, 2); W = Math.max(2, Math.round(s.clientWidth * px)); Hh = Math.max(2, Math.round(s.clientHeight * px));
  canvas.width = W; canvas.height = Hh;
  if (targets) for (const x of targets) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }
  const cap = Math.min(1, Math.sqrt((phone ? 3.2e5 : 9e5) / (W * Hh * quality * quality))), w = Math.max(2, Math.round(W * quality * cap)), h = Math.max(2, Math.round(Hh * quality * cap)), q = n => [Math.max(2, w >> n), Math.max(2, h >> n)];
  targets = [target(w, h), target(...q(2)), target(...q(2)), target(...q(4)), target(...q(4))];
}

// ---- simulation, in the background ----
const worker = new Worker("sim.js"); let info = null, busy = false, amount = 1, glow = 0, back = null, cost = 0, count = 0, cell = phone ? 0.056 : 0.045, build = 0;
function rebuild() { info = null; busy = false; back = null; build++; worker.postMessage({ build: { fill: state.fill, ratio: state.ratio, h: cell } }); }
worker.onerror = () => { $("msg").hidden = false; $("msg").textContent = T("계산을 시작하지 못했어요. 새로고침해 주세요.", "The calculation could not start. Please reload the page."); };
worker.onmessage = ({ data: m }) => {
  if (m.info) {
    info = m.info; const mk = (t, x, y, z) => { gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, x, y, z, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(x * y * z * 2)); };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); mk(tLiq, info.fx, info.fy, info.fz); mk(tGas, info.nx, info.ny, info.nz); mk(tOut, info.bx, info.by, info.bz); spill = 0; return;
  }
  busy = false; if (m.id !== build || !info) return;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.bindTexture(gl.TEXTURE_3D, tLiq); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, info.fx, info.fy, info.fz, gl.RG, gl.UNSIGNED_BYTE, m.l);
  gl.bindTexture(gl.TEXTURE_3D, tGas); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, info.nx, info.ny, info.nz, gl.RG, gl.UNSIGNED_BYTE, m.g);
  spill = m.out ? 1 : 0; if (m.out) { gl.bindTexture(gl.TEXTURE_3D, tOut); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, info.bx, info.by, info.bz, gl.RG, gl.UNSIGNED_BYTE, m.b); }
  glow = m.glow; amount = m.np / m.target; back = [m.l, m.g, m.b]; $("msg").hidden = true; count++;
  cost += (m.ms - cost) * 0.05; if (count === 90 && cost > 22 && cell < 0.056) { cell = 0.056; rebuild(); }   // slower computer: coarser liquid
};

// ---- glass, camera, pointer ----
const cam = { yaw: 0.5, pitch: 0.2, dist: 3.6 }, tilt = { x: 0, z: 0, vx: 0, vz: 0, tx: 0, tz: 0 };
let shakeT = 9, shift = [0, 0], shiftV = [0, 0], held = null, stir = null, touched = false, time = 0;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
function view() {
  const H = info ? info.H : 1, R = info ? info.R : 0.5, a = W / Hh, cy = H * 0.68, cp = Math.cos(cam.pitch);
  const f = 0.36, need = Math.max((H * 0.5 + 0.62) / f, (R + 0.42) / (f * a)), d = need * cam.dist / 3.6;
  const back = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp], ez = back.map(v => -v), ex = norm(cross(ez, [0, 1, 0])), ey = cross(ex, ez), drop = (canvas.clientHeight < 300 ? 0.26 : 0.13) * f * d;
  return { eye: [back[0] * d - ey[0] * drop, cy + back[1] * d - ey[1] * drop, back[2] * d - ey[2] * drop], ex, ey, ez, asp: [f * a, f] };
}
function pose(v) {
  // tilt about the camera's own axes, so the glass follows the hand
  const fx = [v.ex[0], 0, v.ex[2]], fz = norm([v.ez[0], 0, v.ez[2]]), ang = Math.hypot(tilt.x, tilt.z) + 1e-9, ax = norm([fx[0] * tilt.x - fz[0] * -tilt.z, 1e-9, fx[2] * tilt.x - fz[2] * -tilt.z]);
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c, [x, y, z] = ax;
  const m = [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; // columns
  const H = info.H, R = info.R + 0.035, hc = H * 0.45, low = Math.min(-(hc + 0.085) * c, (H - hc) * c) - R * s, up_ = Math.min(1, Math.max(0, (ang - 0.6) / 0.7)), lift = -low + 0.32 * up_ * up_ * (3 - 2 * up_);
  const up = [m[3], m[4], m[5]], aside = shift[0] - Math.sin(Math.max(-1.57, Math.min(1.57, tilt.z))) * 0.5 * up_, center = [aside * v.ex[0], lift, aside * v.ex[2]];
  return { m, pos: [center[0] - up[0] * hc, center[1] - up[1] * hc, center[2] - up[2] * hc] };
}
const toGlass = (m, a) => [m[0] * a[0] + m[1] * a[1] + m[2] * a[2], m[3] * a[0] + m[4] * a[1] + m[5] * a[2], m[6] * a[0] + m[7] * a[1] + m[8] * a[2]];
// what is under the pointer: "in" the glass, its "wall" (side edges, rim, base), or empty space
function under(e) {
  if (!info) return "space"; const v = view(), P = pose(v), r = canvas.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width * 2 - 1) * v.asp[0], py = (1 - (e.clientY - r.top) / r.height * 2) * v.asp[1];
  const d = toGlass(P.m, norm([0, 1, 2].map(i => v.ez[i] + v.ex[i] * px + v.ey[i] * py))), o = toGlass(P.m, v.eye.map((q, i) => q - P.pos[i])), R = info.R + 0.035, H = info.H;
  const a = d[0] * d[0] + d[2] * d[2], b = o[0] * d[0] + o[2] * d[2], c = o[0] * o[0] + o[2] * o[2], D = b * b - a * (c - R * R), near = Math.sqrt(Math.max(0, c - b * b / a)); let hit = false;
  if (D > 0) for (let i = 0; i < 9; i++) { const y = o[1] + d[1] * (-b + Math.sqrt(D) * (i / 4 - 1)) / a; if (y > -0.09 && y < H) hit = true; }
  if (!hit) return "space"; const y = o[1] + d[1] * -b / a; return near > R * 0.8 || y < 0.03 || y > H - 0.03 ? "wall" : "in";
}
let pour = null;
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); const on = under(e); held = { on, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, tx: tilt.x, tz: tilt.z, t: performance.now(), at: performance.now(), far: 0 }; if (on !== "space") { touched = true; pour = null; } };
canvas.onpointermove = e => {
  if (!held) { canvas.style.cursor = { in: "pointer", wall: "ew-resize", space: "grab" }[under(e)]; return; }
  const s = Math.min(canvas.clientWidth, canvas.clientHeight), dx = (e.clientX - held.x) / s, dy = (e.clientY - held.y) / s; held.far = Math.max(held.far, Math.hypot(e.clientX - held.sx, e.clientY - held.sy)); if (held.far < 6) return;
  if (held.on === "wall") { const l = (v, m) => Math.max(-m, Math.min(m, v)); tilt.tz = l(held.tz + (e.clientX - held.sx) / s * 2.6, 1.9); tilt.tx = l(held.tx + (e.clientY - held.sy) / s * 1.8, 1.2); }
  else if (held.on === "space") { cam.yaw -= dx * 3.2; cam.pitch = Math.max(0.03, Math.min(1.2, cam.pitch + dy * 2.2)); }
  else if (info) {
    const v = view(), P = pose(v), r = canvas.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width * 2 - 1) * v.asp[0], py = (1 - (e.clientY - r.top) / r.height * 2) * v.asp[1];
    const d = [0, 1, 2].map(i => v.ez[i] + v.ex[i] * px + v.ey[i] * py), c = [P.pos[0], P.pos[1] + info.H * state.fill * 0.6, P.pos[2]], k = dot(c.map((q, i) => q - v.eye[i]), v.ez) / dot(d, v.ez), w = d.map((q, i) => v.eye[i] + q * k);
    const now = performance.now(), dt = Math.max(8, now - held.t) / 1000, wv = stir?.w ? w.map((q, i) => (q - stir.w[i]) / dt) : [0, 0, 0], g = Math.hypot(...wv), lim = Math.min(1, 3 / (g + 1e-6));
    stir = { w, p: toGlass(P.m, w.map((q, i) => q - P.pos[i])), v: toGlass(P.m, wv.map(q => q * lim)), at: now }; held.t = now;
  }
  held.x = e.clientX; held.y = e.clientY;
};
canvas.onpointerup = canvas.onpointercancel = e => {
  if (held && held.on !== "space") {                       // a click pours towards the side that was clicked
    if (e.type === "pointerup" && held.far < 6 && performance.now() - held.at < 600) { const v = view(), P = pose(v), r = canvas.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width * 2 - 1) * v.asp[0], c = dot(P.pos.map((q, i) => q - v.eye[i]), v.ex) / dot(P.pos.map((q, i) => q - v.eye[i]), v.ez); pour = { t: 0, dir: px < c - 0.001 ? -1 : 1 }; }
    else tilt.tx = tilt.tz = 0;
  }
  held = null; stir = null;
};
canvas.addEventListener("wheel", e => { if (!e.ctrlKey && self !== top) return; e.preventDefault(); cam.dist = Math.max(2, Math.min(7, cam.dist * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
canvas.tabIndex = 0; canvas.onkeydown = e => { const k = { ArrowLeft: [0, -0.5], ArrowRight: [0, 0.5], ArrowUp: [-0.4, 0], ArrowDown: [0.4, 0] }[e.key]; if (k) { e.preventDefault(); touched = true; [tilt.tx, tilt.tz] = k; } }; canvas.onkeyup = () => { tilt.tx = tilt.tz = 0; };

function advance(dt) {
  time += dt;
  // before anyone touches it, the glass sways by itself
  if (!touched && !calm && !pour) { tilt.tz = 0.34 * Math.sin(time * 1.55) * Math.min(1, time / 2); tilt.tx = 0.12 * Math.sin(time * 1.1); }
  for (const a of ["x", "z"]) { const v = "v" + a, k = held ? 90 : pour || Math.abs(tilt[a]) > 0.5 ? 16 : 38; tilt[v] += ((tilt["t" + a] - tilt[a]) * k - tilt[v] * (held ? 17 : k < 20 ? 7.4 : 8.5)) * dt; tilt[a] += tilt[v] * dt; }
  if (pour) { pour.t += dt; tilt.tz = pour.dir * (pour.t < 2.6 ? 1.38 : 0); tilt.tx = 0; if (pour.t > 3.2) pour = null; }
  const old = shiftV[0]; let to = 0; if (shakeT < 1.5) { shakeT += dt; to = 0.17 * Math.sin(shakeT * 13) * Math.min(1, (1.5 - shakeT) * 1.6); }
  shiftV[0] += ((to - shift[0]) * 260 - shiftV[0] * 24) * dt; shift[0] += shiftV[0] * dt; return (shiftV[0] - old) / dt;
}
function simulate(dt, n) {
  if (!info || busy) return; const v = view(); let acc = 0; for (let i = 0; i < n; i++) acc += advance(dt) / n;
  const P = pose(v), a = Math.max(-26, Math.min(26, acc)); busy = true; if (stir && performance.now() - stir.at > 90) stir.v = [0, 0, 0];
  worker.postMessage({ n, dt, g: toGlass(P.m, [0, -1, 0]), acc: toGlass(P.m, [-a * v.ex[0], 0, -a * v.ex[2]]), stir: stir && { p: stir.p, v: stir.v }, m: P.m, pos: P.pos, opt: { visc: state.visc, gravity: state.gravity, flame: state.flame, smoke: state.smoke }, back, id: build }, back ? back.map(b => b.buffer) : []); back = null;
}
function render() {
  if (!info) return; const v = view(), P = pose(v), { p, u } = pMain, c = COLORS[state.color].c, i = info;
  gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tLiq); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, tGas); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, tOut); gl.uniform1i(u.liq, 0); gl.uniform1i(u.gas, 1); gl.uniform1i(u.spl, 2); gl.uniform1f(u.spill, spill); gl.uniform3f(u.dimS, info.bx * info.hb, info.by * info.hb, info.bz * info.hb);
  for (const k of ["eye", "ex", "ey", "ez"]) gl.uniform3fv(u[k], v[k]);
  gl.uniform3fv(u.pos, P.pos); gl.uniformMatrix3fv(u.rot, false, P.m); gl.uniform2fv(u.asp, v.asp);
  gl.uniform3f(u.dimG, i.nx * i.h, i.ny * i.h, i.nz * i.h); gl.uniform3f(u.dimL, i.fx * i.h / 2, i.fy * i.h / 2, i.fz * i.h / 2); gl.uniform3f(u.org, i.cx, i.y0, i.cz);
  c.forEach((x, k) => gl.uniform3fv(u["c" + k], x));
  const flick = 1 + 0.07 * Math.sin(time * 11) + 0.05 * Math.sin(time * 17.3 + 1);
  for (const [k, x] of [["R", i.R], ["H", i.H], ["time", time], ["glow", Math.min(1.1, glow * 1.1 + state.flame * 0.16) * flick], ["hf", i.h / 2], ["flame", state.flame], ["floorY", 0], ["seed", (time * 60 | 0) % 61]]) if (u[k]) gl.uniform1f(u[k], x);
  const pass = (t, f) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : W, t ? t.h : Hh); f?.(); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const [a, b1, b2, d1, d2] = targets; pass(a);
  gl.useProgram(pBlur.p); gl.uniform1i(pBlur.u.a, 0); gl.activeTexture(gl.TEXTURE0);
  const blur = (s, t, x, y) => pass(t, () => { gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform2f(pBlur.u.d, x / t.w, y / t.h); });
  blur(a, b1, 1, 0); blur(b1, b2, 0, 1); blur(b2, b1, 1.6, 0); blur(b1, b2, 0, 1.6); blur(b2, d1, 1, 0); blur(d1, d2, 0, 1); blur(d2, d1, 1.8, 0); blur(d1, d2, 0, 1.8);
  gl.useProgram(pFin.p); [a, b2, d2].forEach((t, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t.t); gl.uniform1i(pFin.u["abc"[k]], k); }); gl.uniform1f(pFin.u.t, time % 7); pass(null); gl.activeTexture(gl.TEXTURE0);
}
let last = 0, slow = 0, owed = 0, run = true;
function tick(now) {
  if (!run) return; requestAnimationFrame(tick); const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  owed = Math.min(0.034, owed + dt); if (!busy && owed > 0.012) { const n = owed > 0.026 ? 2 : 1; simulate(Math.min(0.0168, owed / n), n); owed = 0; }
  render();
  slow += ((dt > 0.03 ? 1 : 0) - slow) * 0.03; if (slow > 0.7 && quality > 0.4 && count > 60) { quality *= 0.8; slow = 0; resize(); }   // slower graphics: softer picture
}

// ---- controls ----
const fill = e => e.style.setProperty("--p", (e.value - e.min) / (e.max - e.min) * 100 + "%");
$("rows").innerHTML = SLIDERS.map(s => `<div class="row"${s.x ? " data-x" : ""}><label for="${s.id}">${s.name}<output id="${s.id}-o"></output></label><input type="range" id="${s.id}" min="${s.min}" max="${s.max}" step="${s.step}"><div class="ends"><span>${s.lo}</span><span>${s.hi}</span></div></div>`).join("");
$("presets").innerHTML = PRESETS.map((p, i) => `<button data-i="${i}">${p.name}</button>`).join("");
$("colors").innerHTML = COLORS.map((c, i) => `<button data-i="${i}" aria-label="${c.name}" title="${c.name}" style="background:${c.dot}"></button>`).join("");
const keys = SLIDERS.map(s => s.id);
function sync() {
  for (const s of SLIDERS) { const e = $(s.id); e.value = state[s.id]; fill(e); $(s.id + "-o").textContent = Math.round((state[s.id] - s.min) / (s.max - s.min) * 100); }
  [...$("presets").children].forEach((b, i) => b.setAttribute("aria-pressed", keys.every(k => PRESETS[i][k] === state[k])));
  [...$("colors").children].forEach((b, i) => b.setAttribute("aria-pressed", i === state.color));
}
let wait;
for (const s of SLIDERS) $(s.id).oninput = e => { state[s.id] = +e.target.value; sync(); if (s.id === "fill" || s.id === "ratio") { clearTimeout(wait); wait = setTimeout(rebuild, 180); } };
$("presets").onclick = e => { const b = e.target.closest("button"); if (!b) return; const p = PRESETS[b.dataset.i], re = p.fill !== state.fill || p.ratio !== state.ratio; for (const k of keys) state[k] = p[k]; sync(); if (re) rebuild(); if (p.gravity === 0) shakeT = 0; };
$("colors").onclick = e => { const b = e.target.closest("button"); if (b) { state.color = +b.dataset.i; sync(); } };
$("shake").onclick = () => { touched = true; shakeT = 0; };
$("fresh").onclick = () => { for (const k of keys) state[k] = PRESETS[0][k]; state.color = 0; cam.yaw = 0.5; cam.pitch = 0.2; cam.dist = 3.6; sync(); rebuild(); };

// #fps in the address shows how fast it runs
if (location.hash === "#fps") { let n = 0, c = 0, t0 = performance.now(); (function f() { requestAnimationFrame(f); n++; const t = performance.now(); if (t - t0 > 1000) { $("hint").textContent = `${Math.round(n * 1000 / (t - t0))} fps · 계산 ${Math.round((count - c) * 1000 / (t - t0))}/s · ${cost.toFixed(1)} ms · ${targets[0].w}×${targets[0].h} · ${cell}`; n = 0; c = count; t0 = t; } })(); }
const watch = new ResizeObserver(resize); watch.observe($("stage")); resize();
const start = d => { if (d && d.fill) Object.assign(state, d); sync(); rebuild(); requestAnimationFrame(tick); };
window.claude?.hot?.snapshot?.(() => ({ ...state }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
window.viewer = { state, tilt, cam, get info() { return info; }, get busy() { return busy; }, get count() { return count; }, get cost() { return cost; }, get amount() { return amount; }, get spill() { return spill; }, under, pour(d) { pour = { t: 0, dir: d }; }, stop() { run = false; }, simulate, render, sync, rebuild, set touched(v) { touched = v; }, set size(q) { quality = q; resize(); }, shake() { shakeT = 0; } };
}
