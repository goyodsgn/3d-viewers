// Coral growth: a closed triangle mesh that keeps gaining points.
// Edges want a fixed length, points that are not neighbours push apart,
// so the extra surface has nowhere to go and folds.
// The same settings and seed always give the same coral.

function growCoral(opt, onFrame) {
  const { fold, branch, up, seed, target } = opt;
  const MAXV = target + 64, MAXT = MAXV * 2;
  const L = 0.1;                       // edge length the surface wants
  const R = L * fold, R2 = R * R;      // push-apart distance = thickness of folds
  const P = new Float64Array(MAXV * 3), F = new Float64Array(MAXV * 3), N = new Float64Array(MAXV * 3);
  const A = new Float64Array(MAXV * 3), val = new Int32Array(MAXV), occ = new Float64Array(MAXV);
  const org = new Int32Array(MAXT * 3), twin = new Int32Array(MAXT * 3);
  const vh = new Int32Array(MAXV);     // one half-edge leaving each point
  let nv = 0, nt = 0;

  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const nx = h => (h % 3 === 2 ? h - 2 : h + 1), pv = h => (h % 3 === 0 ? h + 2 : h - 1);
  const pair = (a, b) => { twin[a] = b; twin[b] = a; };

  // ---- starting ball ----
  (function ball() {
    const g = (1 + Math.sqrt(5)) / 2;
    let v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]];
    let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let k = 0; k < 2; k++) {
      const m = new Map(), out = [];
      const mid = (a, b) => { const key = a < b ? a * 1e5 + b : b * 1e5 + a; if (!m.has(key)) { m.set(key, v.length); v.push([0, 1, 2].map(i => (v[a][i] + v[b][i]) / 2)); } return m.get(key); };
      for (const [a, b, c] of f) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); out.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); }
      f = out;
      v = v.map(p => { const l = Math.hypot(...p); return p.map(q => q / l); });
    }
    const r = 0.27;
    v.forEach((p, i) => { const w = r * (1 + (rnd() - 0.5) * 0.12); P[i * 3] = p[0] * w; P[i * 3 + 1] = p[1] * w + r * 0.75; P[i * 3 + 2] = p[2] * w; });
    nv = v.length; nt = f.length;
    const e = new Map();
    f.forEach((t, i) => t.forEach((a, j) => {
      const h = i * 3 + j, b = t[(j + 1) % 3]; org[h] = a; vh[a] = h;
      const o = e.get(b * 1e5 + a); if (o !== undefined) pair(h, o); else e.set(a * 1e5 + b, h);
    }));
  })();

  // direction-dependent vigour, different for each seed
  const lobes = Array.from({ length: 7 }, () => { const y = rnd() * 1.1 - 0.1, a = rnd() * 6.2831853, q = Math.sqrt(Math.max(0, 1 - y * y)); return [q * Math.cos(a), y, q * Math.sin(a)]; });

  function split(h) {
    if (nv >= MAXV - 1) return;
    const t = twin[h], n = nx(h), tn = nx(t), tp = pv(t), a = org[h], b = org[n], c = org[pv(h)], d = org[tp];
    const m = nv++, g = nt++ * 3, k = nt++ * 3, on = twin[n], otp = twin[tp];
    for (let i = 0; i < 3; i++) P[m * 3 + i] = (P[a * 3 + i] + P[b * 3 + i]) / 2 + N[a * 3 + i] * L * 0.05 * (rnd() - 0.3);
    for (let i = 0; i < 3; i++) N[m * 3 + i] = N[a * 3 + i];
    occ[m] = (occ[a] + occ[b]) / 2;
    org[n] = m; org[t] = m;
    org[g] = m; org[g + 1] = b; org[g + 2] = c;
    org[k] = b; org[k + 1] = m; org[k + 2] = d;
    pair(g + 1, on); pair(n, g + 2); pair(k + 2, otp); pair(tp, k + 1); pair(g, k); pair(h, t);
    vh[m] = n; vh[b] = g + 1; vh[a] = h; vh[c] = g + 2; vh[d] = k + 2;
  }
  const d2 = (a, b) => { const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2]; return x * x + y * y + z * z; };
  function flip(h) {
    const t = twin[h], n = nx(h), p = pv(h), tn = nx(t), tp = pv(t), a = org[h], b = org[n], c = org[p], d = org[tp];
    if (val[a] < 5 || val[b] < 5 || c === d) return;
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), ad = d2(a, d), db = d2(d, b);
    const c1 = (bc + ca - ab) / (2 * Math.sqrt(bc * ca) + 1e-12), c2 = (ad + db - ab) / (2 * Math.sqrt(ad * db) + 1e-12);
    if (c1 + c2 > -0.05 || d2(c, d) > ab) return;
    let q = vh[c], guard = 0;           // c and d must not be joined already
    do { if (org[nx(q)] === d) return; q = twin[pv(q)]; } while (q !== vh[c] && ++guard < 40);
    const on = twin[n], op = twin[p], otn = twin[tn], otp = twin[tp];
    org[h] = d; org[n] = c; org[p] = a;       // d>c, c>a, a>d
    org[t] = c; org[tn] = d; org[tp] = b;     // c>d, d>b, b>c
    pair(h, t); pair(n, op); pair(p, otn); pair(tn, otp); pair(tp, on);
    vh[a] = p; vh[b] = tp; vh[c] = n; vh[d] = tn;
    val[a]--; val[b]--; val[c]++; val[d]++;
  }

  const HS = 1 << 15, head = new Int32Array(HS), link = new Int32Array(MAXV);
  const key = (x, y, z) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) & (HS - 1);

  function normals() {
    N.fill(0, 0, nv * 3);
    for (let t = 0; t < nt; t++) {
      const a = org[t * 3] * 3, b = org[t * 3 + 1] * 3, c = org[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
    }
    for (let i = 0; i < nv; i++) { const j = i * 3, l = 1 / (Math.sqrt(N[j] ** 2 + N[j + 1] ** 2 + N[j + 2] ** 2) + 1e-12); N[j] *= l; N[j + 1] *= l; N[j + 2] *= l; }
  }

  function relax() {
    F.fill(0, 0, nv * 3); A.fill(0, 0, nv * 3); val.fill(0, 0, nv); occ.fill(0, 0, nv);
    for (let h = 0; h < nt * 3; h++) {
      const t = twin[h]; if (h > t) continue;
      const a = org[h], b = org[t], i = a * 3, j = b * 3;
      const x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], l = Math.sqrt(x * x + y * y + z * z) + 1e-9;
      const f = 0.16 * (l - L) / l;
      F[i] += x * f; F[i + 1] += y * f; F[i + 2] += z * f; F[j] -= x * f; F[j + 1] -= y * f; F[j + 2] -= z * f;
      A[i] += x; A[i + 1] += y; A[i + 2] += z; A[j] -= x; A[j + 1] -= y; A[j + 2] -= z; val[a]++; val[b]++;
    }
    head.fill(-1);
    const iR = 1 / R;
    for (let i = 0; i < nv; i++) {
      const X = P[i * 3], Y = P[i * 3 + 1], Z = P[i * 3 + 2], cx = Math.floor(X * iR), cy = Math.floor(Y * iR), cz = Math.floor(Z * iR);
      for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++)
        for (let j = head[key(cx + dx, cy + dy, cz + dz)]; j >= 0; j = link[j]) {
          const x = P[j * 3] - X, y = P[j * 3 + 1] - Y, z = P[j * 3 + 2] - Z, q = x * x + y * y + z * z;
          if (q >= R2 || q < 1e-12 || Math.floor(P[j * 3] * iR) !== cx + dx || Math.floor(P[j * 3 + 1] * iR) !== cy + dy || Math.floor(P[j * 3 + 2] * iR) !== cz + dz) continue;
          const l = Math.sqrt(q), w = 1 - l * iR, f = 0.05 * L * w / l, a = i * 3, b = j * 3;
          F[a] -= x * f; F[a + 1] -= y * f; F[a + 2] -= z * f; F[b] += x * f; F[b + 1] += y * f; F[b + 2] += z * f;
          const oa = (N[a] * x + N[a + 1] * y + N[a + 2] * z) / l, ob = -(N[b] * x + N[b + 1] * y + N[b + 2] * z) / l;
          if (oa > 0.25) occ[i] += oa * w; if (ob > 0.25) occ[j] += ob * w;
        }
      const k = key(cx, cy, cz); link[i] = head[k]; head[k] = i;
    }
    const cap = L * 0.25;
    for (let i = 0; i < nv; i++) {
      const j = i * 3, v = 1 / val[i];
      let x = F[j] + A[j] * v * 0.22, y = F[j + 1] + A[j + 1] * v * 0.22, z = F[j + 2] + A[j + 2] * v * 0.22;
      const l = Math.sqrt(x * x + y * y + z * z), c = l > cap ? cap / l : 1, hold = Math.min(1, Math.max(0.03, P[j + 1] / 0.16));
      P[j] += x * c * hold; P[j + 1] = Math.max(0, P[j + 1] + y * c * hold); P[j + 2] += z * c * hold;
    }
  }

  function grow() {
    let top = 0; for (let i = 0; i < nv; i++) if (P[i * 3 + 1] > top) top = P[i * 3 + 1];
    const w = new Float64Array(nv); let sum = 0;
    for (let i = 0; i < nv; i++) {
      const j = i * 3, X = P[j], Y = P[j + 1] - 0.15, Z = P[j + 2], l = Math.sqrt(X * X + Y * Y + Z * Z) + 1e-9;
      let lobe = -1; for (const o of lobes) lobe = Math.max(lobe, (X * o[0] + Y * o[1] + Z * o[2]) / l);
      const g = Math.exp(branch * ((lobe - 1) * 7 - occ[i] * 1.6)) * Math.exp(up * (N[j + 1] * 1.1 + 1.5 * P[j + 1] / top)) * (P[j + 1] < 0.07 ? 0.02 : 1);
      w[i] = g; sum += g;
    }
    const want = Math.min(nv * 0.024 + 3, target - nv), scale = want / sum / 3, n3 = nt * 3;
    for (let h = 0; h < n3; h++) {
      const t = twin[h]; if (h > t) continue;
      const a = org[h], b = org[t], l = Math.sqrt(d2(a, b));
      if (l > L * 1.75 || (l > L * 0.62 && rnd() < (w[a] + w[b]) / 2 * scale * 1.15)) split(h);
    }
    val.fill(0, 0, nv); for (let h = 0; h < nt * 3; h++) val[org[h]]++;
    for (let h = 0; h < nt * 3; h++) if (h < twin[h]) flip(h);
  }

  normals();
  let frame = 0, rest = 14;
  while (rest > 0) {
    if (nv < target - 2 && frame < 420) grow(); else rest--;
    for (let k = 0; k < 2; k++) { relax(); normals(); }
    // what is drawn is a slightly smoothed copy; edge lists let the page round it further
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), ao = new Float32Array(nv);
    const idx = new Uint16Array(org.subarray(0, nt * 3)), eid = new Uint16Array(nt * 3), edge = new Uint16Array(nt * 3);
    val.fill(0, 0, nv); for (let h = 0; h < nt * 3; h++) val[org[h]]++;
    let ne = 0;
    for (let h = 0; h < nt * 3; h++) {
      const a = org[h] * 3, b = org[nx(h)] * 3, v = 0.45 / val[org[h]];
      for (let i = 0; i < 3; i++) pos[a + i] += P[b + i] * v;
      if (h < twin[h]) { edge[ne * 2] = org[h]; edge[ne * 2 + 1] = org[nx(h)]; eid[h] = eid[twin[h]] = ne++; }
    }
    for (let j = 0; j < nv * 3; j++) pos[j] += P[j] * 0.55;
    for (let t = 0; t < nt * 3; t += 3) {
      const a = org[t] * 3, b = org[t + 1] * 3, c = org[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (const v of [a, b, c]) { nor[v] += x; nor[v + 1] += y; nor[v + 2] += z; }
    }
    for (let j = 0; j < nv * 3; j += 3) { const l = 1 / (Math.hypot(nor[j], nor[j + 1], nor[j + 2]) + 1e-12); nor[j] *= l; nor[j + 1] *= l; nor[j + 2] *= l; }
    // cavity value, blurred once over neighbours so the colour stays smooth
    for (let h = 0; h < nt * 3; h++) ao[org[h]] += occ[org[nx(h)]] / val[org[h]];
    onFrame({ frame: frame++, progress: Math.min(1, Math.log(nv / 162) / Math.log(target / 162)), pos, nor, idx, eid, edge, ao });
  }
}

if (typeof WorkerGlobalScope !== "undefined") {
  onmessage = e => {
    const id = e.data.id;
    growCoral(e.data, f => postMessage({ id, ...f }, [f.pos.buffer, f.nor.buffer, f.idx.buffer, f.eid.buffer, f.edge.buffer, f.ao.buffer]));
    postMessage({ id, done: true });
  };
}
if (typeof module !== "undefined") module.exports = growCoral;
