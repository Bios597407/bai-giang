// Dao cắt ảo · Hình cắt & Mặt cắt theo TCVN 7583-1 / ISO 128:
// Tính trực tiếp thiết diện mặt cắt, đường gạch gạch 45° kim loại và hình cắt sau mặt phẳng cắt
// theo thời gian thực (< 5 ms / khung) cho cả khối CAD (có lỗ tròn, mặt vát) lẫn khối lập phương ghép.
import {insideLocal, VIEW, apply3} from './projector.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const applyT = (M, p) => [
  M[0][0] * p[0] + M[1][0] * p[1] + M[2][0] * p[2],
  M[0][1] * p[0] + M[1][1] * p[1] + M[2][1] * p[2],
  M[0][2] * p[0] + M[1][2] * p[1] + M[2][2] * p[2],
];

// Cấu hình 3 loại mặt phẳng cắt chuẩn:
//   front (A–A): cắt song song P1 tại z = pos, bỏ phần phía trước (z > pos), chiếu lên P1; nét cắt vẽ trên P2 (top)
//   top   (B–B): cắt song song P2 tại y = pos, bỏ phần phía trên  (y > pos), chiếu lên P2; nét cắt vẽ trên P1 (front)
//   side  (C–C): cắt song song P3 tại x = pos, bỏ phần bên trái   (x < pos), chiếu lên P3; nét cắt vẽ trên P1 (front)
export const CUT_DEF = {
  front: {code: 'A', label: 'Cắt đứng A–A', targetView: 'front', markView: 'top', axis: 2, keepSign: -1},
  top:   {code: 'B', label: 'Cắt bằng B–B', targetView: 'top',   markView: 'front', axis: 1, keepSign: -1},
  side:  {code: 'C', label: 'Cắt cạnh C–C', targetView: 'side',  markView: 'front', axis: 0, keepSign: +1},
};

// Tạo điểm 3D từ toạ độ mặt phẳng chiếu (u, v) và toạ độ dọc trục tia wCoord
function makeWorldPt(viewKey, u, v, wCoord) {
  if (viewKey === 'front') return [u, v, wCoord];
  if (viewKey === 'top') return [u, wCoord, v];
  return [-wCoord, v, u]; // side: w = [-1,0,0] ⇒ dot(p, w) = -x ⇒ x = -wCoord, u = z, v = y
}

