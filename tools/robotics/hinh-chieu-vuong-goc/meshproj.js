// Bộ máy chiếu cho vật 3D NHẬP TỪ FILE (lưới tam giác: STL, OBJ, GLB). Cùng quy ước hệ trục và đầu ra với projector.js.
// Cạnh vẽ: cạnh biên, cạnh gãy (hai mặt kề lệch nhau > 25°), và đường bao (hai mặt kề một mặt hướng về người nhìn,
// một mặt quay đi) tính riêng cho từng hướng chiếu. Nét khuất: dò từng điểm mẫu theo tia về phía người nhìn qua lưới
// ô chia tam giác trên mặt phẳng hình chiếu; gặp tam giác nằm trước thì điểm đó bị che.
import {VIEW, I3, apply3, matKey} from './projector.js';

const FEATURE_COS = Math.cos((25 * Math.PI) / 180);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// geo: {pos: Float32Array (x,y,z liên tiếp), idx: Uint32Array (3 đỉnh / tam giác)}, đơn vị mm, tâm hộp bao ở gốc
export function prepareMesh(geo) {
  const P = geo.pos, T = geo.idx, nT = T.length / 3;
  const N = new Float64Array(nT * 3);
  for (let f = 0; f < nT; f++) {
    const a = T[f * 3] * 3, b = T[f * 3 + 1] * 3, c = T[f * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    N[f * 3] = nx / l; N[f * 3 + 1] = ny / l; N[f * 3 + 2] = nz / l;
  }
  // cạnh → các mặt kề
  const em = new Map();
  for (let f = 0; f < nT; f++) for (let e = 0; e < 3; e++) {
    const i = T[f * 3 + e], j = T[f * 3 + ((e + 1) % 3)];
    if (i === j) continue;
    const k = i < j ? i * 4294967296 + j : j * 4294967296 + i;
    let r = em.get(k); if (!r) { r = {i: Math.min(i, j), j: Math.max(i, j), f: []}; em.set(k, r); } r.f.push(f);
  }
  const edges = [];
  for (const r of em.values()) {
    const n1 = [N[r.f[0] * 3], N[r.f[0] * 3 + 1], N[r.f[0] * 3 + 2]];
    if (r.f.length !== 2) { edges.push({i: r.i, j: r.j, feat: true, n1, n2: n1}); continue; }
    const n2 = [N[r.f[1] * 3], N[r.f[1] * 3 + 1], N[r.f[1] * 3 + 2]];
    const c = dot(n1, n2);
    if (c > 0.99999) continue; // hai tam giác cùng mặt phẳng: đường chéo chia mặt, không phải cạnh
    edges.push({i: r.i, j: r.j, feat: c < FEATURE_COS, n1, n2});
  }
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < P.length; v += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], P[v + a]); mx[a] = Math.max(mx[a], P[v + a]); }
  const diag = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  return {kind: 'mesh', P, T, N, nT, edges, bbox: {min: mn, max: mx}, diag, cache: new Map()};
}

export function meshFeatureEdges(M) {
  const P = M.P, out = [];
  for (const e of M.edges) if (e.feat) out.push([[P[e.i * 3], P[e.i * 3 + 1], P[e.i * 3 + 2]], [P[e.j * 3], P[e.j * 3 + 1], P[e.j * 3 + 2]]]);
  return out;
}

function rotated(M, R) {
  const k = matKey(R);
  if (M.cache.has(k)) return M.cache.get(k);
  const P = M.P, Q = new Float64Array(P.length);
  for (let v = 0; v < P.length; v += 3) { const p = apply3(R, [P[v], P[v + 1], P[v + 2]]); Q[v] = p[0]; Q[v + 1] = p[1]; Q[v + 2] = p[2]; }
  M.cache.set(k, Q);
  return Q;
}

function d2seg(p, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy;
  let t = L2 ? ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}

