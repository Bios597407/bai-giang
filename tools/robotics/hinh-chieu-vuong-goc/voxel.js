// Khối lập phương ghép (Xưởng khối, Thử thách): tính 3 hình chiếu CHÍNH XÁC trên lưới, không lấy mẫu.
// Ô (i, j, k): i theo X, j theo Y (lên), k theo Z (ra trước). Mỗi khối cạnh UNIT mm.
// Cạnh thật: xét 4 ô quanh một cạnh lưới; 1 hoặc 3 ô đặc, hoặc 2 ô đặc chéo nhau thì là cạnh (2 ô kề nhau là mặt phẳng).
// Nét khuất: cạnh ở độ sâu d bị che khi cả hai cột ô kề cạnh trên bản vẽ đều có khối nằm trước nó.

export const N = 5;
export const UNIT = 20;
export const ckey = (i, j, k) => `${i},${j},${k}`;
export const parseKey = (s) => s.split(',').map(Number);

// toạ độ thế giới (mm) của nút lưới, lấy tâm lưới làm gốc
export const gx = (i) => (i - N / 2) * UNIT;
export const gy = (j) => (j - N / 2) * UNIT;
export const gz = (k) => (k - N / 2) * UNIT;

export function analyze(cells) {
  const S = new Set(cells.map((c) => (Array.isArray(c) ? ckey(...c) : c)));
  const list = [...S].map(parseKey);
  const has = (i, j, k) => S.has(ckey(i, j, k));
  const empty = {front: new Map(), top: new Map(), side: new Map()};
  if (!list.length) return {cells: list, unit: empty, lines: {front: [], top: [], side: []}, edges3: [], bb: null, norm: empty};
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const c of list) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], c[a]); mx[a] = Math.max(mx[a], c[a]); }

  // cột trên từng hình chiếu: front (i,j) → k lớn nhất; top (i,k) → j lớn nhất; side (k,j) → i nhỏ nhất
  const fK = new Map(), tJ = new Map(), sI = new Map();
  for (const [i, j, k] of list) {
    const a = `${i},${j}`, b = `${i},${k}`, c = `${k},${j}`;
    fK.set(a, Math.max(fK.get(a) ?? -Infinity, k));
    tJ.set(b, Math.max(tJ.get(b) ?? -Infinity, j));
    sI.set(c, Math.min(sI.get(c) ?? Infinity, i));
  }
  const occF = (i, j, d) => (fK.get(`${i},${j}`) ?? -Infinity) >= d;
  const occT = (i, k, d) => (tJ.get(`${i},${k}`) ?? -Infinity) >= d;
  const occS = (k, j, d) => (sI.get(`${k},${j}`) ?? Infinity) <= d - 1;

  const unit = {front: new Map(), top: new Map(), side: new Map()};
  const put = (view, u0, v0, u1, v1, t) => {
    const m = unit[view], key = `${u0},${v0},${u1},${v1}`;
    if (m.get(key) !== 'v') m.set(key, t);
  };
  const crease = (a, b, c, d) => { // a=(-,-) b=(+,-) c=(-,+) d=(+,+)
    const n = a + b + c + d;
    return n === 1 || n === 3 || (n === 2 && ((a && d) || (b && c)));
  };
  const edges3 = [];

  // cạnh theo X tại (j, k)
  for (let i = mn[0]; i <= mx[0]; i++) for (let j = mn[1]; j <= mx[1] + 1; j++) for (let k = mn[2]; k <= mx[2] + 1; k++) {
    if (!crease(has(i, j - 1, k - 1), has(i, j, k - 1), has(i, j - 1, k), has(i, j, k))) continue;
    edges3.push([[gx(i), gy(j), gz(k)], [gx(i + 1), gy(j), gz(k)]]);
    put('front', i, j, i + 1, j, occF(i, j - 1, k) && occF(i, j, k) ? 'h' : 'v');
    put('top', i, k, i + 1, k, occT(i, k - 1, j) && occT(i, k, j) ? 'h' : 'v');
  }
  // cạnh theo Y tại (i, k)
  for (let j = mn[1]; j <= mx[1]; j++) for (let i = mn[0]; i <= mx[0] + 1; i++) for (let k = mn[2]; k <= mx[2] + 1; k++) {
    if (!crease(has(i - 1, j, k - 1), has(i, j, k - 1), has(i - 1, j, k), has(i, j, k))) continue;
    edges3.push([[gx(i), gy(j), gz(k)], [gx(i), gy(j + 1), gz(k)]]);
    put('front', i, j, i, j + 1, occF(i - 1, j, k) && occF(i, j, k) ? 'h' : 'v');
    put('side', k, j, k, j + 1, occS(k - 1, j, i) && occS(k, j, i) ? 'h' : 'v');
  }
  // cạnh theo Z tại (i, j)
  for (let k = mn[2]; k <= mx[2]; k++) for (let i = mn[0]; i <= mx[0] + 1; i++) for (let j = mn[1]; j <= mx[1] + 1; j++) {
    if (!crease(has(i - 1, j - 1, k), has(i, j - 1, k), has(i - 1, j, k), has(i, j, k))) continue;
    edges3.push([[gx(i), gy(j), gz(k)], [gx(i), gy(j), gz(k + 1)]]);
    put('top', i, k, i, k + 1, occT(i - 1, k, j) && occT(i, k, j) ? 'h' : 'v');
    put('side', k, j, k + 1, j, occS(k, j - 1, i) && occS(k, j, i) ? 'h' : 'v');
  }

  // toạ độ chuẩn hoá (gốc ở góc hộp bao) để so sánh đáp án
  const off = {front: [mn[0], mn[1]], top: [mn[0], mn[2]], side: [mn[2], mn[1]]};
  const nrm = {};
  for (const v of ['front', 'top', 'side']) {
    nrm[v] = new Map();
    const [ou, ov] = off[v];
    for (const [k, t] of unit[v]) { const [a, b, c, d] = k.split(',').map(Number); nrm[v].set(`${a - ou},${b - ov},${c - ou},${d - ov}`, t); }
  }

  // nét đã gộp, toạ độ thế giới (mm) giống bộ máy chiếu CAD
  const toW = {front: (u, v) => [gx(u), gy(v)], top: (u, v) => [gx(u), gz(v)], side: (u, v) => [gz(u), gy(v)]};
  const lines = {};
  for (const v of ['front', 'top', 'side']) lines[v] = mergeUnits(unit[v]).map((s) => ({t: s.t, a: toW[v](s.u0, s.v0), b: toW[v](s.u1, s.v1), p3: null, src: null}));

  const bb = {min: [gx(mn[0]), gy(mn[1]), gz(mn[2])], max: [gx(mx[0] + 1), gy(mx[1] + 1), gz(mx[2] + 1)]};
  return {cells: list, unit, norm: nrm, lines, edges3, bb, gmin: mn, gmax: mx, set: S};
}

