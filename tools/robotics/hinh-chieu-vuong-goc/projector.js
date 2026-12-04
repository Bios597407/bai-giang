// Bộ máy chiếu tự động cho khối CAD (hộp, lăng trụ, lỗ trụ): tính nét thấy, nét khuất, đường tâm của 3 hình chiếu
// trực tiếp từ mô tả khối, không vẽ tay. Chạy được cả trong trình duyệt lẫn Node (không phụ thuộc three.js).
//
// Hệ trục (mm): +X sang phải, +Y lên trên, +Z ra phía trước (về phía người xem hình chiếu đứng).
// Phép chiếu góc thứ nhất (TCVN 7583-1 / ISO-E):
//   front: hướng chiếu A từ trước tới (−Z) → toạ độ bản vẽ (u, v) = (x, y)
//   top:   hướng chiếu B từ trên xuống (−Y) → (u, v) = (x, z)   (z tăng thì đi xa hình chiếu đứng)
//   side:  hướng chiếu C từ trái sang (+X)  → (u, v) = (z, y)   (z tăng thì đi xa hình chiếu đứng)
//
// Cách làm:
//   1. Cạnh ứng viên: mọi cạnh của từng khối thành phần (cả khối cộng lẫn khối trừ), vành hai đầu mỗi lỗ trụ.
//   2. Lọc cạnh thật: tại mỗi điểm mẫu, xét vòng 32 điểm quanh cạnh trong mặt phẳng vuông góc với cạnh; nếu phần
//      vật liệu chiếm đúng nửa vòng liền nhau thì đó là mặt phẳng liền (đường nối giữa hai khối), không phải cạnh.
//   3. Đường bao của mặt trụ (đường sinh tiếp xúc với tia chiếu) tính riêng cho từng hướng chiếu.
//   4. Nét khuất: từ điểm mẫu đi theo tia về phía người quan sát; gặp vật liệu thì điểm đó bị che.
//   5. Nét khuất trùng nét thấy thì bỏ (nét thấy được ưu tiên), nét khuất trùng nhau chỉ giữ một.

const STEP = 0.5;       // khoảng cách điểm mẫu dọc cạnh (mm)
const RING_R = 0.3;     // bán kính vòng thử quanh cạnh (mm)
const RING_N = 32;
const MARCH = 0.35;     // bước dò tia (mm); thành mỏng nhất của các mẫu lớn hơn nhiều
const NUDGE = 0.06;     // dời điểm xuất phát ra phía trống để tia không lướt trên mặt
const COVER = 0.15;     // khoảng cách coi như trùng nét trên bản vẽ (mm)

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const VIEW = {
  front: {w: [0, 0, 1], U: [1, 0, 0], V: [0, 1, 0]},
  top: {w: [0, 1, 0], U: [1, 0, 0], V: [0, 0, 1]},
  side: {w: [-1, 0, 0], U: [0, 0, 1], V: [0, 1, 0]},
};
export const VIEW_KEYS = ['front', 'top', 'side'];
const AXIS = {x: 0, y: 1, z: 2};
const AXV = {x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1]};

// ---------------------------------------------------------------- ma trận xoay 90° (ma trận hoán vị có dấu, định thức +1)
export const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const mat3mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const apply = (M, p) => [dot(M[0], p), dot(M[1], p), dot(M[2], p)];
const applyT = (M, p) => [M[0][0] * p[0] + M[1][0] * p[1] + M[2][0] * p[2], M[0][1] * p[0] + M[1][1] * p[1] + M[2][1] * p[2], M[0][2] * p[0] + M[1][2] * p[1] + M[2][2] * p[2]];
export const ROT_Y = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];   // xoay +90° quanh trục đứng Y
export const ROT_X = [[1, 0, 0], [0, 0, -1], [0, 1, 0]];   // lật +90° quanh trục ngang X
export const matKey = (M) => M.map((r) => r.join(',')).join(';');
export function allOrientations() {
  const out = [], seen = new Set();
  const q = [I3];
  while (q.length) {
    const M = q.shift(), k = matKey(M);
    if (seen.has(k)) continue;
    seen.add(k); out.push(M);
    q.push(mat3mul(ROT_Y, M), mat3mul(ROT_X, M));
  }
  return out; // 24 tư thế
}

