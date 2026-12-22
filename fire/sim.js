// Fire that moves like a liquid.
// 1. A liquid is computed with particles and a grid (FLIP) inside a round glass.
// 2. Every particle carries heat. Heat rises at the surface and fades below it,
//    so shaking folds glowing fire down into the cooler blue liquid.
// 3. Flames and smoke rise from the surface through the same grid.
// Everything is computed in the frame of the glass: tilting the glass turns gravity.

class FireSim {
  constructor(o) { this.opt = { visc: 0, gravity: 1, flame: 1, smoke: 0.5, ...o }; this.build(o); }

  build({ fill, ratio, h }) {
    const VOL = 0.86;                                  // the glass always holds the same volume
    const R = this.R = Math.cbrt(VOL / (2 * Math.PI * ratio)), H = this.H = 2 * R * ratio;
    const m = 0.16, head = 0.85;                       // room for flames beside and above the glass
    const nx = this.nx = Math.ceil((2 * R + 2 * m) / h), ny = this.ny = Math.ceil((H + head) / h) + 2, nz = this.nz = nx;
    this.h = h; this.y0 = 2 * h; this.cx = nx * h / 2; this.cz = nz * h / 2;
    const n = this.n = nx * ny * nz;
    this.v = [0, 1, 2].map(() => new Float32Array(n)); this.pv = [0, 1, 2].map(() => new Float32Array(n)); this.w = [0, 1, 2].map(() => new Float32Array(n));
    this.s = new Uint8Array(n); this.type = new Uint8Array(n); this.rho = new Float32Array(n);
    this.T = new Float32Array(n); this.S = new Float32Array(n); this.T2 = new Float32Array(n); this.S2 = new Float32Array(n);
    this.cells = new Int32Array(n);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (i + 0.5) * h - this.cx, z = (k + 0.5) * h - this.cz, y = (j + 0.5) * h - this.y0;
      const edge = i < 1 || k < 1 || i > nx - 2 || k > nz - 2 || j > ny - 2;
      this.s[(k * ny + j) * nx + i] = y > -0.2 * h && !edge && (y > H || Math.hypot(x, z) < R + 0.35 * h) ? 1 : 0;   // the top is open
    }
    // particles
    let q = 12345; const rnd = this.rnd = () => { q = (q + 0x6d2b79f5) | 0; let t = Math.imul(q ^ (q >>> 15), 1 | q); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const d = h * 0.55, P = [], top = H * fill;
    for (let y = d / 2; y < top; y += d) for (let x = -R; x < R; x += d) for (let z = -R; z < R; z += d)
      if (Math.hypot(x, z) < R - d * 0.4) P.push(x + this.cx + (rnd() - 0.5) * d * 0.5, y + this.y0 + (rnd() - 0.5) * d * 0.4, z + this.cz + (rnd() - 0.5) * d * 0.5);
    this.x = new Float32Array(P); this.np = this.target = P.length / 3; this.u = new Float32Array(P.length); this.t = new Float32Array(this.np).fill(0.1);
    // fire outside the glass: spilled, or on its way in from above. World frame, own coarse grid.
    this.cap = this.target * 2; this.fxyz = new Float32Array(this.cap * 3); this.fv = new Float32Array(this.cap * 3); this.life = new Float32Array(this.cap); this.kind = new Uint8Array(this.cap); this.nf = 0; this.coming = 0;
    const hb = this.hb = h > 0.05 ? 0.066 : 0.05; this.bx = this.bz = Math.round(3.4 / hb); this.by = Math.round(2.3 / hb);
    this.BD = new Float32Array(this.bx * this.by * this.bz); this.BF = new Float32Array(this.BD.length); this.col = new Float32Array(this.bx * this.bz); this.hot = 0; this.quiet = 9; this.filling = false; this.carry = 0;
    this.ppc = (h / d) ** 3; this.rest = 0;
    // fine grid that is drawn: twice the detail, only as tall as the glass
    this.fx = nx * 2; this.fy = Math.ceil((this.y0 + H + 0.3) / h) * 2; this.fz = nz * 2;
    const fn = this.fx * this.fy * this.fz; this.D = new Float32Array(fn); this.DT = new Float32Array(fn); this.wall = new Float32Array(fn);
    // how much of the splat around each fine cell lies inside the glass, so liquid reaches the wall
    const f = h / 2, inside = new Uint8Array(fn);
    const each = cb => { let c = 0; for (let k = 0; k < this.fz; k++) for (let j = 0; j < this.fy; j++) for (let i = 0; i < this.fx; i++, c++) cb(c, i, j, k); };
    each((c, i, j, k) => { inside[c] = (Math.hypot((i + 0.5) * f - this.cx, (k + 0.5) * f - this.cz) < R || (j + 0.5) * f > this.y0 + H) && (j + 0.5) * f > this.y0 ? 1 : 0; });
    const X = this.fx, XY = this.fx * this.fy, tw = [0.25, 0.5, 0.25];
    each((c, i, j, k) => {
      let a = 0; for (let dz = -1; dz < 2; dz++) for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const I = i + dx, J = j + dy, K = k + dz; if (I < 0 || J < 0 || K < 0 || I >= X || J >= this.fy || K >= this.fz) continue;
        a += inside[c + dx + dy * X + dz * XY] * tw[dx + 1] * tw[dy + 1] * tw[dz + 1];
      }
      this.wall[c] = 1 / Math.max(0.3, a);
    });
    // swirling air, repeated every 24 cells
    const N = 24, A = this.air = new Float32Array(N * N * N * 3), w = [];
    for (let a = 0; a < 14; a++) { const v = [0, 1, 2].map(() => Math.round((rnd() - 0.5) * 7)); const g = [0, 1, 2].map(() => rnd() - 0.5); w.push([v, [v[1] * g[2] - v[2] * g[1], v[2] * g[0] - v[0] * g[2], v[0] * g[1] - v[1] * g[0]], rnd() * 6.28, 1 / (0.6 + Math.hypot(...v))]); }
    for (let k = 0, c = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, c += 3) for (const [v, d3, p, am] of w) { const s = Math.sin((v[0] * i + v[1] * j + v[2] * k) * 6.2832 / N + p) * am; A[c] += d3[0] * s; A[c + 1] += d3[1] * s; A[c + 2] += d3[2] * s; }
    this.time = 0; this.glow = 0;
  }

  // g = gravity direction in the glass (length 1), acc = push from moving the glass, stir = {p,v} or null
  step(dt, g, acc, stir, M, pos) {
    this.outside(dt, g, M, pos);
    let np = this.np; const { nx, ny, nz, h, x, u, s, type, v, pv, w, R, H, y0, cx, cz } = this, nxy = nx * ny, o = this.opt;
    this.time += dt;
    const G = 7.5 * o.gravity, ax = (g[0] * G + acc[0]) * dt, ay = (g[1] * G + acc[1]) * dt, az = (g[2] * G + acc[2]) * dt;
    const vmax = 0.9 * h / dt, pr = h * 0.2, Rm = R - pr;
    // without gravity the liquid gathers into a floating ball
    const pull = Math.max(0, 1 - o.gravity / 0.2) * dt, my = H * 0.52, calm = 1 - 0.9 * pull;
    // move particles, keep them inside the glass
    for (let p = 0; p < np; p++) {
      const a = p * 3; let vx = u[a] + ax, vy = u[a + 1] + ay, vz = u[a + 2] + az;
      if (pull > 0) { const e = x[a] - cx, f = x[a + 1] - y0 - my, d = x[a + 2] - cz; vx = (vx - e * 9 * pull) * calm; vy = (vy - f * 9 * pull) * calm; vz = (vz - d * 9 * pull) * calm; }
      if (stir) {
        const dx = x[a] - stir.p[0] - cx, dy = x[a + 1] - stir.p[1] - y0, dz = x[a + 2] - stir.p[2] - cz, q = Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.03) * 0.5;
        vx += (stir.v[0] - vx) * q; vy += (stir.v[1] - vy) * q; vz += (stir.v[2] - vz) * q;
      }
      const sp = Math.sqrt(vx * vx + vy * vy + vz * vz); if (sp > vmax) { const c = vmax / sp; vx *= c; vy *= c; vz *= c; }
      let X = x[a] + vx * dt - cx, Y = x[a + 1] + vy * dt - y0, Z = x[a + 2] + vz * dt - cz;
      const r = Math.sqrt(X * X + Z * Z);
      if (Y >= H && (r > R || Y > H + 0.55)) {                         // over the rim: leaves the glass
        this.leave(X, Y, Z, vx, vy, vz, M, pos, this.t[p]); np--; const b = np * 3;
        for (let i = 0; i < 3; i++) { x[a + i] = x[b + i]; u[a + i] = u[b + i]; } this.t[p] = this.t[np]; p--; continue;
      }
      if (r > Rm && Y < H) { const nX = X / r, nZ = Z / r, vn = vx * nX + vz * nZ; X = nX * Rm; Z = nZ * Rm; if (vn > 0) { vx -= vn * nX; vz -= vn * nZ; } }
      if (Y < pr) { Y = pr; if (vy < 0) vy = 0; }
      x[a] = X + cx; x[a + 1] = Y + y0; x[a + 2] = Z + cz; u[a] = vx; u[a + 1] = vy; u[a + 2] = vz;
    }
    this.np = np;
    // particles -> grid
    const ih = 1 / h, AIR = 0, LIQ = 1, SOL = 2;
    for (let c = 0; c < this.n; c++) type[c] = s[c] ? AIR : SOL;
    this.rho.fill(0);
    for (let p = 0; p < np; p++) { const a = p * 3, c = ((x[a + 2] * ih | 0) * ny + (x[a + 1] * ih | 0)) * nx + (x[a] * ih | 0); if (type[c] === AIR) type[c] = LIQ; }
    const off = [[0, .5, .5], [.5, 0, .5], [.5, .5, 0], [.5, .5, .5]];
    for (let q = 0; q < 4; q++) {
      const V = q < 3 ? v[q] : this.rho, W = q < 3 ? w[q] : null, [ox, oy, oz] = off[q]; V.fill(0); W?.fill(0);
      for (let p = 0; p < np; p++) {
        const a = p * 3, X = x[a] * ih - ox, Y = x[a + 1] * ih - oy, Z = x[a + 2] * ih - oz, i = X | 0, j = Y | 0, k = Z | 0, tx = X - i, ty = Y - j, tz = Z - k, sx = 1 - tx, sy = 1 - ty, sz = 1 - tz, c = (k * ny + j) * nx + i;
        const a0 = sx * sy * sz, a1 = tx * sy * sz, a2 = sx * ty * sz, a3 = tx * ty * sz, a4 = sx * sy * tz, a5 = tx * sy * tz, a6 = sx * ty * tz, a7 = tx * ty * tz, m = q < 3 ? u[a + q] : 1;
        V[c] += a0 * m; V[c + 1] += a1 * m; V[c + nx] += a2 * m; V[c + nx + 1] += a3 * m; V[c + nxy] += a4 * m; V[c + nxy + 1] += a5 * m; V[c + nxy + nx] += a6 * m; V[c + nxy + nx + 1] += a7 * m;
        if (W) { W[c] += a0; W[c + 1] += a1; W[c + nx] += a2; W[c + nx + 1] += a3; W[c + nxy] += a4; W[c + nxy + 1] += a5; W[c + nxy + nx] += a6; W[c + nxy + nx + 1] += a7; }
      }
      if (W) for (let c = 0; c < this.n; c++) if (W[c] > 0) V[c] /= W[c];
    }
    // small gaps between particles are not air
    for (let c = nxy; c < this.n - nxy; c++) if (type[c] === AIR && this.rho[c] > 0) {
      const f = d => (type[c + d] === LIQ ? 1 : type[c + d] === SOL ? 0.99 : 0), m = f(1) + f(-1) + f(nx) + f(-nx) + f(nxy) + f(-nxy);
      if (m > 4.9 || (m > 3.9 && this.rho[c] > 0.35 * this.rest)) type[c] = 3;
    }
    for (let c = 0; c < this.n; c++) if (type[c] === 3) type[c] = LIQ;
    // list of liquid cells; still walls
    const L = this.cells, st = [1, nx, nxy]; let nl = 0;
    for (let c = nxy; c < this.n - nxy; c++) {
      if (type[c] === LIQ) L[nl++] = c;
      for (let q = 0; q < 3; q++) if (type[c] === SOL || type[c - st[q]] === SOL) v[q][c] = 0;
    }
    if (!this.rest) { let a = 0; for (let l = 0; l < nl; l++) a += this.rho[L[l]]; this.rest = a / nl; }
    for (let q = 0; q < 3; q++) pv[q].set(v[q]);
    // thickness: neighbouring speeds even out, and the liquid sticks to the glass
    if (o.visc > 0.01) {
      const al = 9 * o.visc * o.visc, dn = 1 / (1 + 6 * al);
      for (let q = 0; q < 3; q++) {
        const V = v[q], B = pv[q], W = w[q];
        for (let it = 0; it < 7; it++) for (let l = 0; l < nl; l++) for (let e = 0; e < 2; e++) {
          const c = L[l] + (e ? st[q] : 0); if (type[c] === SOL || type[c - st[q]] === SOL) continue;
          const me = V[c]; let sum = 0; for (const d of st) { sum += W[c + d] > 0 || type[c + d] === SOL ? V[c + d] : me; sum += W[c - d] > 0 || type[c - d] === SOL ? V[c - d] : me; }
          V[c] = (B[c] + al * sum) * dn;
        }
      }
    }
    // the liquid cannot be squeezed
    const [U, Vv, Ww] = v;
    for (let it = 0; it < 32; it++) for (let l = 0; l < nl; l++) {
      const c = L[l], s0 = s[c - 1], s1 = s[c + 1], s2 = s[c - nx], s3 = s[c + nx], s4 = s[c - nxy], s5 = s[c + nxy], S = s0 + s1 + s2 + s3 + s4 + s5; if (!S) continue;
      let dv = U[c + 1] - U[c] + Vv[c + nx] - Vv[c] + Ww[c + nxy] - Ww[c];
      const comp = this.rho[c] / this.rest - 1; if (comp > 0) dv -= comp * 0.3 * h / dt;
      else if (comp < -0.12 && type[c - 1] === LIQ && type[c + 1] === LIQ && type[c - nx] === LIQ && type[c + nx] === LIQ && type[c - nxy] === LIQ && type[c + nxy] === LIQ) dv -= (comp + 0.12) * 0.12 * h / dt;   // close gaps
      const p = -dv / S * 1.85; U[c] -= s0 * p; U[c + 1] += s1 * p; Vv[c] -= s2 * p; Vv[c + nx] += s3 * p; Ww[c] -= s4 * p; Ww[c + nxy] += s5 * p;
    }
    // grid -> particles
    const flip = 0.96 * (1 - Math.min(1, o.visc * 1.6));
    for (let q = 0; q < 3; q++) {
      const V = v[q], B = pv[q], W = w[q], [ox, oy, oz] = off[q];
      for (let p = 0; p < np; p++) {
        const a = p * 3, X = x[a] * ih - ox, Y = x[a + 1] * ih - oy, Z = x[a + 2] * ih - oz, i = X | 0, j = Y | 0, k = Z | 0, tx = X - i, ty = Y - j, tz = Z - k, sx = 1 - tx, sy = 1 - ty, sz = 1 - tz, c = (k * ny + j) * nx + i;
        let m = 0, pic = 0, dl = 0;
        const add = (e, g) => { if (W[e] > 0) { m += g; pic += g * V[e]; dl += g * (V[e] - B[e]); } };
        add(c, sx * sy * sz); add(c + 1, tx * sy * sz); add(c + nx, sx * ty * sz); add(c + nx + 1, tx * ty * sz); add(c + nxy, sx * sy * tz); add(c + nxy + 1, tx * sy * tz); add(c + nxy + nx, sx * ty * tz); add(c + nxy + nx + 1, tx * ty * tz);
        if (m > 0) u[a + q] = (1 - flip) * pic / m + flip * (u[a + q] + dl / m);
      }
    }
    this.burn(dt, g);
  }

  leave(X, Y, Z, vx, vy, vz, M, pos) {
    this.quiet = 0; if (this.nf >= this.cap) return; const n = this.nf++, a = n * 3;
    for (let i = 0; i < 3; i++) { this.fxyz[a + i] = pos[i] + M[i] * X + M[3 + i] * Y + M[6 + i] * Z; this.fv[a + i] = M[i] * vx + M[3 + i] * vy + M[6 + i] * vz; }
    this.life[n] = 1; this.kind[n] = 0;
  }

  outside(dt, g, M, pos) {
    const { fxyz: q, fv: v, life, kind, col, bx, by, bz, hb, H, R, h, rnd } = this, ox = bx * hb / 2, oz = bz * hb / 2, G = 7.5 * Math.max(0.25, this.opt.gravity) * dt;
    // refill: once the spill is over and the glass stands again, fire pours in from above
    this.quiet += dt; const upright = -g[1] > 0.95, miss = this.target - this.np - this.coming;
    if (miss > this.target * 0.02 && this.quiet > 0.9) this.filling = true; if (miss <= 0) this.filling = false;
    if (this.filling && upright) {
      this.carry += this.target / 1.9 * dt;
      while (this.carry > 1 && this.nf < this.cap && this.np + this.coming < this.target) {
        this.carry--; const n = this.nf++, a = n * 3, r = 0.13 * Math.sqrt(rnd()), w = rnd() * 6.2832, c = pos[0] + M[3] * H, d = pos[2] + M[5] * H;
        q[a] = c + r * Math.cos(w); q[a + 1] = by * hb - 0.12 - rnd() * 2.2 * dt; q[a + 2] = d + r * Math.sin(w); v[a] = (rnd() - 0.5) * 0.1; v[a + 1] = -2; v[a + 2] = (rnd() - 0.5) * 0.1; life[n] = 1; kind[n] = 1; this.coming++;
      }
    }
    if (!this.nf) return;
    col.fill(0); const ih = 1 / hb;
    for (let p = 0; p < this.nf; p++) { const a = p * 3; if (q[a + 1] < 0.16) col[(((q[a + 2] + oz) * ih) | 0) * bx + (((q[a] + ox) * ih) | 0)] += life[p]; }
    const push = 1.5 / (this.ppc * (hb / h) ** 3) * dt / hb * 0.5, drag = Math.exp(-dt * (2.6 + 9 * this.opt.visc)), Rm = R - h * 0.2;
    for (let p = 0; p < this.nf; p++) {
      const a = p * 3; let dead = false; v[a + 1] -= G;
      for (let i = 0; i < 3; i++) q[a + i] += v[a + i] * dt;
      if (kind[p] === 1) {                                            // back into the glass
        const dx = q[a] - pos[0], dy = q[a + 1] - pos[1], dz = q[a + 2] - pos[2], X = M[0] * dx + M[1] * dy + M[2] * dz, Y = M[3] * dx + M[4] * dy + M[5] * dz, Z = M[6] * dx + M[7] * dy + M[8] * dz;
        if (Y < H + 0.1 && Y > 0 && Math.hypot(X, Z) < Rm) {
          const n = this.np++, b = n * 3; this.x[b] = X + this.cx; this.x[b + 1] = Y + this.y0; this.x[b + 2] = Z + this.cz;
          for (let i = 0; i < 3; i++) this.u[b + i] = (M[i * 3] * v[a] + M[i * 3 + 1] * v[a + 1] + M[i * 3 + 2] * v[a + 2]) * 0.6; this.t[n] = 0.7; dead = true; this.coming--;
        }
      }
      if (!dead && q[a + 1] < 0.015) {                                 // on the table: spread, burn, go out
        if (kind[p] === 1) { kind[p] = 0; this.coming--; }
        q[a + 1] = 0.015; if (v[a + 1] < 0) v[a + 1] = -v[a + 1] * 0.12;
        const c = (((q[a + 2] + oz) * ih) | 0) * bx + (((q[a] + ox) * ih) | 0);
        v[a] = (v[a] - ((col[c + 1] || 0) - (col[c - 1] || 0)) * push) * drag; v[a + 2] = (v[a + 2] - ((col[c + bx] || 0) - (col[c - bx] || 0)) * push) * drag;
        life[p] -= dt * (0.3 + 0.25 * ((p * 7919 % 97) / 97));
      }
      if (!dead && (life[p] <= 0 || Math.abs(q[a]) > ox - 3 * hb || Math.abs(q[a + 2]) > oz - 3 * hb || q[a + 1] > (by - 2) * hb)) { dead = true; if (kind[p] === 1) this.coming--; }
      if (dead) { const n = --this.nf, b = n * 3; for (let i = 0; i < 3; i++) { q[a + i] = q[b + i]; v[a + i] = v[b + i]; } life[p] = life[n]; kind[p] = kind[n]; p--; }
    }
  }

  // amount + flame of the fire outside the glass
  drawOutside(out, dt) {
    const { BD: D, BF: F, fxyz: q, life, bx, by, bz, hb, nf } = this, ih = 1 / hb, ox = bx * hb / 2, oz = bz * hb / 2, XY = bx * by, o = this.opt; D.fill(0);
    const s = Math.min(0.9, (0.9 + 0.6 * o.flame) * dt * ih), cool = dt * 1.5 / (0.4 + 0.62 * o.flame);
    for (let k = 0; k < bz; k++) for (let j = by - 1; j > 0; j--) { const r = (k * by + j) * bx; for (let i = r; i < r + bx; i++) { const f = F[i] + (F[i - bx] - F[i]) * s; F[i] = f > 0.01 ? Math.max(0, f - cool * (0.3 + f)) : 0; } }
    for (let p = 0; p < nf; p++) {
      const a = p * 3, X = (q[a] + ox) * ih - 0.5, Y = q[a + 1] * ih + 0.5, Z = (q[a + 2] + oz) * ih - 0.5, i = X | 0, j = Y | 0, k = Z | 0, w = Math.min(1, life[p] * 2.5), tx = X - i, ty = Y - j, tz = Z - k; if (j >= by - 1 || i < 0 || k < 0) continue;
      const c = (k * by + j) * bx + i;
      for (let e = 0; e < 8; e++) { const g = (e & 1 ? tx : 1 - tx) * (e & 2 ? ty : 1 - ty) * (e & 4 ? tz : 1 - tz) * w; D[c + (e & 1) + (e & 2 ? bx : 0) + (e & 4 ? XY : 0)] += g; }
    }
    const sc = 1 / (this.ppc * (hb / this.h) ** 3), src = 1.1 * (1 - Math.exp(-o.flame * 0.85)); let hot = 0;
    for (let c = 0, e = 0; c < D.length; c++, e += 2) { const d = D[c] * sc; if (d > 0.08) F[c] = Math.max(F[c], src * Math.min(1, d * 2)); if (F[c] > hot) hot = F[c]; out[e] = Math.min(255, d * 220); out[e + 1] = Math.min(255, F[c] * 150); }
    this.hot = hot; return nf > 0 || hot > 0.02;
  }

  burn(dt, g) {
    const { nx, ny, nz, h, x, u, np, type, T, S, T2, S2, s, air: wind } = this, nxy = nx * ny, ih = 1 / h, o = this.opt, N = 24;
    // heat carried by the liquid
    let glow = 0;
    for (let p = 0; p < np; p++) {
      const a = p * 3, c = ((x[a + 2] * ih | 0) * ny + (x[a + 1] * ih | 0)) * nx + (x[a] * ih | 0);
      const air = d => type[c + d] === 0 && this.rho[c + d] < 0.4 * this.rest, open = air(1) || air(-1) || air(nx) || air(-nx) || air(nxy) || air(-nxy);
      const sp = Math.sqrt(u[a] ** 2 + u[a + 1] ** 2 + u[a + 2] ** 2), goal = open ? Math.min(1, (0.5 + 0.35 * o.flame + sp * 0.25)) * Math.min(1, o.flame * 2.5) : 0;
      this.t[p] += (goal - this.t[p]) * (1 - Math.exp(-dt * (open ? 7 : 0.95)));
      glow += this.t[p];
    }
    this.glow = np ? glow / np * Math.min(1, np / this.target * 2) : 0;
    // flames and smoke drift up (against gravity), swirl, cool down
    const upx = -g[0], upy = -g[1], upz = -g[2], rise = 0.85 + 0.6 * o.flame, sh = this.time * 9, cool = 1.6 / (0.4 + 0.62 * o.flame);
    const top = this.y0 + this.H, tb = dt * ih;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = (k * ny + j) * nx + i; T2[c] = S2[c] = 0;
      if (type[c] === 1 || (!s[c] && (j + 0.5) * h < top)) continue;
      const y = (((j * 1.3 - sh) % N) + N) % N | 0, n = (((k * 1.3 | 0) % N * N + y) * N + (i * 1.3 | 0) % N) * 3;
      const X = Math.min(nx - 1.01, Math.max(0, i - (upx * rise + wind[n] * 0.42) * tb)), Y = Math.min(ny - 1.01, Math.max(0, j - (upy * rise + wind[n + 1] * 0.3) * tb)), Z = Math.min(nz - 1.01, Math.max(0, k - (upz * rise + wind[n + 2] * 0.42) * tb));
      const I = X | 0, J = Y | 0, K = Z | 0, tx = X - I, ty = Y - J, tz = Z - K, e = (K * ny + J) * nx + I;
      const f = A => { const p = A[e] + (A[e + 1] - A[e]) * tx, q = A[e + nx] + (A[e + nx + 1] - A[e + nx]) * tx, r = A[e + nxy] + (A[e + nxy + 1] - A[e + nxy]) * tx, t = A[e + nxy + nx] + (A[e + nxy + nx + 1] - A[e + nxy + nx]) * tx, l = p + (q - p) * ty; return l + (r + (t - r) * ty - l) * tz; };
      let t = f(T), m = f(S) * (1 - dt * 0.55);
      if (t > 0.04 && t < 0.5) m += dt * o.smoke * 1.5;
      T2[c] = Math.max(0, t - dt * cool * (0.35 + t)); S2[c] = Math.min(1, m);
    }
    // liquid surface feeds the flames; faster liquid burns higher
    const [U, V, W] = this.v;
    for (let l = nxy; l < this.n - nxy; l++) {
      if (type[l] !== 1) continue;
      const sp = Math.min(2.5, Math.hypot(U[l], V[l], W[l])), src = 1.15 * (1 - Math.exp(-o.flame * (0.62 + 0.5 * sp) * 1.05));
      T2[l] = src; S2[l] = 0;
      for (const d of [1, -1, nx, -nx, nxy, -nxy]) if (type[l + d] === 0) T2[l + d] = Math.max(T2[l + d], src * 0.92);
    }
    this.T = T2; this.T2 = T; this.S = S2; this.S2 = S;
  }

  // liquid: amount + heat, gas: flame + smoke, one byte each
  draw(liq, gas) {
    const { D, DT, x, np, t, fx, fy, wall } = this, i2 = 2 / this.h, XY = fx * fy; D.fill(0); DT.fill(0);
    const wx = [0, 0, 0], wy = [0, 0, 0], wz = [0, 0, 0], q = (w, f) => { w[0] = 0.5 * (0.5 - f) * (0.5 - f) * 1; w[1] = 0.75 - f * f; w[2] = 0.5 * (0.5 + f) * (0.5 + f); };
    for (let p = 0; p < np; p++) {
      const a = p * 3, X = x[a] * i2, Y = x[a + 1] * i2, Z = x[a + 2] * i2, i = X | 0, j = Y | 0, k = Z | 0; q(wx, X - i - 0.5); q(wy, Y - j - 0.5); q(wz, Z - k - 0.5);
      const c = (k * fy + j) * fx + i;
      for (let dz = 0; dz < 3; dz++) for (let dy = 0; dy < 3; dy++) { const w = wz[dz] * wy[dy], e = c + (dy - 1) * fx + (dz - 1) * XY - 1; for (let dx = 0; dx < 3; dx++) { const m = w * wx[dx]; D[e + dx] += m; DT[e + dx] += m * t[p]; } }
    }
    const sc = 8 / this.ppc * 190;
    for (let c = 0, e = 0; c < D.length; c++, e += 2) { const d = D[c]; liq[e] = Math.min(255, d * sc * wall[c]); liq[e + 1] = d > 1e-4 ? Math.min(255, DT[c] / d * 255) : 0; }
    for (let c = 0, e = 0; c < this.n; c++, e += 2) { gas[e] = Math.min(255, this.T[c] * 150); gas[e + 1] = Math.min(255, this.S[c] * 255); }
  }
}