// ---------------------------------------------------------------- gia sư: giải thích một đoạn đơn vị trên một hình chiếu
// nkey: khoá đã chuẩn hoá "u0,v0,u1,v1". Trả về các cạnh 3D chiếu vào đúng chỗ đó (cạnh gần người nhìn nhất trước),
// các khối che cạnh gần nhất, tia nhìn từ cạnh về phía người quan sát, và hai cột ô kề có vật hay không.
const creaseQ = (a, b, c, d) => { const n = a + b + c + d; return n === 1 || n === 3 || (n === 2 && ((a && d) || (b && c))); };
export function explainUnit(A, view, nkey) {
  if (!A.bb) return {edges: [], edge: null, hidden: false, occ: [], cols: [false, false], ray: null};
  const has = (i, j, k) => A.set.has(ckey(i, j, k));
  const [a, b, c, d] = nkey.split(',').map(Number);
  const off = {front: [A.gmin[0], A.gmin[1]], top: [A.gmin[0], A.gmin[2]], side: [A.gmin[2], A.gmin[1]]}[view];
  const u0 = Math.min(a, c) + off[0], v0 = Math.min(b, d) + off[1], horiz = b === d;
  const dAx = view === 'front' ? 2 : view === 'top' ? 1 : 0;
  const lo = A.gmin[dAx] - 1, hi = A.gmax[dAx] + 2;
  const edges = [];
  for (let t = lo; t <= hi; t++) {
    let q, a3, b3;
    if (view === 'front') {
      if (horiz) { const i = u0, j = v0, k = t; q = [has(i, j - 1, k - 1), has(i, j, k - 1), has(i, j - 1, k), has(i, j, k)]; a3 = [gx(i), gy(j), gz(k)]; b3 = [gx(i + 1), gy(j), gz(k)]; }
      else { const i = u0, j = v0, k = t; q = [has(i - 1, j, k - 1), has(i, j, k - 1), has(i - 1, j, k), has(i, j, k)]; a3 = [gx(i), gy(j), gz(k)]; b3 = [gx(i), gy(j + 1), gz(k)]; }
    } else if (view === 'top') {
      if (horiz) { const i = u0, k = v0, j = t; q = [has(i, j - 1, k - 1), has(i, j, k - 1), has(i, j - 1, k), has(i, j, k)]; a3 = [gx(i), gy(j), gz(k)]; b3 = [gx(i + 1), gy(j), gz(k)]; }
      else { const i = u0, k = v0, j = t; q = [has(i - 1, j - 1, k), has(i, j - 1, k), has(i - 1, j, k), has(i, j, k)]; a3 = [gx(i), gy(j), gz(k)]; b3 = [gx(i), gy(j), gz(k + 1)]; }
    } else {
      if (horiz) { const k = u0, j = v0, i = t; q = [has(i - 1, j - 1, k), has(i, j - 1, k), has(i - 1, j, k), has(i, j, k)]; a3 = [gx(i), gy(j), gz(k)]; b3 = [gx(i), gy(j), gz(k + 1)]; }
      else { const k = u0, j = v0, i = t; q = [has(i - 1, j, k - 1), has(i, j, k - 1), has(i - 1, j, k), has(i, j, k)]; a3 = [gx(i), gy(j), gz(k)]; b3 = [gx(i), gy(j + 1), gz(k)]; }
    }
    if (creaseQ(...q)) edges.push({d: t, a3, b3});
  }
  // cạnh gần người nhìn nhất trước: front/top độ sâu lớn hơn thì gần hơn; side (nhìn từ trái) độ sâu nhỏ hơn thì gần hơn
  edges.sort((p, r) => (view === 'side' ? p.d - r.d : r.d - p.d));
  // hai cột ô kề đoạn trên bản vẽ và các khối nằm trước cạnh gần nhất
  const colCells = (side) => {
    const out = [];
    for (let t = A.gmin[dAx]; t <= A.gmax[dAx]; t++) {
      let cell;
      if (view === 'front') cell = horiz ? [u0, v0 - 1 + side, t] : [u0 - 1 + side, v0, t];
      else if (view === 'top') cell = horiz ? [u0, t, v0 - 1 + side] : [u0 - 1 + side, t, v0];
      else cell = horiz ? [t, v0 - 1 + side, u0] : [t, v0, u0 - 1 + side];
      if (has(...cell)) out.push(cell);
    }
    return out;
  };
  const c0 = colCells(0), c1 = colCells(1);
  const e = edges[0] || null;
  const inFront = (cell) => (view === 'front' ? cell[2] >= e.d : view === 'top' ? cell[1] >= e.d : cell[0] <= e.d - 1);
  const occ = e ? [...c0.filter(inFront), ...c1.filter(inFront)] : [];
  const hidden = !!e && c0.some(inFront) && c1.some(inFront);
  let ray = null;
  if (e) {
    const m = [(e.a3[0] + e.b3[0]) / 2, (e.a3[1] + e.b3[1]) / 2, (e.a3[2] + e.b3[2]) / 2];
    const w = {front: [0, 0, 1], top: [0, 1, 0], side: [-1, 0, 0]}[view];
    const far = view === 'front' ? A.bb.max[2] + 30 - m[2] : view === 'top' ? A.bb.max[1] + 30 - m[1] : m[0] - (A.bb.min[0] - 30);
    let len = far;
    if (hidden) { // dừng tại mặt trước của khối che xa nhất
      const lim = occ.map((cl) => (view === 'front' ? gz(cl[2] + 1) - m[2] : view === 'top' ? gy(cl[1] + 1) - m[1] : m[0] - gx(cl[0])));
      len = Math.max(...lim);
    }
    ray = {a: m, b: [m[0] + w[0] * len, m[1] + w[1] * len, m[2] + w[2] * len], blocked: hidden};
  }
  return {edges, edge: e, hidden, occ, cols: [c0.length > 0, c1.length > 0], ray};
}

