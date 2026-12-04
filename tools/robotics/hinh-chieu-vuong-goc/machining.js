// Xưởng Gia Công Phôi Thép Ảo: bắt đầu từ phôi hộp đặc (L × W × H mm), thực hiện tuần tự các nguyên công cơ khí:
//   - Phay bậc góc trên (trái / phải)
//   - Phay rãnh chữ U mặt trên / rãnh thoát mặt đáy
//   - Vát mép 45° (C × 45°) ở góc trên trái / phải
//   - Khoan lỗ trụ theo trục Z (trước–sau) hoặc trục Y (từ mặt trên xuống: khoan xuyên hoặc khoan lỗ tịt sâu d mm)
// Sinh đồng thời: (1) mô tả khối CSG chuẩn cho projector.js tính tự động 3 hình chiếu + đường tâm, và (2) Mesh 3D cơ khí.
import * as THREE from 'three';
import {hole} from '../kit/shapes.js';

export const DEFAULT_STOCK = {L: 100, W: 60, H: 68};

export const PRESET_JOBS = [
  {
    id: 'phoi-nguyen',
    name: 'Phôi thép hộp đặc',
    stock: {L: 100, W: 60, H: 68},
    ops: [],
  },
  {
    id: 'chi-tiet-khoan-vat',
    name: 'Khối bậc vát + lỗ tịt & lỗ xuyên',
    stock: {L: 100, W: 60, H: 68},
    ops: [
      {k: 'stepL', w: 30, h: 28},
      {k: 'chamferR', c: 18},
      {k: 'slotBot', w: 40, h: 12},
      {k: 'drillZ', x: 16, y: 8, d: 22},
      {k: 'drillY', x: -35, z: 0, d: 16, blind: 24},
    ],
  },
  {
    id: 'ranh-chu-u-kep',
    name: 'Đế rãnh U + 2 lỗ bắt bu lông',
    stock: {L: 100, W: 60, H: 68},
    ops: [
      {k: 'slotTop', w: 36, h: 22},
      {k: 'chamferL', c: 12},
      {k: 'chamferR', c: 12},
      {k: 'drillY', x: -34, z: 0, d: 14, blind: 0},
      {k: 'drillY', x: 34, z: 0, d: 14, blind: 0},
    ],
  },
];

// Nhãn tiếng Việt mô tả từng nguyên công trong bảng quy trình công nghệ
export function opLabel(op) {
  switch (op.k) {
    case 'stepL': return `Phay bậc trái (${op.w} × ${op.h} mm)`;
    case 'stepR': return `Phay bậc phải (${op.w} × ${op.h} mm)`;
    case 'slotTop': return `Phay rãnh U đỉnh (${op.w} × ${op.h} mm)`;
    case 'slotBot': return `Phay rãnh thoát đáy (${op.w} × ${op.h} mm)`;
    case 'chamferL': return `Vát mép trái C${op.c} × 45°`;
    case 'chamferR': return `Vát mép phải C${op.c} × 45°`;
    case 'drillZ': return `Khoan xuyên trước–sau Ø${op.d} tại (${op.x}, ${op.y})`;
    case 'drillY': return op.blind > 0
      ? `Khoan lỗ tịt đứng Ø${op.d} sâu ${op.blind} mm (x=${op.x})`
      : `Khoan lỗ xuyên đứng Ø${op.d} (x=${op.x})`;
    default: return op.k;
  }
}

// Tính biên dạng mặt đứng XY (đa giác ngược chiều kim đồng hồ) sau các nguyên công phay & vát mép
export function buildProfileXY(stock, ops) {
  const hx = stock.L / 2, hy = stock.H / 2;
  const stepL = ops.find((o) => o.k === 'stepL');
  const stepR = ops.find((o) => o.k === 'stepR');
  const slotT = ops.find((o) => o.k === 'slotTop');
  const slotB = ops.find((o) => o.k === 'slotBot');
  const chamL = !stepL ? ops.find((o) => o.k === 'chamferL') : null;
  const chamR = !stepR ? ops.find((o) => o.k === 'chamferR') : null;

  const pts = [];
  // 1. Cạnh đáy (từ trái sang phải, có thể có rãnh thoát đáy ở giữa)
  pts.push([-hx, -hy]);
  if (slotB) {
    const sw = Math.min(hx - 8, slotB.w / 2), sh = Math.min(stock.H - 16, slotB.h);
    pts.push([-sw, -hy], [-sw, -hy + sh], [sw, -hy + sh], [sw, -hy]);
  }
  pts.push([hx, -hy]);

  // 2. Cạnh phải đi lên → bậc phải hoặc vát phải
  if (stepR) {
    const w = Math.min(stock.L * 0.45, stepR.w), h = Math.min(stock.H * 0.65, stepR.h);
    pts.push([hx, hy - h], [hx - w, hy - h], [hx - w, hy]);
  } else if (chamR) {
    const c = Math.min(hx * 0.6, hy * 0.7, chamR.c);
    pts.push([hx, hy - c], [hx - c, hy]);
  } else {
    pts.push([hx, hy]);
  }

  // 3. Cạnh đỉnh đi từ phải sang trái (có thể có rãnh U đỉnh ở giữa)
  if (slotT) {
    const sw = Math.min(hx * 0.45, slotT.w / 2), sh = Math.min(stock.H * 0.55, slotT.h);
    pts.push([sw, hy], [sw, hy - sh], [-sw, hy - sh], [-sw, hy]);
  }

  // 4. Góc trên trái → xuống đáy trái
  if (stepL) {
    const w = Math.min(stock.L * 0.45, stepL.w), h = Math.min(stock.H * 0.65, stepL.h);
    pts.push([-hx + w, hy], [-hx + w, hy - h], [-hx, hy - h]);
  } else if (chamL) {
    const c = Math.min(hx * 0.6, hy * 0.7, chamL.c);
    pts.push([-hx + c, hy], [-hx, hy - c]);
  } else {
    pts.push([-hx, hy]);
  }
  return pts;
}

