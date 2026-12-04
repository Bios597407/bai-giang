// Kiểm thử bộ máy chiếu bằng Node: node tools/robotics/chieu-vuong-goc/test_projector.mjs
import {prepare, projectAll, featureEdges, allOrientations, frontScore} from './projector.js';
import {analyze, compareUnits, toUnits} from './voxel.js';
import {CAD, CHALLENGES, SAMPLES} from './models.js';

let fail = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) fail++; };
const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;
// tìm nét có cả hai đầu gần một đường (ngang v=c hoặc đứng u=c) và phủ được khoảng [lo, hi]
const covers = (lines, t, dir, c, lo, hi) => {
  const segs = lines.filter((l) => l.t === t && (dir === 'h' ? near(l.a[1], c) && near(l.b[1], c) : near(l.a[0], c) && near(l.b[0], c)))
    .map((l) => (dir === 'h' ? [Math.min(l.a[0], l.b[0]), Math.max(l.a[0], l.b[0])] : [Math.min(l.a[1], l.b[1]), Math.max(l.a[1], l.b[1])]))
    .sort((a, b) => a[0] - b[0]);
  let x = lo;
  for (const [a, b] of segs) { if (a > x + 0.6) break; x = Math.max(x, b); }
  return x >= hi - 0.6;
};
const anyAt = (lines, t, dir, c, lo, hi) => lines.some((l) => l.t === t && (dir === 'h'
  ? near(l.a[1], c) && near(l.b[1], c) && Math.max(l.a[0], l.b[0]) > lo + 1 && Math.min(l.a[0], l.b[0]) < hi - 1
  : near(l.a[0], c) && near(l.b[0], c) && Math.max(l.a[1], l.b[1]) > lo + 1 && Math.min(l.a[1], l.b[1]) < hi - 1));

const t0 = Date.now();
const P = Object.fromEntries(CAD.map((m) => [m.id, prepare(m.solid)]));
console.log(`prepare 3 mẫu: ${Date.now() - t0} ms`);