if (typeof WorkerGlobalScope !== "undefined") {
  let sim, pool = [];
  onmessage = ({ data: m }) => {
    if (m.build) { sim = new FireSim(m.build); pool = []; const { nx, ny, nz, fx, fy, fz, R, H, y0, cx, cz, h, np, bx, by, bz, hb } = sim; postMessage({ info: { nx, ny, nz, fx, fy, fz, R, H, y0, cx, cz, h, np, bx, by, bz, hb } }); return; }
    if (!sim) return;
    if (m.back) pool.push(m.back);
    Object.assign(sim.opt, m.opt);
    const t0 = performance.now(); for (let i = 0; i < m.n; i++) sim.step(m.dt, m.g, m.acc, m.stir, m.m, m.pos);
    const [l, g, b] = pool.pop() || [new Uint8Array(sim.D.length * 2), new Uint8Array(sim.n * 2), new Uint8Array(sim.BD.length * 2)];
    sim.draw(l, g); const out = (sim.nf > 0 || sim.hot > 0.02) && sim.drawOutside(b, m.dt * m.n);
    postMessage({ l, g, b, out, glow: sim.glow, np: sim.np, nf: sim.nf, target: sim.target, ms: performance.now() - t0, id: m.id }, [l.buffer, g.buffer, b.buffer]);
  };
}
if (typeof module !== "undefined") module.exports = FireSim;
