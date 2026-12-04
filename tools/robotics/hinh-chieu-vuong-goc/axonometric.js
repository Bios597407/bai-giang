// Hình chiếu trục đo theo TCVN 7583-2 (Công nghệ 10):
//   1. Hình chiếu trục đo vuông góc đều (Isometric): góc trục 120°–120°–120°, hệ số biến dạng p = q = r = 1.
//   2. Hình chiếu trục đo xiên góc cân (Cabinet): mặt đứng giữ nguyên 90° (p = r = 1), trục chiều rộng nghiêng 45° với hệ số biến dạng q = 0,5!
// Kèm bộ sinh lưới trục đo (isometric / cabinet grid) để học sinh tự tay kẻ hình chiếu trục đo từ 3 hình chiếu vuông góc và máy chấm từng cạnh.
import {insideLocal, apply3, I3} from './projector.js';

const DEG = Math.PI / 180;

// Phép chiếu trục đo biến điểm 3D thế giới (x: phải, y: lên, z: ra trước) sang mặt phẳng giấy 2D (px: phải, py: lên)
// Chú ý: trong SGK Công nghệ, mặt trước của vật hướng về phía trước-trái hoặc trước-phải; đặt:
//   - Isometric (vuông góc đều): trục X sang phải-dưới (-30°), trục Z về trước-trái (-150°), trục Y thẳng đứng (+90°), p = q = r = 1.
//   - Cabinet (xiên góc cân): mặt trước (X, Y) giữ nguyên góc vuông thật (X: 0°, Y: +90°, p = r = 1); trục chiều sâu (−Z đi ra sau-phải +45° ⇒ +Z đi về trước-trái −135°) co ngắn q = 0,5!
export const AXO_MODES = {
  iso: {
    id: 'iso',
    name: 'Vuông góc đều (120° · p = q = r = 1)',
    short: 'Vuông góc đều',
    ex: [Math.cos(-30 * DEG), Math.sin(-30 * DEG)],     // +X: phải-xuống 30°
    ey: [0, 1],                                         // +Y: thẳng đứng lên
    ez: [Math.cos(-150 * DEG), Math.sin(-150 * DEG)],   // +Z (ra trước): trái-xuống 30°
    viewDir: [1, 1, 1].map((v) => v / Math.sqrt(3)),    // hướng nhìn về người quan sát (+X, +Y, +Z)
    rule: 'Ba trục làm với nhau góc 120°; cả ba chiều dài, rộng, cao giữ nguyên tỉ lệ p = q = r = 1.',
  },
  cab: {
    id: 'cab',
    name: 'Xiên góc cân (90°–135° · q = 0,5)',
    short: 'Xiên góc cân (q=0,5)',
    ex: [1, 0],                                                   // +X: ngang phải (p = 1)
    ey: [0, 1],                                                   // +Y: thẳng đứng (r = 1)
    ez: [-0.5 * Math.SQRT1_2, -0.5 * Math.SQRT1_2],               // +Z: xiên trái-dưới 45°, co một nửa (q = 0,5)!
    viewDir: [0.35, 0.35, 1].map((v, _, a) => v / Math.hypot(...a)),
    rule: 'Mặt đứng giữ nguyên hình thật (90°, p = r = 1); các cạnh theo chiều rộng nghiêng 45° và PHẢI CHIA ĐÔI độ dài (q = 0,5).',
  },
};

export function projectAxoPoint(modeKey, p) {
  const m = AXO_MODES[modeKey];
  return [
    p[0] * m.ex[0] + p[1] * m.ey[0] + p[2] * m.ez[0],
    p[0] * m.ex[1] + p[1] * m.ey[1] + p[2] * m.ez[1],
  ];
}

const applyT = (M, p) => [
  M[0][0] * p[0] + M[1][0] * p[1] + M[2][0] * p[2],
  M[0][1] * p[0] + M[1][1] * p[1] + M[2][1] * p[2],
  M[0][2] * p[0] + M[1][2] * p[1] + M[2][2] * p[2],
];