// ---- Giá chữ L
{
  const t1 = Date.now();
  const V = projectAll(P['gia-chu-l']);
  console.log(`projectAll giá chữ L: ${Date.now() - t1} ms · nét đứng ${V.front.length}, bằng ${V.top.length}, cạnh ${V.side.length}`);
  // hình chiếu đứng: bao chữ L thấy, hai lỗ khuất
  ok(covers(V.front, 'v', 'h', -11, -17, 45), 'Đứng: mặt trên đế y=−11 từ x=−17 tới 45 là nét thấy');
  ok(covers(V.front, 'h', 'v', 6, -35, -11) && covers(V.front, 'h', 'v', 26, -35, -11), 'Đứng: lỗ đứng Ø20 là 2 nét khuất x=6, x=26');
  ok(covers(V.front, 'h', 'h', 3, -45, -17) && covers(V.front, 'h', 'h', 21, -45, -17), 'Đứng: lỗ ngang Ø18 là 2 nét khuất y=3, y=21');
  // hình chiếu bằng: lỗ đứng thấy thành đường tròn, lỗ ngang khuất
  ok(covers(V.top, 'v', 'v', -17, -30, 30), 'Bằng: mép thành đứng x=−17 là nét thấy');
  ok(V.top.filter((l) => l.t === 'v' && Math.hypot((l.a[0] + l.b[0]) / 2 - 16, (l.a[1] + l.b[1]) / 2) < 10.5 && Math.hypot((l.a[0] + l.b[0]) / 2 - 16, (l.a[1] + l.b[1]) / 2) > 9.5).length > 40, 'Bằng: lỗ đứng hiện đường tròn nét thấy');
  ok(covers(V.top, 'h', 'h', -9, -45, -17) && covers(V.top, 'h', 'h', 9, -45, -17), 'Bằng: lỗ ngang là 2 nét khuất z=±9');
  // hình chiếu cạnh: LỖI CŨ — đường y=−11 không được là nét thấy
  ok(!anyAt(V.side, 'v', 'h', -11, -30, 30), 'Cạnh: KHÔNG có nét thấy ở y=−11 (lỗi vẽ tay của bản cũ)');
  ok(covers(V.side, 'h', 'h', -11, -30, 30), 'Cạnh: cạnh góc trong y=−11 là nét khuất');
  ok(covers(V.side, 'h', 'v', -10, -35, -11) && covers(V.side, 'h', 'v', 10, -35, -11), 'Cạnh: lỗ đứng là 2 nét khuất z=±10');
  ok(covers(V.side, 'v', 'v', -30, -35, 35) && covers(V.side, 'v', 'v', 30, -35, 35), 'Cạnh: đường bao z=±30 là nét thấy');
  ok(V.front.filter((l) => l.t === 'c').length >= 2, 'Có đường tâm cho lỗ');
}
// ---- Gối đỡ
{
  const V = projectAll(P['goi-do']);
  ok(covers(V.front, 'v', 'h', -23, -22, 22), 'Gối đỡ · Đứng: đáy rãnh y=−23 là nét thấy');
  ok(covers(V.top, 'h', 'v', -22, -30, 30) && covers(V.top, 'h', 'v', 22, -30, 30), 'Gối đỡ · Bằng: rãnh đáy là 2 nét khuất x=±22');
  ok(covers(V.top, 'h', 'v', -11, -20, 20) && covers(V.top, 'h', 'v', 11, -20, 20), 'Gối đỡ · Bằng: lỗ Ø22 là 2 nét khuất x=±11');
  ok(covers(V.side, 'h', 'h', -23, -30, 30), 'Gối đỡ · Cạnh: đáy rãnh là nét khuất');
  ok(covers(V.side, 'v', 'h', -7, -30, 30), 'Gối đỡ · Cạnh: mép trên đế y=−7 là nét thấy suốt');
}
// ---- Khối vát
{
  const V = projectAll(P['khoi-vat']);
  ok(V.front.some((l) => l.t === 'v' && Math.abs(l.b[0] - l.a[0]) > 5 && Math.abs(l.b[1] - l.a[1]) > 5), 'Khối vát · Đứng: mặt vát hiện thành nét xiên');
  ok(covers(V.front, 'h', 'h', -18, -48, 48), 'Khối vát · Đứng: trần rãnh đáy y=−18 là nét khuất');
  ok(covers(V.top, 'v', 'v', 12, -30, 30), 'Khối vát · Bằng: đường gãy mặt vát x=12 là nét thấy');
  ok(covers(V.side, 'h', 'h', 14, -30, 30), 'Khối vát · Cạnh: đáy rãnh U y=14 là nét khuất');
  ok(covers(V.side, 'h', 'h', -4, -30, 30), 'Khối vát · Cạnh: chân mặt vát y=−4 là nét khuất');
}
// ---- cạnh 3D: không còn đường nối giả trên mặt trái của giá chữ L
{
  const E = featureEdges(P['gia-chu-l']);
  const seam = E.some(([a, b]) => near(a[0], -45) && near(b[0], -45) && near(a[1], -11) && near(b[1], -11));
  ok(!seam, 'Giá chữ L 3D: không có đường nối giả ở mặt trái (x=−45, y=−11)');
  ok(E.length > 20, `Giá chữ L 3D: ${E.length} cạnh thật`);
}
// ---- 24 tư thế
{
  const O = allOrientations();
  ok(O.length === 24, `Có ${O.length} tư thế xoay 90°`);
  const t2 = Date.now();
  const sc = O.map((R) => frontScore(P['gia-chu-l'], R).score);
  console.log(`chấm 24 tư thế: ${Date.now() - t2} ms · tốt nhất ${Math.max(...sc).toFixed(0)}, kém nhất ${Math.min(...sc).toFixed(0)}`);
}
// ---- khối ghép
{
  const A = analyze([[0, 0, 0], [1, 0, 0], [0, 1, 0]]);
  ok(A.norm.front.size === 8 && [...A.norm.front.values()].every((t) => t === 'v'), `Khối ghép chữ L đứng: 8 đoạn đơn vị, tất cả nét thấy (${A.norm.front.size})`);
  const tun = analyze(CHALLENGES.find((c) => c.id === 'c9').cells);
  ok([...tun.norm.top.values()].filter((t) => t === 'h').length === 6, 'Khối có hầm: hình chiếu bằng có 6 đoạn nét khuất (2 vách × 3 ô)');
  const back = analyze(CHALLENGES.find((c) => c.id === 'c7').cells);
  ok([...back.norm.front.values()].some((t) => t === 'h'), 'Hốc phía sau: hình chiếu đứng có nét khuất');
  // chấm điểm: tự so với chính nó thì đúng; bỏ 1 đoạn thì sai
  const m = tun.norm.top, st = new Map(m);
  ok(compareUnits(st, m).ok, 'Chấm: bài làm đúng được chấp nhận');
  st.delete([...st.keys()][0]);
  ok(!compareUnits(st, m).ok && compareUnits(st, m).missing.length === 1, 'Chấm: thiếu 1 đoạn bị phát hiện');
  ok(toUnits([{u0: 0, v0: 0, u1: 3, v1: 0, t: 'v'}]).size === 3, 'Tách đoạn dài thành đoạn đơn vị');
  for (const c of CHALLENGES) { const a = analyze(c.cells); ok(a.cells.length > 0 && a.gmax.every((x) => x < 5), `Đề ${c.id} (${c.type}): ${a.cells.length} ô, khuất đứng/bằng/cạnh = ${['front', 'top', 'side'].map((v) => [...a.norm[v].values()].filter((t) => t === 'h').length).join('/')}`); }
  for (const s of SAMPLES) { const a = analyze(s.cells); ok(a.gmax.every((x) => x < 5) && a.gmin.every((x) => x >= 0), `Mẫu ${s.id} nằm trong lưới 5×5×5`); }
}
console.log(fail ? `\n${fail} KIỂM THỬ HỎNG` : '\nTẤT CẢ KIỂM THỬ ĐẠT');
process.exit(fail ? 1 : 0);