// gộp các đoạn đơn vị thẳng hàng, cùng loại nét
export function mergeUnits(m) {
  const H = new Map(), Vt = new Map();
  for (const [k, t] of m) {
    const [u0, v0, u1, v1] = k.split(',').map(Number);
    if (v0 === v1) { const g = `${v0}|${t}`; if (!H.has(g)) H.set(g, []); H.get(g).push(Math.min(u0, u1)); }
    else { const g = `${u0}|${t}`; if (!Vt.has(g)) Vt.set(g, []); Vt.get(g).push(Math.min(v0, v1)); }
  }
  const out = [];
  for (const [g, arr] of H) {
    const [v, t] = g.split('|'); arr.sort((a, b) => a - b);
    let s = arr[0], p = arr[0];
    for (let i = 1; i <= arr.length; i++) {
      if (i < arr.length && arr[i] === p + 1) { p = arr[i]; continue; }
      out.push({t, u0: s, v0: +v, u1: p + 1, v1: +v}); if (i < arr.length) { s = arr[i]; p = arr[i]; }
    }
  }
  for (const [g, arr] of Vt) {
    const [u, t] = g.split('|'); arr.sort((a, b) => a - b);
    let s = arr[0], p = arr[0];
    for (let i = 1; i <= arr.length; i++) {
      if (i < arr.length && arr[i] === p + 1) { p = arr[i]; continue; }
      out.push({t, u0: +u, v0: s, u1: +u, v1: p + 1}); if (i < arr.length) { s = arr[i]; p = arr[i]; }
    }
  }
  return out;
}