// Tính hình chiếu trục đo 2D (có phân biệt nét thấy 'v' và nét khuất 'h') cho khối CAD hoặc khối ghép
export function computeAxonometric({prep, R = I3, voxAnalysis = null, modeKey = 'iso', includeHidden = false}) {
  const m = AXO_MODES[modeKey];
  const w = m.viewDir;
  const inWorld = prep
    ? (p) => insideLocal(prep.S, applyT(R, p))
    : (p) => {
        if (!voxAnalysis || !voxAnalysis.bb) return false;
        const i = Math.floor(p[0] / 20 + 2.5), j = Math.floor(p[1] / 20 + 2.5), k = Math.floor(p[2] / 20 + 2.5);
        return voxAnalysis.set.has(`${i},${j},${k}`);
      };

  const rawEdges = prep
    ? prep.cands.filter((c) => c.smp.some((s) => s.crease)).map((c) => [apply3(R, c.a), apply3(R, c.b)])
    : (voxAnalysis?.edges3 || []);

  const lines = [];
  for (const [a, b] of rawEdges) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L = Math.hypot(dx, dy, dz);
    if (L < 0.2) continue;
    const n = Math.max(2, Math.ceil(L / 2.5));
    let cur = null, s0 = 0;
    for (let i = 0; i <= n; i++) {
      let tp = null;
      if (i < n) {
        const t = (i + 0.5) / n;
        const p = [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t];
        // dò tia theo hướng nhìn trục đo w
        let hid = false;
        for (let d = 0.8; d < 180; d += 0.9) {
          if (inWorld([p[0] + w[0] * d, p[1] + w[1] * d, p[2] + w[2] * d])) { hid = true; break; }
        }
        tp = hid ? 'h' : 'v';
      }
      if (tp !== cur) {
        if (cur && (cur === 'v' || includeHidden)) {
          const t0 = s0 / n, t1 = i / n;
          const p0 = [a[0] + dx * t0, a[1] + dy * t0, a[2] + dz * t0];
          const p1 = [a[0] + dx * t1, a[1] + dy * t1, a[2] + dz * t1];
          lines.push({t: cur, a: projectAxoPoint(modeKey, p0), b: projectAxoPoint(modeKey, p1)});
        }
        cur = tp; s0 = i;
      }
    }
  }

  // Hộp bao 2D của hình trục đo để căn giữa lên tờ A4
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const l of lines) for (const p of [l.a, l.b]) {
    u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]);
    v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]);
  }
  if (!Number.isFinite(u0)) { u0 = -40; u1 = 40; v0 = -40; v1 = 40; }
  return {lines, bounds: {u0, u1, v0, v1}, mode: m};
}