// ---------------------------------------------------------------- hình học khối
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function inPrim(P, p) {
  if (P.k === 'box') return p[0] > P.min[0] && p[0] < P.max[0] && p[1] > P.min[1] && p[1] < P.max[1] && p[2] > P.min[2] && p[2] < P.max[2];
  if (P.k === 'prism') return p[2] > P.z[0] && p[2] < P.z[1] && inPoly(p[0], p[1], P.poly);
  if (P.k === 'cyl') {
    const a = AXIS[P.axis], t = p[a];
    if (t <= P.t[0] || t >= P.t[1]) return false;
    let d2 = 0;
    for (let i = 0; i < 3; i++) if (i !== a) d2 += (p[i] - P.c[i]) ** 2;
    return d2 < P.r * P.r;
  }
  return false;
}
export const insideLocal = (S, p) => S.add.some((P) => inPrim(P, p)) && !(S.sub || []).some((P) => inPrim(P, p));

export function bboxLocal(S) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const put = (p) => { for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); } };
  for (const P of S.add) {
    if (P.k === 'box') { put(P.min); put(P.max); }
    else if (P.k === 'prism') for (const [x, y] of P.poly) { put([x, y, P.z[0]]); put([x, y, P.z[1]]); }
  }
  return {min: mn, max: mx};
}

// cạnh ứng viên (toạ độ địa phương)
function candidates(S) {
  const segs = [];
  const seg = (a, b, tag) => segs.push({a, b, tag});
  const boxEdges = (mn, mx, tag) => {
    const c = (i, j, k) => [i ? mx[0] : mn[0], j ? mx[1] : mn[1], k ? mx[2] : mn[2]];
    for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) seg(c(0, j, k), c(1, j, k), tag);
    for (let i = 0; i < 2; i++) for (let k = 0; k < 2; k++) seg(c(i, 0, k), c(i, 1, k), tag);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) seg(c(i, j, 0), c(i, j, 1), tag);
  };
  const all = [...S.add.map((P) => ['+', P]), ...(S.sub || []).map((P) => ['-', P])];
  all.forEach(([sgn, P], pi) => {
    const tag = `${sgn}${pi}`;
    if (P.k === 'box') boxEdges(P.min, P.max, tag);
    else if (P.k === 'prism') {
      const n = P.poly.length;
      for (let i = 0; i < n; i++) {
        const [x0, y0] = P.poly[i], [x1, y1] = P.poly[(i + 1) % n];
        seg([x0, y0, P.z[0]], [x1, y1, P.z[0]], tag);
        seg([x0, y0, P.z[1]], [x1, y1, P.z[1]], tag);
        seg([x0, y0, P.z[0]], [x0, y0, P.z[1]], tag);
      }
    } else if (P.k === 'cyl') {
      const a = AXIS[P.axis], o = [0, 1, 2].filter((i) => i !== a), N = 72;
      for (const t of P.t) {
        for (let i = 0; i < N; i++) {
          const pt = (q) => { const p = [...P.c]; p[a] = t; p[o[0]] += P.r * Math.cos(q); p[o[1]] += P.r * Math.sin(q); return p; };
          seg(pt((i / N) * 2 * Math.PI), pt(((i + 1) / N) * 2 * Math.PI), tag + 'r');
        }
      }
    }
  });
  return segs;
}

