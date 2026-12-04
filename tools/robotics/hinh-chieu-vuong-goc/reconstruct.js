// Suy luận ngược vật thể 3D (khối ghép trên lưới) từ bản vẽ 2 hoặc 3 hình chiếu vuông góc:
//   1. Trích miền bóng 2D từ các nét vẽ đơn vị trên từng hình chiếu (flood-fill từ biên ngoài).
//   2. Kiểm tra quy tắc gióng hàng kích thước Dài (L), Rộng (W), Cao (H) giữa các hình chiếu.
//   3. Cắt giao lăng trụ chiếu (Visual Hull) tìm tập ô tối đa V_max.
//   4. Giải ràng buộc nhánh – cận có suy diễn đơn vị (unit propagation trên các tia chiếu + các mặt phân cách có nét vẽ)
//      để tìm các vật thể 3D liên thông khớp chính xác cả nét liền lẫn nét đứt; phát hiện bản vẽ mâu thuẫn hoặc đa nghiệm.
import {analyze, compareUnits, ckey} from './voxel.js';

// Trích miền ô 2D nằm trong đường bao nét vẽ (lưới G × G) và chuẩn hoá về gốc (0, 0)
export function silhouette2D(unitMap, G = 5) {
  if (!unitMap || !unitMap.size) return {empty: true};
  // vách chặn flood-fill: mọi đoạn có vẽ nét thấy ('v')
  const hWall = new Set(), vWall = new Set();
  for (const [k, t] of unitMap) {
    if (t !== 'v') continue;
    const [u0, v0, u1, v1] = k.split(',').map(Number);
    if (v0 === v1) hWall.add(`${Math.min(u0, u1)},${v0}`);
    else vWall.add(`${u0},${Math.min(v0, v1)}`);
  }
  // mở rộng 1 ô biên ngoài [-1..G] để nước tràn quanh toàn bộ hình
  const out = new Set(), q = [[-1, -1]];
  out.add('-1,-1');
  const tryGo = (u, v) => {
    if (u < -1 || u > G || v < -1 || v > G) return;
    const key = `${u},${v}`;
    if (out.has(key)) return;
    out.add(key); q.push([u, v]);
  };
  while (q.length) {
    const [u, v] = q.shift();
    if (!vWall.has(`${u + 1},${v}`)) tryGo(u + 1, v);
    if (!vWall.has(`${u},${v}`)) tryGo(u - 1, v);
    if (!hWall.has(`${u},${v + 1}`)) tryGo(u, v + 1);
    if (!hWall.has(`${u},${v}`)) tryGo(u, v - 1);
  }
  const cells = [];
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (let u = 0; u < G; u++) for (let v = 0; v < G; v++) {
    if (!out.has(`${u},${v}`)) {
      cells.push([u, v]);
      uMin = Math.min(uMin, u); uMax = Math.max(uMax, u);
      vMin = Math.min(vMin, v); vMax = Math.max(vMax, v);
    }
  }
  if (!cells.length) {
    return {empty: false, openLoop: true, cells: [], spanU: 0, spanV: 0, normUnits: new Map(), normOcc: new Set()};
  }
  const normOcc = new Set(cells.map(([u, v]) => `${u - uMin},${v - vMin}`));
  const normUnits = new Map();
  let strayOutside = 0;
  for (const [k, t] of unitMap) {
    const [a, b, c, d] = k.split(',').map(Number);
    const na = a - uMin, nb = b - vMin, nc = c - uMin, nd = d - vMin;
    normUnits.set(`${na},${nb},${nc},${nd}`, t);
    // kiểm tra đoạn có kề ít nhất 1 ô thuộc miền đặc không
    const u0 = Math.min(na, nc), v0 = Math.min(nb, nd);
    const adj = nb === nd
      ? normOcc.has(`${u0},${v0}`) || normOcc.has(`${u0},${v0 - 1}`)
      : normOcc.has(`${u0},${v0}`) || normOcc.has(`${u0 - 1},${v0}`);
    if (!adj) strayOutside++;
  }
  return {
    empty: false, openLoop: false, strayOutside,
    uMin, vMin, spanU: uMax - uMin + 1, spanV: vMax - vMin + 1,
    normOcc, normUnits,
  };
}