// tách đoạn dài (toạ độ lưới) thành đoạn đơn vị
export function toUnits(segs) {
  const m = new Map();
  for (const s of segs) {
    if (s.v0 === s.v1) { const a = Math.min(s.u0, s.u1), b = Math.max(s.u0, s.u1); for (let u = a; u < b; u++) { const k = `${u},${s.v0},${u + 1},${s.v0}`; if (m.get(k) !== 'v') m.set(k, s.t); } }
    else if (s.u0 === s.u1) { const a = Math.min(s.v0, s.v1), b = Math.max(s.v0, s.v1); for (let v = a; v < b; v++) { const k = `${s.u0},${v},${s.u0},${v + 1}`; if (m.get(k) !== 'v') m.set(k, s.t); } }
  }
  return m;
}

// so sánh hai bộ đoạn đơn vị đã chuẩn hoá
export function compareUnits(student, target) {
  const right = [], wrongType = [], extra = [], missing = [];
  for (const [k, t] of student) { const tt = target.get(k); if (tt === undefined) extra.push(k); else if (tt !== t) wrongType.push(k); else right.push(k); }
  for (const [k] of target) if (!student.has(k)) missing.push(k);
  return {ok: !wrongType.length && !extra.length && !missing.length, right, wrongType, extra, missing};
}

export function sameViews(a, b) {
  return ['front', 'top', 'side'].every((v) => compareUnits(a.norm[v], b.norm[v]).ok);
}

// khối hộp chữ nhật từ khoảng ô (dùng để soạn đề)
export function box(i0, i1, j0, j1, k0, k1) {
  const out = [];
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) out.push([i, j, k]);
  return out;
}
export const without = (cells, rm) => { const R = new Set(rm.map((c) => ckey(...c))); return cells.filter((c) => !R.has(ckey(...c))); };
export const union = (...parts) => { const m = new Map(); for (const p of parts) for (const c of p) m.set(ckey(...c), c); return [...m.values()]; };