// Tìm cao độ mặt trên yTop(x) và mặt dưới yBot(x) của phôi tại hoành độ x (để đặt lỗ khoan đứng chính xác)
function surfaceYAtX(stock, ops, x) {
  const hx = stock.L / 2, hy = stock.H / 2;
  let yTop = hy, yBot = -hy;
  const stepL = ops.find((o) => o.k === 'stepL');
  const stepR = ops.find((o) => o.k === 'stepR');
  const slotT = ops.find((o) => o.k === 'slotTop');
  const slotB = ops.find((o) => o.k === 'slotBot');
  if (stepL && x < -hx + stepL.w) yTop = Math.min(yTop, hy - stepL.h);
  if (stepR && x > hx - stepR.w) yTop = Math.min(yTop, hy - stepR.h);
  if (slotT && Math.abs(x) < slotT.w / 2) yTop = Math.min(yTop, hy - slotT.h);
  if (slotB && Math.abs(x) < slotB.w / 2) yBot = Math.max(yBot, -hy + slotB.h);
  return {yTop, yBot};
}

// Xuất đối tượng solid chuẩn cho bộ máy chiếu tự động projector.js
export function buildMachinedSolid(stock, ops) {
  const poly = buildProfileXY(stock, ops);
  const hz = stock.W / 2;
  const sub = [];
  for (const op of ops) {
    if (op.k === 'drillZ') {
      sub.push({k: 'cyl', axis: 'z', c: [op.x, op.y, 0], r: op.d / 2, t: [-hz, hz]});
    } else if (op.k === 'drillY') {
      const {yTop, yBot} = surfaceYAtX(stock, ops, op.x);
      const y0 = op.blind > 0 ? Math.max(yBot + 4, yTop - op.blind) : yBot;
      if (yTop - y0 > 2) sub.push({k: 'cyl', axis: 'y', c: [op.x, 0, op.z || 0], r: op.d / 2, t: [y0, yTop]});
    }
  }
  return {add: [{k: 'prism', poly, z: [-hz, hz]}], sub};
}

// Dựng Mesh 3D cho phôi đã gia công (lỗ theo Z khoét xuyên thật trên Shape; lỗ đứng Y hiển thị lòng ống khoan tối màu sắc nét)
export function buildMachinedMesh3D(stock, ops, solidMat) {
  const grp = new THREE.Group();
  const poly = buildProfileXY(stock, ops);
  const hz = stock.W / 2;
  const sh = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const op of ops) {
    if (op.k === 'drillZ') sh.holes.push(hole(op.x, op.y, op.d / 2, 48));
  }
  const geo = new THREE.ExtrudeGeometry(sh, {depth: stock.W, bevelEnabled: false, curveSegments: 48});
  geo.translate(0, 0, -hz);
  const body = new THREE.Mesh(geo, solidMat);
  body.castShadow = true; body.receiveShadow = true; body.userData.part = 'solid';
  grp.add(body);

  // Hốc lỗ khoan đứng theo trục Y (miệng lỗ + lòng ống khoan sẫm màu kỹ thuật)
  const boreMat = new THREE.MeshStandardMaterial({color: '#475569', roughness: 0.6, metalness: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2});
  const capMat = new THREE.MeshStandardMaterial({color: '#1e293b', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3});
  for (const op of ops) {
    if (op.k !== 'drillY') continue;
    const {yTop, yBot} = surfaceYAtX(stock, ops, op.x);
    const y0 = op.blind > 0 ? Math.max(yBot + 4, yTop - op.blind) : yBot;
    const h = yTop - y0, r = op.d / 2, z = op.z || 0;
    if (h <= 2) continue;
    // Miệng lỗ đen sẫm trên bề mặt phôi (tạo chiều sâu thị giác ngay cả khi không dùng CSG boolean nặng)
    const topDisk = new THREE.Mesh(new THREE.CircleGeometry(r, 40), capMat);
    topDisk.rotation.x = -Math.PI / 2; topDisk.position.set(op.x, yTop + 0.08, z);
    topDisk.userData.noPick = true;
    grp.add(topDisk);
    if (!op.blind) {
      const botDisk = new THREE.Mesh(new THREE.CircleGeometry(r, 40), capMat);
      botDisk.rotation.x = Math.PI / 2; botDisk.position.set(op.x, yBot - 0.08, z);
      botDisk.userData.noPick = true;
      grp.add(botDisk);
    }
    // Thành trụ bên trong (hiện rõ khi bật chế độ Nhìn xuyên!)
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 36, 1, false), boreMat);
    tube.position.set(op.x, (y0 + yTop) / 2, z);
    tube.userData.noPick = true;
    grp.add(tube);
  }
  return grp;
}