// Kiểm tra một tập ô 3D có liên thông 6 mặt (thành một khối vật liền) hay không
function isConnected6(cells) {
  if (cells.length <= 1) return true;
  const set = new Set(cells.map((c) => ckey(...c)));
  const seen = new Set([ckey(...cells[0])]);
  const q = [cells[0]];
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  while (q.length) {
    const [i, j, k] = q.shift();
    for (const [di, dj, dk] of dirs) {
      const key = `${i + di},${j + dj},${k + dk}`;
      if (set.has(key) && !seen.has(key)) { seen.add(key); q.push([i + di, j + dj, k + dk]); }
    }
  }
  return seen.size === cells.length;
}

// Giải suy luận 3D từ {front: Map, top: Map, side: Map} (mỗi Map là tập đoạn đơn vị 'u0,v0,u1,v1' → 'v'|'h')
export function reconstructFromViews(unitViews, {gridSize = 5, maxSolutions = 6, timeoutMs = 180, requireConnected = true} = {}) {
  const S = {
    front: silhouette2D(unitViews.front, gridSize),
    top: silhouette2D(unitViews.top, gridSize),
    side: silhouette2D(unitViews.side, gridSize),
  };
  const active = ['front', 'top', 'side'].filter((v) => !S[v].empty);
  if (active.length < 2) {
    return {status: 'need_more', message: 'Hãy vẽ ít nhất 2 hình chiếu (khép kín đường bao ngoài) để máy suy luận khối 3D.', solutions: []};
  }
  for (const v of active) {
    if (S[v].openLoop) {
      const vn = {front: 'hình chiếu đứng', top: 'hình chiếu bằng', side: 'hình chiếu cạnh'}[v];
      return {status: 'open_loop', view: v, message: `Đường bao trên ${vn} chưa khép kín bằng nét liền đậm, chưa tạo thành miền đặc.`, solutions: []};
    }
    if (S[v].strayOutside > 0) {
      const vn = {front: 'hình chiếu đứng', top: 'hình chiếu bằng', side: 'hình chiếu cạnh'}[v];
      return {status: 'stray', view: v, message: `Trên ${vn} có ${S[v].strayOutside} đoạn nét nằm rời bên ngoài đường bao vật thể.`, solutions: []};
    }
  }

  // Kiểm tra gióng hàng kích thước L, H, W giữa các hình chiếu đã vẽ
  if (!S.front.empty && !S.top.empty && S.front.spanU !== S.top.spanU) {
    return {status: 'conflict_dim', axis: 'L', message: `Mâu thuẫn chiều dài L: hình chiếu đứng rộng ${S.front.spanU} ô nhưng hình chiếu bằng rộng ${S.top.spanU} ô.`, solutions: []};
  }
  if (!S.front.empty && !S.side.empty && S.front.spanV !== S.side.spanV) {
    return {status: 'conflict_dim', axis: 'H', message: `Mâu thuẫn chiều cao H: hình chiếu đứng cao ${S.front.spanV} ô nhưng hình chiếu cạnh cao ${S.side.spanV} ô.`, solutions: []};
  }
  if (!S.top.empty && !S.side.empty && S.top.spanV !== S.side.spanU) {
    return {status: 'conflict_dim', axis: 'W', message: `Mâu thuẫn chiều rộng W: hình chiếu bằng sâu ${S.top.spanV} ô nhưng hình chiếu cạnh rộng ${S.side.spanU} ô.`, solutions: []};
  }

  const L = !S.front.empty ? S.front.spanU : S.top.spanU;
  const H = !S.front.empty ? S.front.spanV : S.side.spanV;
  const W = !S.top.empty ? S.top.spanV : S.side.spanU;

  // Cắt giao lăng trụ chiếu (Visual Hull)
  const hull = [];
  for (let i = 0; i < L; i++) for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) {
    if (!S.front.empty && !S.front.normOcc.has(`${i},${j}`)) continue;
    if (!S.top.empty && !S.top.normOcc.has(`${i},${k}`)) continue;
    if (!S.side.empty && !S.side.normOcc.has(`${k},${j}`)) continue;
    hull.push([i, j, k]);
  }
  if (!hull.length) {
    return {status: 'conflict_hull', message: 'Ba miền bóng chiếu không có phần giao 3D chung.', solutions: []};
  }

  // Mọi ô của mỗi bóng 2D phải có ít nhất 1 ô trong hull chiếu vào
  const rays = []; // mỗi phần tử là danh sách chỉ số trong hull thuộc cùng 1 tia chiếu bắt buộc có ≥ 1 ô đặc
  const idxOf = new Map(hull.map((c, idx) => [ckey(...c), idx]));
  const addRays = (view, occ, makeCells) => {
    if (S[view].empty) return;
    for (const uv of occ) {
      const [u, v] = uv.split(',').map(Number);
      const idxs = makeCells(u, v).map((c) => idxOf.get(ckey(...c))).filter((x) => x !== undefined);
      if (!idxs.length) {
        const vn = {front: 'hình chiếu đứng', top: 'hình chiếu bằng', side: 'hình chiếu cạnh'}[view];
        rays.missing = `Mâu thuẫn miền chiếu: ô (${u + 1}, ${v + 1}) trên ${vn} bị rỗng hoàn toàn khi đối chiếu sang hình chiếu kia.`;
        return;
      }
      rays.push(idxs);
    }
  };
  addRays('front', S.front.normOcc || [], (i, j) => Array.from({length: W}, (_, k) => [i, j, k]));
  if (rays.missing) return {status: 'conflict_hull', message: rays.missing, solutions: []};
  addRays('top', S.top.normOcc || [], (i, k) => Array.from({length: H}, (_, j) => [i, j, k]));
  if (rays.missing) return {status: 'conflict_hull', message: rays.missing, solutions: []};
  addRays('side', S.side.normOcc || [], (k, j) => Array.from({length: L}, (_, i) => [i, j, k]));
  if (rays.missing) return {status: 'conflict_hull', message: rays.missing, solutions: []};

  const matchesTarget = (cells) => {
    if (requireConnected && !isConnected6(cells)) return false;
    const A = analyze(cells);
    if (!A.bb) return false;
    for (const v of active) {
      if (!compareUnits(A.norm[v], S[v].normUnits).ok) return false;
    }
    return true;
  };

  // Suy diễn ràng buộc trực tiếp:
  // 1) Nếu tại vách giữa hai cột lân cận KHÔNG có bất kỳ nét nào (cả 'v' lẫn 'h') trên hình chiếu đó,
  //    thì ở MỌI độ sâu dọc tia chiếu, hai ô kề nhau phải CÙNG trạng thái (cùng đặc hoặc cùng rỗng)!
  //    (Vì nếu một bên đặc, một bên rỗng sẽ lập tức sinh ra cạnh crease → phải hiện thành nét 'v' hoặc 'h'!)
  //    Ràng buộc tương đương (DSU / Union-Find) này thu gọn bài toán 64 ô xuống chỉ còn vài thành phần tự do!
  const parent = hull.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const unite = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };

  let forcedZero = new Set(); // ô buộc phải rỗng (do kề ô ngoài hull qua vách không có nét!)
  const applyNoEdgeConstraint = (view, uSpan, vSpan, depthSpan, getCell) => {
    if (S[view].empty) return;
    const U = S[view].normUnits;
    // vách đứng giữa (u-1, v) và (u, v): đoạn đơn vị là (u, v, u, v+1)
    for (let u = 0; u <= uSpan; u++) for (let v = 0; v < vSpan; v++) {
      if (U.has(`${u},${v},${u},${v + 1}`)) continue; // có nét → cho phép đổi trạng thái
      for (let d = 0; d < depthSpan; d++) {
        const i1 = idxOf.get(ckey(...getCell(u - 1, v, d)));
        const i2 = idxOf.get(ckey(...getCell(u, v, d)));
        if (i1 !== undefined && i2 !== undefined) unite(i1, i2);
        else if (i1 !== undefined) forcedZero.add(i1);
        else if (i2 !== undefined) forcedZero.add(i2);
      }
    }
    // vách ngang giữa (u, v-1) và (u, v): đoạn đơn vị là (u, v, u+1, v)
    for (let u = 0; u < uSpan; u++) for (let v = 0; v <= vSpan; v++) {
      if (U.has(`${u},${v},${u + 1},${v}`)) continue;
      for (let d = 0; d < depthSpan; d++) {
        const i1 = idxOf.get(ckey(...getCell(u, v - 1, d)));
        const i2 = idxOf.get(ckey(...getCell(u, v, d)));
        if (i1 !== undefined && i2 !== undefined) unite(i1, i2);
        else if (i1 !== undefined) forcedZero.add(i1);
        else if (i2 !== undefined) forcedZero.add(i2);
      }
    }
  };
  applyNoEdgeConstraint('front', L, H, W, (i, j, k) => [i, j, k]);
  applyNoEdgeConstraint('top', L, W, H, (i, k, j) => [i, j, k]);
  applyNoEdgeConstraint('side', W, H, L, (k, j, i) => [i, j, k]);

  // Gom các ô theo lớp tương đương DSU
  const compMap = new Map();
  for (let i = 0; i < hull.length; i++) {
    const r = find(i);
    if (!compMap.has(r)) compMap.set(r, []);
    compMap.get(r).push(i);
  }
  const comps = [...compMap.values()];
  const compOf = new Int32Array(hull.length);
  comps.forEach((arr, ci) => arr.forEach((idx) => { compOf[idx] = ci; }));
  const state = new Int8Array(comps.length).fill(-1); // -1 chưa biết, 0 rỗng, 1 đặc
  for (const z of forcedZero) state[compOf[z]] = 0;

  // Lan truyền đơn vị trên các tia (mỗi tia phải có ít nhất 1 thành phần = 1)
  const rayComps = rays.map((idxs) => [...new Set(idxs.map((x) => compOf[x]))]);
  const propagate = (st) => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const rc of rayComps) {
        let ones = 0, unk = -1, nUnk = 0;
        for (const c of rc) {
          if (st[c] === 1) { ones++; break; }
          if (st[c] === -1) { unk = c; nUnk++; }
        }
        if (ones > 0) continue;
        if (nUnk === 0) return false; // tia bị rỗng hoàn toàn → mâu thuẫn!
        if (nUnk === 1) { st[unk] = 1; changed = true; }
      }
    }
    return true;
  };

  const solutions = [];
  const tStart = Date.now();
  let timedOut = false;

  if (propagate(state)) {
    const free = [];
    for (let c = 0; c < comps.length; c++) if (state[c] === -1) free.push(c);
    // ưu tiên thành phần lớn hơn trước, thử 1 (đặc) trước 0 (rỗng)
    free.sort((a, b) => comps[b].length - comps[a].length);

    const dfs = (pos, st) => {
      if (solutions.length >= maxSolutions) return;
      if (Date.now() - tStart > timeoutMs) { timedOut = true; return; }
      while (pos < free.length && st[free[pos]] !== -1) pos++;
      if (pos >= free.length) {
        const chosen = [];
        for (let c = 0; c < comps.length; c++) if (st[c] === 1) for (const idx of comps[c]) chosen.push(hull[idx]);
        if (chosen.length && matchesTarget(chosen)) solutions.push(chosen);
        return;
      }
      const c = free[pos];
      for (const val of [1, 0]) {
        const next = st.slice();
        next[c] = val;
        if (propagate(next)) dfs(pos + 1, next);
        if (solutions.length >= maxSolutions || timedOut) return;
      }
    };
    dfs(0, state);
  }

  // Dịch các nghiệm vào giữa bàn lưới 5×5×5 để hiển thị đẹp
  const ox = Math.floor((gridSize - L) / 2), oz = Math.floor((gridSize - W) / 2);
  const centerSol = (cells) => cells.map(([i, j, k]) => [i + ox, j, k + oz]);

  if (!solutions.length) {
    return {
      status: 'conflict_lines',
      hull: centerSol(hull),
      message: 'Không có vật thể 3D liền khối nào thoả mãn đồng thời các nét liền và nét đứt đã vẽ. Đang hiện khối bao giao tối đa để đối chiếu.',
      solutions: [],
    };
  }
  const centered = solutions.map(centerSol);
  if (centered.length === 1) {
    return {
      status: 'unique',
      message: `Xác định duy nhất 1 vật thể (${centered[0].length} khối, kích thước ${L} × ${W} × ${H} ô).`,
      solutions: centered,
    };
  }
  return {
    status: 'ambiguous',
    message: `Bản vẽ mơ hồ: có ít nhất ${centered.length} vật thể 3D khác nhau cùng khớp các hình chiếu này! Bấm từng nghiệm để so sánh.`,
    solutions: centered,
  };
}