export function meshProjectView(M, R, viewKey) {
  const {w, U, V} = VIEW[viewKey];
  const Q = rotated(M, R), T = M.T, nT = M.nT;
  const u = (i) => Q[i * 3] * U[0] + Q[i * 3 + 1] * U[1] + Q[i * 3 + 2] * U[2];
  const v = (i) => Q[i * 3] * V[0] + Q[i * 3 + 1] * V[1] + Q[i * 3 + 2] * V[2];
  const d = (i) => Q[i * 3] * w[0] + Q[i * 3 + 1] * w[1] + Q[i * 3 + 2] * w[2];
  // lưới ô chia tam giác trên mặt phẳng hình chiếu
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const nV = Q.length / 3, UU = new Float64Array(nV), VV = new Float64Array(nV), DD = new Float64Array(nV);
  for (let i = 0; i < nV; i++) { UU[i] = u(i); VV[i] = v(i); DD[i] = d(i); u0 = Math.min(u0, UU[i]); u1 = Math.max(u1, UU[i]); v0 = Math.min(v0, VV[i]); v1 = Math.max(v1, VV[i]); }
  const G = Math.max(16, Math.min(160, Math.round(Math.sqrt(nT) * 1.2)));
  const su = (u1 - u0) / G || 1, sv = (v1 - v0) / G || 1;
  const cells = Array.from({length: G * G}, () => []);
  for (let f = 0; f < nT; f++) {
    const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2];
    const ia = Math.max(0, Math.floor((Math.min(UU[a], UU[b], UU[c]) - u0) / su)), ib = Math.min(G - 1, Math.floor((Math.max(UU[a], UU[b], UU[c]) - u0) / su));
    const ja = Math.max(0, Math.floor((Math.min(VV[a], VV[b], VV[c]) - v0) / sv)), jb = Math.min(G - 1, Math.floor((Math.max(VV[a], VV[b], VV[c]) - v0) / sv));
    for (let i = ia; i <= ib; i++) for (let j = ja; j <= jb; j++) cells[j * G + i].push(f);
  }
  const epsD = M.diag * 3e-4;
  const occluded = (pu, pv, pd) => {
    const ci = Math.min(G - 1, Math.max(0, Math.floor((pu - u0) / su))), cj = Math.min(G - 1, Math.max(0, Math.floor((pv - v0) / sv)));
    for (const f of cells[cj * G + ci]) {
      const a = T[f * 3], b = T[f * 3 + 1], c = T[f * 3 + 2];
      const x1 = UU[a], y1 = VV[a], x2 = UU[b], y2 = VV[b], x3 = UU[c], y3 = VV[c];
      const den = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (Math.abs(den) < 1e-12) continue; // tam giác nằm dọc tia chiếu
      const l1 = ((y2 - y3) * (pu - x3) + (x3 - x2) * (pv - y3)) / den, l2 = ((y3 - y1) * (pu - x3) + (x1 - x3) * (pv - y3)) / den, l3 = 1 - l1 - l2;
      if (l1 < -1e-7 || l2 < -1e-7 || l3 < -1e-7) continue;
      if (l1 * DD[a] + l2 * DD[b] + l3 * DD[c] > pd + epsD) return true;
    }
    return false;
  };
  const step = Math.max(0.4, M.diag / 320);
  const tracks = [];
  M.edges.forEach((e, k) => {
    const sil = !e.feat && Math.sign(dot(apply3(R, e.n1), w)) !== Math.sign(dot(apply3(R, e.n2), w));
    if (!e.feat && !sil) return;
    const a = [Q[e.i * 3], Q[e.i * 3 + 1], Q[e.i * 3 + 2]], b = [Q[e.j * 3], Q[e.j * 3 + 1], Q[e.j * 3 + 2]];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
    if (L < 1e-9 || Math.abs((dx * w[0] + dy * w[1] + dz * w[2]) / L) > 0.995) return;
    const n = Math.max(1, Math.ceil(L / step)), types = [];
    for (let s = 0; s < n; s++) {
      const t = (s + 0.5) / n, p = [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t];
      types.push(occluded(dot(p, U), dot(p, V), dot(p, w)) ? 'h' : 'v');
    }
    tracks.push({src: `m${k}`, a, b, n, types});
  });
  const P2 = (p) => [dot(p, U), dot(p, V)];
  const runs = (tr, want) => {
    const out = [];
    let i0 = -1;
    for (let i = 0; i <= tr.n; i++) {
      const on = i < tr.n && tr.types[i] === want;
      if (on && i0 < 0) i0 = i;
      if (!on && i0 >= 0) {
        const t0 = i0 === 0 ? 0 : i0 / tr.n, t1 = i === tr.n ? 1 : i / tr.n;
        const p0 = [0, 1, 2].map((q) => tr.a[q] + (tr.b[q] - tr.a[q]) * t0), p1 = [0, 1, 2].map((q) => tr.a[q] + (tr.b[q] - tr.a[q]) * t1);
        out.push({t: want, a: P2(p0), b: P2(p1), p3: [p0, p1], src: tr.src});
        i0 = -1;
      }
    }
    return out;
  };
  const vis = tracks.flatMap((tr) => runs(tr, 'v'));
  // nét khuất trùng nét thấy (hoặc trùng nét khuất đã giữ) thì bỏ; dùng lưới ô để tra nhanh
  const cover = M.diag * 1.5e-3;
  const bins = new Map(), bk = (x, y) => `${Math.floor(x / (cover * 8))},${Math.floor(y / (cover * 8))}`;
  const addBin = (L) => {
    const n = Math.max(1, Math.ceil(Math.hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]) / (cover * 8)));
    const seen = new Set();
    for (let s = 0; s <= n; s++) { const x = L.a[0] + ((L.b[0] - L.a[0]) * s) / n, y = L.a[1] + ((L.b[1] - L.a[1]) * s) / n; for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const k = `${Math.floor(x / (cover * 8)) + ox},${Math.floor(y / (cover * 8)) + oy}`; if (seen.has(k)) continue; seen.add(k); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(L); } }
  };
  vis.forEach(addBin);
  const keptH = [];
  for (const tr of tracks) {
    if (!tr.types.includes('h')) continue;
    const t2 = {...tr, types: tr.types.slice()};
    for (let i = 0; i < tr.n; i++) {
      if (t2.types[i] !== 'h') continue;
      const t = (i + 0.5) / tr.n, p = P2([0, 1, 2].map((q) => tr.a[q] + (tr.b[q] - tr.a[q]) * t));
      const near = bins.get(bk(p[0], p[1])) || [];
      if (near.some((L) => d2seg(p, L.a, L.b) < cover)) t2.types[i] = null;
    }
    const r = runs(t2, 'h'); r.forEach(addBin); keptH.push(...r);
  }
  return [...vis, ...keptH];
}

export function meshBBoxWorld(M, R) {
  const Q = rotated(M, R), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < Q.length; v += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], Q[v + a]); mx[a] = Math.max(mx[a], Q[v + a]); }
  return {min: mn, max: mx};
}
export function meshProjectAll(M, R = I3) {
  return {front: meshProjectView(M, R, 'front'), top: meshProjectView(M, R, 'top'), side: meshProjectView(M, R, 'side'), bbox: meshBBoxWorld(M, R)};
}
export function meshFrontScore(M, R) {
  let vs = 0, h = 0;
  for (const l of meshProjectView(M, R, 'front')) { const dd = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]); if (l.t === 'v') vs += dd; else h += dd; }
  return {v: vs, h, score: vs - 1.5 * h};
}