// Tính thiết diện mặt cắt (đường bao mặt cắt + gạch gạch 45°) tại toạ độ trục pos (mm, hệ thế giới)
// inWorld(p): hàm kiểm tra điểm p = [x,y,z] (mm) có nằm trong phần đặc của vật hay không
export function computeCrossSection(inWorld, bbox, planeKey, pos, hatchStep = 4.0) {
  const def = CUT_DEF[planeKey];
  const {U, V} = VIEW[planeKey];
  const wCoord = planeKey === 'side' ? -pos : pos; // giá trị dot(p, w) trên mặt phẳng cắt

  const uMin = planeKey === 'side' ? bbox.min[2] : bbox.min[0];
  const uMax = planeKey === 'side' ? bbox.max[2] : bbox.max[0];
  const vMin = planeKey === 'top' ? bbox.min[2] : bbox.min[1];
  const vMax = planeKey === 'top' ? bbox.max[2] : bbox.max[1];

  // 1. Sinh đường gạch nghiêng 45° (u - v = const) bằng cách quét dọc từng đường chéo
  const hatch2D = [], hatch3D = [];
  const cMin = uMin - vMax - 1, cMax = uMax - vMin + 1;
  const ds = 0.4; // bước dò dọc tia chéo (mm)
  for (let c = Math.ceil(cMin / hatchStep) * hatchStep; c <= cMax; c += hatchStep) {
    const t0 = Math.max(vMin - 0.5, uMin - c - 0.5);
    const t1 = Math.min(vMax + 0.5, uMax - c + 0.5);
    let inside = false, s0 = 0;
    for (let v = t0; v <= t1 + ds * 0.5; v += ds) {
      const u = v + c;
      const p = makeWorldPt(planeKey, u, v, wCoord);
      const on = v <= t1 && inWorld(p);
      if (on && !inside) { inside = true; s0 = v; }
      else if (!on && inside) {
        inside = false;
        const vEnd = v - ds * 0.5, vBeg = s0 - ds * 0.5;
        if (vEnd - vBeg > 0.35) {
          const a2 = [vBeg + c, vBeg], b2 = [vEnd + c, vEnd];
          hatch2D.push({t: 'x', a: a2, b: b2});
          hatch3D.push([makeWorldPt(planeKey, a2[0], a2[1], wCoord), makeWorldPt(planeKey, b2[0], b2[1], wCoord)]);
        }
      }
    }
  }

  // 2. Trích đường bao chính xác của thiết diện bằng Marching Squares mịn (bước 1 mm)
  const step = 1.0;
  const nu = Math.ceil((uMax - uMin + 4) / step), nv = Math.ceil((vMax - vMin + 4) / step);
  const ou = uMin - 2, ov = vMin - 2;
  const grid = new Uint8Array((nu + 1) * (nv + 1));
  for (let j = 0; j <= nv; j++) {
    const v = ov + j * step;
    for (let i = 0; i <= nu; i++) {
      const u = ou + i * step;
      grid[j * (nu + 1) + i] = inWorld(makeWorldPt(planeKey, u, v, wCoord)) ? 1 : 0;
    }
  }
  // Nội suy nhị phân dọc cạnh lưới đổi dấu để biên tròn của lỗ trụ trơn mượt (sai số < 0.03 mm)
  const refine = (u1, v1, u2, v2, on1) => {
    let ax = u1, ay = v1, bx = u2, by = v2;
    for (let k = 0; k < 5; k++) {
      const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
      if ((inWorld(makeWorldPt(planeKey, mx, my, wCoord)) ? 1 : 0) === on1) { ax = mx; ay = my; }
      else { bx = mx; by = my; }
    }
    return [(ax + bx) * 0.5, (ay + by) * 0.5];
  };

  const rawSegs = [];
  for (let j = 0; j < nv; j++) {
    const v0 = ov + j * step, v1 = v0 + step;
    for (let i = 0; i < nu; i++) {
      const u0 = ou + i * step, u1 = u0 + step;
      const b0 = grid[j * (nu + 1) + i], b1 = grid[j * (nu + 1) + i + 1];
      const b2 = grid[(j + 1) * (nu + 1) + i + 1], b3 = grid[(j + 1) * (nu + 1) + i];
      const mask = b0 | (b1 << 1) | (b2 << 2) | (b3 << 3);
      if (mask === 0 || mask === 15) continue;
      const eB = (b0 !== b1) ? refine(u0, v0, u1, v0, b0) : null;
      const eR = (b1 !== b2) ? refine(u1, v0, u1, v1, b1) : null;
      const eT = (b3 !== b2) ? refine(u0, v1, u1, v1, b3) : null;
      const eL = (b0 !== b3) ? refine(u0, v0, u0, v1, b0) : null;
      const addS = (p, q) => p && q && rawSegs.push([p, q]);
      switch (mask) {
        case 1: case 14: addS(eL, eB); break;
        case 2: case 13: addS(eB, eR); break;
        case 3: case 12: addS(eL, eR); break;
        case 4: case 11: addS(eR, eT); break;
        case 5: addS(eL, eT); addS(eB, eR); break;
        case 6: case 9: addS(eB, eT); break;
        case 7: case 8: addS(eL, eT); break;
        case 10: addS(eL, eB); addS(eR, eT); break;
      }
    }
  }
  const contour2D = rawSegs.map(([a, b]) => ({t: 'v', a, b}));
  const contour3D = rawSegs.map(([a, b]) => [makeWorldPt(planeKey, a[0], a[1], wCoord), makeWorldPt(planeKey, b[0], b[1], wCoord)]);
  return {hatch2D, hatch3D, contour2D, contour3D, hasHit: hatch2D.length > 0 || contour2D.length > 0};
}

