// Công cụ Giáo viên tạo đề trong 1 phút + Xuất Phiếu bài tập A4 / Đáp án in PDF + Mã QR SVG tự sinh 100% offline.
// Mã hoá đề bài: nén tập ô 5×5×5 (125 bit = 16 byte) thành chuỗi base64url 22 ký tự trong tham số ?de=...
import {N, UNIT, analyze} from './voxel.js';
import {reconstructFromViews} from './reconstruct.js';

// ---------------------------------------------------------------- Mã hoá / giải mã tập khối 5×5×5 thành chuỗi ngắn trên URL
export function encodeCells(cells, meta = {t: 'draw', m: 'top'}) {
  const bytes = new Uint8Array(17);
  bytes[0] = (meta.t === 'build' ? 1 : meta.t === 'error' ? 2 : 0) | ((meta.m === 'front' ? 0 : meta.m === 'top' ? 1 : 2) << 2);
  for (const [i, j, k] of cells) {
    if (i < 0 || i >= N || j < 0 || j >= N || k < 0 || k >= N) continue;
    const bit = i + j * N + k * N * N;
    bytes[1 + (bit >> 3)] |= 1 << (bit & 7);
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCells(code) {
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    if (bin.length < 17) return null;
    const h = bin.charCodeAt(0);
    const type = ['draw', 'build', 'error'][h & 3] || 'draw';
    const miss = ['front', 'top', 'side'][(h >> 2) & 3] || 'top';
    const cells = [];
    for (let bit = 0; bit < 125; bit++) {
      if ((bin.charCodeAt(1 + (bit >> 3)) >> (bit & 7)) & 1) {
        const i = bit % N, j = Math.floor(bit / N) % N, k = Math.floor(bit / (N * N));
        cells.push([i, j, k]);
      }
    }
    return cells.length ? {type, miss, cells} : null;
  } catch (e) {
    return null;
  }
}

// Kiểm định chất lượng đề trước khi in: kiểm tra có duy nhất 1 nghiệm 3D từ 3 hình chiếu hay không
export function auditProblem(cells) {
  if (!cells || !cells.length) return {ok: false, msg: 'Chưa có khối nào trong đề.'};
  const A = analyze(cells);
  const res = reconstructFromViews(A.unit, {maxSolutions: 4});
  const hidCount = ['front', 'top', 'side'].reduce((s, v) => s + [...A.norm[v].values()].filter((t) => t === 'h').length, 0);
  return {
    ok: res.status === 'unique',
    status: res.status,
    solCount: res.solutions.length,
    hidCount,
    dims: [A.gmax[0] - A.gmin[0] + 1, A.gmax[2] - A.gmin[2] + 1, A.gmax[1] - A.gmin[1] + 1].map((n) => n * UNIT),
    msg: res.status === 'unique'
      ? `Đề chuẩn: xác định duy nhất 1 vật thể (${cells.length} khối · ${hidCount} đoạn nét khuất).`
      : `Lưu ý: 3 hình chiếu này khớp với ${res.solutions.length} vật thể khác nhau (đề đa nghiệm).`,
  };
}

// ---------------------------------------------------------------- Bộ sinh mã QR SVG độc lập (Version 2–4, mức sửa lỗi L, Byte mode, hoàn toàn offline)
function gfMul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x11d;
    b >>= 1;
  }
  return p;
}
function rsRemainder(data, ecLen) {
  let gen = [1];
  let root = 1;
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], root);
    }
    gen = next;
    root = gfMul(root, 2);
  }
  const rem = new Array(ecLen).fill(0);
  for (const byte of data) {
    const f = byte ^ rem.shift();
    rem.push(0);
    for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], f);
  }
  return rem;
}

// Bảng thông số QR mức L (1 khối duy nhất cho V1..V5: tổng dung lượng lên tới 106 ký tự URL!)
const QR_VER = [
  null,
  {v: 1, size: 21, dataBytes: 19, ecBytes: 7, align: []},
  {v: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18]},
  {v: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22]},
  {v: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26]},
  {v: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30]},
];