// ---------------------------------------------------------------- Chấm bài luyện vẽ Hình chiếu trục đo trên lưới nút 3D chiếu phẳng
// Học sinh nối các nút lưới trục đo; với Xiên góc cân (cab), mỗi bước sâu Z trên lưới tương ứng 0,5 ô (nếu vẽ dài gấp đôi là mắc lỗi quên q = 0,5!).
export function buildAxoPracticeTarget(voxAnalysis, modeKey = 'iso') {
  const m = AXO_MODES[modeKey];
  // bước lưới cơ sở: mỗi ô vật thể = 1 đơn vị theo X, Y; còn trên lưới Xiên góc cân, 1 bước chéo = 0,5 ô đơn vị để kiểm tra học sinh lấy 1 nấc (đúng q=0.5) hay 2 nấc (sai q=1)!
  const zStepsPerCell = modeKey === 'cab' ? 1 : 1;
  // thực chất: tạo lưới điểm 2D: với 'iso' là mạng tam giác đều bước S; với 'cab' là mạng ô vuông bước S KÈM điểm giữa đường chéo (0.5*S/sqrt2) hay đơn giản hơn:
  // Trên giấy kẻ ô vuông khi vẽ Xiên góc cân trong SGK VN: 1 cạnh ngang/đứng = 2 ô giấy, còn 1 cạnh xiên 45° (q ≈ 0,5 × √2 ≈ 0,7 → quy ước thực hành đi chéo 1 ô giấy!)
  // Kiểm tra toán học: đường chéo 1 ô vuông có độ dài √2 ≈ 1,414; nếu cạnh ngang dài 2 ô (= 2,0), thì tỉ số chéo / ngang = 1,414 / 2 = 0,707 (hoặc ngang 3 ô, chéo 1 ô = 0,47 ≈ 0,5)!
  // Để chính xác tuyệt đối theo định nghĩa toán học (q = 0,5 đúng), ta đặt mạng nút theo tổ hợp nguyên (ix, iy, iz) nhưng cho phép iz bước 0,5 đơn vị (nửa chiều dài), tức:
  //   1 bước nút chéo = 0,5 đơn vị (đúng q = 0,5 → 1 ô sâu = 1 bước chéo; còn nếu học sinh kéo 2 bước chéo = độ dài bằng cạnh ngang → máy bắt ngay lỗi "Quên hệ số biến dạng q = 0,5"!).
  const gmin = voxAnalysis.gmin, gmax = voxAnalysis.gmax;
  const inV = (p) => {
    const i = Math.floor(p[0] / 20 + 2.5), j = Math.floor(p[1] / 20 + 2.5), k = Math.floor(p[2] / 20 + 2.5);
    return voxAnalysis.set.has(`${i},${j},${k}`);
  };
  const w = m.viewDir;
  // Gom các đoạn đơn vị THẤY của khối ghép trong hệ toạ độ chuẩn hoá (ix, iy, iz) ∈ [0..span]
  const unitEdges = new Set();
  const doubleDepthEdges = new Set(); // tập cạnh nếu học sinh mắc lỗi vẽ chiều sâu gấp đôi (quên chia đôi q = 0,5)!
  const normKey = (p, q) => {
    const a = p.join(','), b = q.join(',');
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  };
  for (const [a3, b3] of voxAnalysis.edges3) {
    const mp = [(a3[0] + b3[0]) / 2, (a3[1] + b3[1]) / 2, (a3[2] + b3[2]) / 2];
    let hid = false;
    for (let d = 1; d < 140; d += 2) if (inV([mp[0] + w[0] * d, mp[1] + w[1] * d, mp[2] + w[2] * d])) { hid = true; break; }
    if (hid) continue; // hình chiếu trục đo quy ước không vẽ nét khuất
    const toG = (p) => [Math.round(p[0] / 20 + 2.5) - gmin[0], Math.round(p[1] / 20 + 2.5) - gmin[1], Math.round(p[2] / 20 + 2.5) - gmin[2]];
    const ga = toG(a3), gb = toG(b3);
    // chia thành từng đoạn dài 1 ô
    const steps = Math.max(Math.abs(gb[0] - ga[0]), Math.abs(gb[1] - ga[1]), Math.abs(gb[2] - ga[2]));
    for (let s = 0; s < steps; s++) {
      const p0 = [ga[0] + ((gb[0] - ga[0]) * s) / steps, ga[1] + ((gb[1] - ga[1]) * s) / steps, ga[2] + ((gb[2] - ga[2]) * s) / steps];
      const p1 = [ga[0] + ((gb[0] - ga[0]) * (s + 1)) / steps, ga[1] + ((gb[1] - ga[1]) * (s + 1)) / steps, ga[2] + ((gb[2] - ga[2]) * (s + 1)) / steps];
      unitEdges.add(normKey(p0, p1));
      if (modeKey === 'cab') {
        doubleDepthEdges.add(normKey([p0[0], p0[1], p0[2] * 2], [p1[0], p1[1], p1[2] * 2]));
      }
    }
  }
  return {unitEdges, doubleDepthEdges};
}