// Tính Hình cắt hoàn chỉnh (gồm cả các cạnh thấy phía sau mặt phẳng cắt + đường bao mặt cắt + gạch 45°)
export function computeSectionResult({prep, R, voxAnalysis, baseViews, bbox, planeKey, pos, mode = 'full', showHiddenAfter = false}) {
  const def = CUT_DEF[planeKey];
  const ax = def.axis, keepSign = def.keepSign;
  // điểm p nằm trong phần GIỮ LẠI (phía sau mặt phẳng cắt) nếu (p[ax] - pos) * keepSign >= -1e-4
  const inKeptHalf = (p) => (p[ax] - pos) * keepSign >= -1e-3;

  const inSolid = prep
    ? (p) => insideLocal(prep.S, applyT(R, p))
    : (p) => {
        if (!voxAnalysis || !voxAnalysis.bb) return false;
        // tra trực tiếp ô voxel chứa điểm p
        const i = Math.floor(p[0] / 20 + 2.5), j = Math.floor(p[1] / 20 + 2.5), k = Math.floor(p[2] / 20 + 2.5);
        return voxAnalysis.set.has(`${i},${j},${k}`);
      };

  const sec = computeCrossSection(inSolid, bbox, planeKey, pos);

  // Nếu chế độ 'only' (chỉ Mặt cắt rời): chỉ vẽ đường bao thiết diện + gạch 45°, bỏ toàn bộ cạnh phía sau
  let targetLines = [...sec.contour2D];
  if (mode === 'full') {
    const {w, U, V} = VIEW[planeKey];
    const P2 = (p) => [dot(p, U), dot(p, V)];
    const wCut = planeKey === 'side' ? -pos : pos; // giới hạn dò tia dừng ngay tại mặt phẳng cắt!
    const hiddenBehind = (q0) => {
      for (let t = 0.35; ; t += 0.45) {
        const q = add(q0, mul(w, t));
        if (dot(q, w) > wCut - 0.15) return false; // ra tới mặt phẳng cắt mà không bị chắn → THẤY!
        if (inSolid(q)) return true;
      }
    };

    // Chiếu các cạnh thuộc phần giữ lại phía sau mặt phẳng cắt
    const sourceLines = baseViews[planeKey] || [];
    for (const l of sourceLines) {
      if (l.t === 'c') { targetLines.push(l); continue; }
      if (!l.p3) {
        // với voxel, dùng các cạnh 3D của voxel nằm sau mặt phẳng cắt
        continue;
      }
      const [a3, b3] = l.p3;
      const ka = (a3[ax] - pos) * keepSign, kb = (b3[ax] - pos) * keepSign;
      if (ka < -0.05 && kb < -0.05) continue; // toàn bộ cạnh nằm ở phần đã cắt bỏ
      let p0 = a3, p1 = b3;
      if (ka < 0 || kb < 0) {
        const t = ka / (ka - kb);
        const mid = [a3[0] + (b3[0] - a3[0]) * t, a3[1] + (b3[1] - a3[1]) * t, a3[2] + (b3[2] - a3[2]) * t];
        if (ka < 0) p0 = mid; else p1 = mid;
      }
      const mp = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5];
      const hid = hiddenBehind(add(mp, mul(w, 0.25)));
      if (hid && !showHiddenAfter) continue;
      targetLines.push({t: hid ? 'h' : 'v', a: P2(p0), b: P2(p1), p3: [p0, p1]});
    }

    // Với mô hình khối ghép (edges3 không gắn sẵn p3 vào baseViews)
    if (!prep && voxAnalysis) {
      for (const [a3, b3] of voxAnalysis.edges3) {
        const d = [b3[0] - a3[0], b3[1] - a3[1], b3[2] - a3[2]];
        const len = Math.hypot(...d);
        if (len < 1e-4 || Math.abs(dot(d, w) / len) > 0.995) continue;
        const ka = (a3[ax] - pos) * keepSign, kb = (b3[ax] - pos) * keepSign;
        if (ka < -0.05 && kb < -0.05) continue;
        let p0 = a3, p1 = b3;
        if (ka < 0 || kb < 0) {
          const t = ka / (ka - kb);
          const mid = [a3[0] + d[0] * t, a3[1] + d[1] * t, a3[2] + d[2] * t];
          if (ka < 0) p0 = mid; else p1 = mid;
        }
        const mp = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5];
        const hid = hiddenBehind(add(mp, mul(w, 0.35)));
        if (hid && !showHiddenAfter) continue;
        targetLines.push({t: hid ? 'h' : 'v', a: P2(p0), b: P2(p1)});
      }
    }
  }

  // Thông tin nét cắt A–A (vị trí và hướng mũi tên) trên hình chiếu liên quan
  let cutMark = null;
  if (planeKey === 'front') {
    // vẽ nét cắt ngang z = pos trên Hình chiếu bằng (top: u=x, v=z), mũi tên chỉ lên trên (-z, hướng nhìn A)
    cutMark = {view: 'top', code: 'A', a: [bbox.min[0] - 8, pos], b: [bbox.max[0] + 8, pos], arrowDir: [0, -1]};
  } else if (planeKey === 'top') {
    // vẽ nét cắt ngang y = pos trên Hình chiếu đứng (front: u=x, v=y), mũi tên chỉ xuống dưới (-y, hướng nhìn B)
    cutMark = {view: 'front', code: 'B', a: [bbox.min[0] - 8, pos], b: [bbox.max[0] + 8, pos], arrowDir: [0, -1]};
  } else {
    // vẽ nét cắt đứng x = pos trên Hình chiếu đứng (front: u=x, v=y), mũi tên chỉ sang phải (+x, hướng nhìn C)
    cutMark = {view: 'front', code: 'C', a: [pos, bbox.min[1] - 8], b: [pos, bbox.max[1] + 8], arrowDir: [1, 0]};
  }

  const views = {...baseViews, [planeKey]: targetLines};
  return {
    views,
    hatch: {[planeKey]: sec.hatch2D},
    hatch3D: sec.hatch3D,
    contour3D: sec.contour3D,
    cutMark,
    hasHit: sec.hasHit,
    title: `${mode === 'only' ? 'Mặt cắt' : 'Hình cắt'} ${def.code}–${def.code}`,
  };
}