export function makeQRSvg(text, boxMm = 24) {
  const bytes = [...new TextEncoder().encode(text)];
  const spec = QR_VER.find((s) => s && bytes.length + 2 <= s.dataBytes);
  if (!spec) return ''; // URL quá dài: bỏ qua QR
  const {size, dataBytes, ecBytes, align} = spec;

  // Đóng gói bit: mode 0100 (4 bit) + độ dài (8 bit) + dữ liệu + terminator
  const bits = [];
  const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < dataBytes * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0; for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    codewords.push(b);
  }
  const pad = [0xec, 0x11];
  let pi = 0;
  while (codewords.length < dataBytes) codewords.push(pad[pi++ % 2]);
  const full = [...codewords, ...rsRemainder(codewords, ecBytes)];

  const mat = Array.from({length: size}, () => new Int8Array(size));
  const used = Array.from({length: size}, () => new Uint8Array(size));
  const setMod = (r, c, v) => { if (r >= 0 && r < size && c >= 0 && c < size) { mat[r][c] = v ? 1 : 0; used[r][c] = 1; } };

  const finder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
      const in7 = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const dark = in7 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
      setMod(r0 + dr, c0 + dc, dark);
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) { setMod(6, i, i % 2 === 0); setMod(i, 6, i % 2 === 0); }
  for (const r of align) for (const c of align) {
    if (used[r][c]) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      setMod(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }
  }
  setMod(size - 8, 8, 1);
  // dành vùng thông tin định dạng
  for (let i = 0; i < 9; i++) { if (i !== 6) { used[8][i] = 1; used[i][8] = 1; } }
  for (let i = 0; i < 8; i++) { used[8][size - 1 - i] = 1; used[size - 1 - i][8] = 1; }

  // Đổ dữ liệu zigzag + mặt nạ 0 ((r + c) % 2 === 0)
  const stream = [];
  for (const b of full) for (let i = 7; i >= 0; i--) stream.push((b >> i) & 1);
  let si = 0, up = true;
  for (let c = size - 1; c >= 1; c -= 2) {
    if (c === 6) c--;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const cc = c + dc;
        if (used[r][cc]) continue;
        const bit = si < stream.length ? stream[si++] : 0;
        mat[r][cc] = bit ^ ((r + cc) % 2 === 0 ? 1 : 0);
      }
    }
    up = !up;
  }
  // Thông tin định dạng cho mức L (01) + mặt nạ 000 → chuỗi 15 bit đã nhân BCH & XOR 0x5412 = 0x77c4
  const fmt = 0x77c4;
  const fBits = Array.from({length: 15}, (_, i) => (fmt >> i) & 1);
  const fPos1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  fPos1.forEach(([r, c], i) => { mat[r][c] = fBits[14 - i]; });
  for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = fBits[14 - i];
  for (let i = 7; i < 15; i++) mat[8][size - 15 + i] = fBits[14 - i];

  let path = '';
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mat[r][c]) path += `M${c + 2} ${r + 2}h1v1h-1z`;
  return `<svg viewBox="0 0 ${size + 4} ${size + 4}" width="${boxMm}mm" height="${boxMm}mm" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

// ---------------------------------------------------------------- Xuất cửa sổ In / Lưu PDF A4 chuẩn TCVN (Phiếu học sinh + Đáp án giáo viên)
function renderWorksheetSVG({A, title, school, cls, taskType, missView, isAnswer, qrSvg}) {
  const bb = A.bb;
  const L = bb.max[0] - bb.min[0], H = bb.max[1] - bb.min[1], W = bb.max[2] - bb.min[2];
  const g = 22;
  let s = 1;
  if ((L + W) * 1.5 + g <= 228 && (H + W) * 1.5 + g <= 142) s = 1.5;
  else if ((L + W) + g > 236 || (H + W) + g > 148) s = 0.5;
  const cw = (L + W) * s + g, ch = (H + W) * s + g;
  const fx0 = 26 + (240 - cw) / 2, fy0 = 18 + (146 - ch) / 2;
  const ty0 = fy0 + H * s + g, sx0 = fx0 + L * s + g;
  const [xmin, ymin, zmin] = bb.min, ymax = bb.max[1];
  const map = {
    front: (u, v) => [fx0 + (u - xmin) * s, fy0 + (ymax - v) * s],
    top:   (u, v) => [fx0 + (u - xmin) * s, ty0 + (v - zmin) * s],
    side:  (u, v) => [sx0 + (u - zmin) * s, fy0 + (ymax - v) * s],
  };
  const gmin = {front: [xmin, ymin], top: [xmin, zmin], side: [zmin, ymin]};
  const gridPt = (v, gu, gv) => map[v](gmin[v][0] + gu * UNIT, gmin[v][1] + gv * UNIT);
  const span = (a) => A.gmax[a] - A.gmin[a] + 1;
  const gs = {front: [span(0), span(1)], top: [span(0), span(2)], side: [span(2), span(1)]};

  let body = `<rect x="0" y="0" width="297" height="210" fill="#fff"/>`;
  // khung bản vẽ A4 chuẩn TCVN (lề trái 20 mm đóng tập, 3 lề còn lại 5 mm)
  body += `<rect x="20" y="5" width="272" height="200" fill="none" stroke="#000" stroke-width="0.7"/>`;
  const prompt = isAnswer
    ? `ĐÁP ÁN GIÁO VIÊN · ${title} (Kích thước bao: ${L} × ${W} × ${H} mm, mỗi ô lưới = 20 mm)`
    : taskType === 'draw'
      ? `ĐỀ BÀI: Cho hai hình chiếu vuông góc. Hãy vẽ hình chiếu thứ ba lên lưới chấm đúng chuẩn TCVN (mỗi ô = 20 mm).`
      : `ĐỀ BÀI: Đọc ba hình chiếu vuông góc dưới đây, xác định kích thước và phác thảo hình dạng vật thể 3D.`;
  body += `<text x="25" y="12.5" font-size="3.7" font-weight="700" font-family="Be Vietnam Pro,Arial,sans-serif" fill="#000">${prompt}</text>`;

  // Đường gióng 45° mảnh
  body += `<line x1="${sx0 - 5}" y1="${ty0 - 5}" x2="${sx0 + W * s + 6}" y2="${ty0 + W * s + 6}" stroke="#666" stroke-width="0.25" stroke-dasharray="3 1.5"/>`;

  const vLabels = {front: 'Hình chiếu đứng', top: 'Hình chiếu bằng', side: 'Hình chiếu cạnh'};
  for (const v of ['front', 'top', 'side']) {
    const hideThis = !isAnswer && taskType === 'draw' && v === missView;
    const [nu, nv] = gs[v];
    // vẽ lưới chấm mảnh để học sinh gióng và vẽ bằng bút chì/thước
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
      const [px, py] = gridPt(v, a, b);
      body += `<circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="${hideThis ? 0.55 : 0.25}" fill="${hideThis ? '#1e40af' : '#94a3b8'}"/>`;
    }
    if (hideThis) {
      const [x1, y1] = gridPt(v, 0, 0), [x2, y2] = gridPt(v, nu, nv);
      body += `<rect x="${Math.min(x1, x2) - 2}" y="${Math.min(y1, y2) - 2}" width="${Math.abs(x2 - x1) + 4}" height="${Math.abs(y2 - y1) + 4}" fill="none" stroke="#64748b" stroke-width="0.3" stroke-dasharray="2 1.5"/>`;
    } else {
      for (const l of A.lines[v]) {
        const [x1, y1] = map[v](...l.a), [x2, y2] = map[v](...l.b);
        const sw = l.t === 'v' ? 0.75 : 0.38;
        const dash = l.t === 'h' ? 'stroke-dasharray="2.8 1.4"' : '';
        const col = isAnswer && taskType === 'draw' && v === missView ? '#b91c1c' : '#000';
        body += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${col}" stroke-width="${sw}" ${dash} stroke-linecap="round"/>`;
      }
    }
    const [rx, ry] = gridPt(v, 0, v === 'top' ? nv : nv);
    const ly = v === 'top' ? gridPt(v, 0, nv)[1] + 6 : gridPt(v, 0, nv)[1] - 3.5;
    body += `<text x="${rx.toFixed(1)}" y="${ly.toFixed(1)}" font-size="3.4" font-weight="600" font-family="Be Vietnam Pro,Arial,sans-serif" fill="#111">${vLabels[v]}${hideThis ? ' (vẽ vào đây)' : ''}</text>`;
  }

  // Khung tên chuẩn TCVN góc dưới phải (140 × 32 mm)
  const kx = 152, ky = 173, kw = 140, kh = 32;
  body += `<rect x="${kx}" y="${ky}" width="${kw}" height="${kh}" fill="#fff" stroke="#000" stroke-width="0.6"/>`;
  body += `<line x1="${kx}" y1="${ky + 10.6}" x2="${kx + kw}" y2="${ky + 10.6}" stroke="#000" stroke-width="0.3"/>`;
  body += `<line x1="${kx}" y1="${ky + 21.2}" x2="${kx + kw}" y2="${ky + 21.2}" stroke="#000" stroke-width="0.3"/>`;
  body += `<line x1="${kx + 84}" y1="${ky}" x2="${kx + 84}" y2="${ky + kh}" stroke="#000" stroke-width="0.3"/>`;
  const txt = (x, y, s, bold = false) => `<text x="${x}" y="${y}" font-size="${bold ? 3.8 : 3.2}" font-weight="${bold ? 700 : 500}" font-family="Be Vietnam Pro,Arial,sans-serif" fill="#000">${s}</text>`;
  body += txt(kx + 3, ky + 7, title, true);
  body += txt(kx + 3, ky + 17.5, isAnswer ? 'Bản: ĐÁP ÁN CHẤM' : 'Họ và tên: ...................................................');
  body += txt(kx + 3, ky + 28, `${school || 'Trường THPT ........................'} · Lớp: ${cls || '10...'}`);
  body += txt(kx + 87, ky + 7, `Tỉ lệ ${s >= 1 ? `${s}:1` : `1:${1 / s}`}`);
  body += txt(kx + 87, ky + 17.5, 'Góc chiếu thứ 1 (TCVN)');
  body += txt(kx + 87, ky + 28, isAnswer ? `${A.cells.length} khối · Ø20 mm/ô` : 'Điểm: ......... / 10');

  // Mã QR góc dưới trái để học sinh quét mở mô phỏng 3D tương tác
  if (qrSvg) {
    body += `<g transform="translate(24, 176)">${qrSvg.replace(/width="[^"]+" height="[^"]+"/, 'width="25" height="25"')}<text x="28" y="11" font-size="2.9" font-weight="600" font-family="Be Vietnam Pro,Arial,sans-serif" fill="#111">Quét QR để xem &amp; xoay</text><text x="28" y="16" font-size="2.8" font-family="Be Vietnam Pro,Arial,sans-serif" fill="#444">vật thể 3D trên điện thoại</text></g>`;
  }

  return `<svg viewBox="0 0 297 210" class="print-page">${body}</svg>`;
}