// vòng thử quanh cạnh: phần nào có vật liệu, hướng trung bình của phần trống
function ring(S, p, e) {
  const t = Math.abs(e[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const a = norm(cross(e, t)), b = cross(e, a);
  const occ = [];
  let emp = [0, 0, 0];
  for (let i = 0; i < RING_N; i++) {
    // lệch nửa bước góc: không điểm thử nào nằm đúng trên mặt phẳng đi qua cạnh (biên của khối là vùng mơ hồ)
    const q = ((i + 0.5) / RING_N) * 2 * Math.PI, d = add(mul(a, Math.cos(q)), mul(b, Math.sin(q)));
    const o = insideLocal(S, add(p, mul(d, RING_R)));
    occ.push(o);
    if (!o) emp = add(emp, d);
  }
  const cnt = occ.filter(Boolean).length;
  let tr = 0;
  for (let i = 0; i < RING_N; i++) if (occ[i] !== occ[(i + 1) % RING_N]) tr++;
  const flat = tr === 2 && Math.abs(cnt - RING_N / 2) <= 1;
  return {crease: cnt > 0 && cnt < RING_N && !flat, emp: len(emp) > 1e-6 ? norm(emp) : [0, 0, 0]};
}

// ---------------------------------------------------------------- chuẩn bị (không phụ thuộc tư thế): điểm mẫu + cờ cạnh thật
export function prepare(S) {
  const cands = candidates(S).map((c, id) => {
    const d = sub(c.b, c.a), L = len(d), e = norm(d);
    const n = Math.max(2, Math.ceil(L / STEP));
    const smp = [];
    for (let i = 0; i < n; i++) {
      const p = add(c.a, mul(d, (i + 0.5) / n));
      smp.push({p, ...ring(S, p, e)});
    }
    return {id, a: c.a, b: c.b, e, n, smp, tag: c.tag};
  });
  return {S, cands, bbox: bboxLocal(S)};
}

// cạnh thật (để vẽ đường viền vật thể 3D), toạ độ địa phương
export function featureEdges(prep) {
  const out = [];
  for (const c of prep.cands) {
    let i0 = -1;
    for (let i = 0; i <= c.n; i++) {
      const on = i < c.n && c.smp[i].crease;
      if (on && i0 < 0) i0 = i;
      if (!on && i0 >= 0) {
        const t0 = i0 === 0 ? 0 : i0 / c.n, t1 = i === c.n ? 1 : i / c.n;
        out.push([add(c.a, mul(sub(c.b, c.a), t0)), add(c.a, mul(sub(c.b, c.a), t1))]);
        i0 = -1;
      }
    }
  }
  return out;
}

// khoảng cách điểm tới đoạn thẳng 2D
function d2seg(p, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy;
  let t = L2 ? ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}

// ---------------------------------------------------------------- chiếu một hướng ở một tư thế
export function projectView(prep, R, viewKey) {
  const {S} = prep;
  const {w, U, V} = VIEW[viewKey];
  const inW = (p) => insideLocal(S, applyT(R, p));
  // giới hạn dò tia: toạ độ lớn nhất của vật theo hướng w
  const bb = prep.bbox;
  let maxAlong = -Infinity;
  for (let i = 0; i < 8; i++) {
    const c = apply(R, [i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]]);
    maxAlong = Math.max(maxAlong, dot(c, w));
  }
  const hidden = (q0) => {
    for (let t = 0.25; ; t += MARCH) {
      const q = add(q0, mul(w, t));
      if (dot(q, w) > maxAlong + 0.5) return false;
      if (inW(q)) return true;
    }
  };
  const P2 = (p) => [dot(p, U), dot(p, V)];

  // 1) gom mọi đoạn mẫu (cạnh thật + đường bao mặt trụ) kèm loại nét
  const tracks = []; // {src, pts3:[...], types:[...] }
  for (const c of prep.cands) {
    const e = apply(R, c.e);
    if (Math.abs(dot(e, w)) > 0.995) continue; // cạnh song song tia chiếu: chiếu thành một điểm
    const a = apply(R, c.a), b = apply(R, c.b);
    const types = c.smp.map((s) => {
      if (!s.crease) return null;
      const p = apply(R, s.p), emp = apply(R, s.emp);
      return hidden(add(p, mul(emp, NUDGE))) ? 'h' : 'v';
    });
    tracks.push({src: `c${c.id}`, a, b, n: c.n, types});
  }
  (S.sub || []).forEach((P, ci) => {
    if (P.k !== 'cyl') return;
    const A = apply(R, AXV[P.axis]);
    if (Math.abs(dot(A, w)) > 0.995) return;
    const u = norm(cross(A, w));
    const s0l = [...P.c], s1l = [...P.c];
    s0l[AXIS[P.axis]] = P.t[0]; s1l[AXIS[P.axis]] = P.t[1];
    const s0 = apply(R, s0l), s1 = apply(R, s1l);
    for (const sg of [1, -1]) {
      const off = mul(u, sg * P.r), a = add(s0, off), b = add(s1, off);
      const L = len(sub(b, a)), n = Math.max(2, Math.ceil(L / STEP));
      const types = [];
      for (let i = 0; i < n; i++) {
        const p = add(a, mul(sub(b, a), (i + 0.5) / n));
        const out = mul(u, sg * RING_R);
        if (!(inW(add(p, out)) && !inW(sub(p, out)))) { types.push(null); continue; }
        types.push(hidden(sub(p, mul(u, sg * NUDGE))) ? 'h' : 'v');
      }
      tracks.push({src: `l${ci}${sg > 0 ? 'p' : 'm'}`, a, b, n, types});
    }
  });

  // 2) cắt thành đoạn liền theo loại nét
  const runs = (tr, want) => {
    const out = [];
    let i0 = -1;
    for (let i = 0; i <= tr.n; i++) {
      const on = i < tr.n && tr.types[i] === want;
      if (on && i0 < 0) i0 = i;
      if (!on && i0 >= 0) {
        const t0 = i0 === 0 ? 0 : i0 / tr.n, t1 = i === tr.n ? 1 : i / tr.n;
        const p0 = add(tr.a, mul(sub(tr.b, tr.a), t0)), p1 = add(tr.a, mul(sub(tr.b, tr.a), t1));
        out.push({t: want, a: P2(p0), b: P2(p1), p3: [p0, p1], src: tr.src});
        i0 = -1;
      }
    }
    return out;
  };
  const vis = tracks.flatMap((tr) => runs(tr, 'v'));

  // 3) nét khuất: bỏ phần trùng nét thấy, bỏ phần trùng nét khuất đã giữ
  const keptH = [];
  for (const tr of tracks) {
    if (!tr.types.includes('h')) continue;
    const t2 = {...tr, types: tr.types.slice()};
    for (let i = 0; i < tr.n; i++) {
      if (t2.types[i] !== 'h') continue;
      const p = P2(add(tr.a, mul(sub(tr.b, tr.a), (i + 0.5) / tr.n)));
      if (vis.some((L) => d2seg(p, L.a, L.b) < COVER) || keptH.some((L) => d2seg(p, L.a, L.b) < COVER)) t2.types[i] = null;
    }
    keptH.push(...runs(t2, 'h'));
  }

  // 4) đường tâm của lỗ trụ
  const cen = [];
  (S.sub || []).forEach((P, ci) => {
    if (P.k !== 'cyl') return;
    const A = apply(R, AXV[P.axis]);
    const cl = [...P.c];
    cl[AXIS[P.axis]] = (P.t[0] + P.t[1]) / 2;
    const c3 = apply(R, cl), c2 = P2(c3), ext = P.r + 4;
    if (Math.abs(dot(A, w)) > 0.995) {
      cen.push({t: 'c', a: [c2[0] - ext, c2[1]], b: [c2[0] + ext, c2[1]], p3: null, src: `k${ci}`});
      cen.push({t: 'c', a: [c2[0], c2[1] - ext], b: [c2[0], c2[1] + ext], p3: null, src: `k${ci}`});
    } else {
      const h = (P.t[1] - P.t[0]) / 2 + 4;
      cen.push({t: 'c', a: P2(add(c3, mul(A, -h))), b: P2(add(c3, mul(A, h))), p3: null, src: `k${ci}`});
    }
  });

  return [...vis, ...keptH, ...cen];
}

// hộp bao của vật ở tư thế R (toạ độ thế giới, mm)
export function bboxWorld(prep, R) {
  const bb = prep.bbox, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const c = apply(R, [i & 1 ? bb.max[0] : bb.min[0], i & 2 ? bb.max[1] : bb.min[1], i & 4 ? bb.max[2] : bb.min[2]]);
    for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], c[k]); mx[k] = Math.max(mx[k], c[k]); }
  }
  return {min: mn, max: mx};
}

export function projectAll(prep, R = I3) {
  return {front: projectView(prep, R, 'front'), top: projectView(prep, R, 'top'), side: projectView(prep, R, 'side'), bbox: bboxWorld(prep, R)};
}

// đánh giá độ "rõ" của hình chiếu đứng: dài nét thấy trừ dài nét khuất (để gợi ý chọn hướng chiếu chính)
export function frontScore(prep, R) {
  const L = projectView(prep, R, 'front');
  let v = 0, h = 0;
  for (const l of L) {
    const d = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
    if (l.t === 'v') v += d; else if (l.t === 'h') h += d;
  }
  return {v, h, score: v - 1.5 * h};
}

export const apply3 = apply;