export function openPrintSheet({cells, title = 'Bài tập Hình chiếu vuông góc', school = '', cls = '', taskType = 'draw', missView = 'top', includeAnswer = true, baseUrl = location.href.split('?')[0]}) {
  const A = analyze(cells);
  if (!A.bb) return false;
  const code = encodeCells(cells, {t: taskType, m: missView});
  const shareUrl = `${baseUrl}?de=${code}`;
  const qrSvg = shareUrl.length <= 104 ? makeQRSvg(shareUrl, 25) : '';
  const studentPage = renderWorksheetSVG({A, title, school, cls, taskType, missView, isAnswer: false, qrSvg});
  const answerPage = includeAnswer ? renderWorksheetSVG({A, title, school, cls, taskType, missView, isAnswer: true, qrSvg}) : '';

  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${title} · In A4</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #e5e7eb; font-family: system-ui, sans-serif; }
    .bar { position: sticky; top: 0; z-index: 10; display: flex; gap: 10px; align-items: center; padding: 10px 18px; background: #16181d; color: #fff; }
    .bar button { height: 38px; padding: 0 18px; border: 0; border-radius: 999px; font-weight: 700; cursor: pointer; background: #fff; color: #16181d; }
    .bar span { font-size: 13.5px; opacity: .85; }
    .wrap { display: grid; gap: 18px; padding: 18px; justify-items: center; }
    .print-page { width: 297mm; height: 210mm; background: #fff; box-shadow: 0 10px 28px rgba(0,0,0,.22); display: block; page-break-after: always; }
    .print-page:last-child { page-break-after: auto; }
    @media print { body { background: #fff; } .bar { display: none; } .wrap { padding: 0; gap: 0; } .print-page { box-shadow: none; } }
  </style></head><body>
  <div class="bar"><button onclick="window.print()">🖨️ In / Lưu PDF (A4 ngang)</button><span>Chọn Khổ giấy: A4 · Hướng: Ngang (Landscape) · Lề: Không (None)</span></div>
  <div class="wrap">${studentPage}${answerPage}</div>
  </body></html>`);
  w.document.close();
  return {shareUrl, code};
}
