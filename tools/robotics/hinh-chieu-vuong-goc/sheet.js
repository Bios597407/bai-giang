// Tờ A4 kĩ thuật (SVG, đơn vị mm của tờ giấy 297 × 210): khung bản vẽ, khung tên, 3 hình chiếu đặt đúng vị trí
// góc chiếu thứ nhất, kích thước bao, đường gióng theo con trỏ, đường 45°, lưới chấm để học sinh tự vẽ, lớp chấm bài.
import {UNIT} from './voxel.js';
import {COL} from './scene3d.js';

const NS = 'http://www.w3.org/2000/svg';
const VK = ['front', 'top', 'side'];
const LABEL = {front: 'Hình chiếu đứng', top: 'Hình chiếu bằng', side: 'Hình chiếu cạnh'};
const f1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');

export function createSheet(host, cb = {}) {
  host.innerHTML = '';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 297 210');
  svg.setAttribute('class', 'cv-sheet');
  svg.setAttribute('role', 'img');
  host.appendChild(svg);

  const st = {spec: null, L: null, draw: [], multi: {front: [], top: [], side: []}, tool: 'v', drag: null, fb: null, hoverLine: null, tapLine: null};

  // ---------------------------------------------------------------- zoom & di chuyển tờ A4 (thông qua viewBox)
  const view = {k: 1, cx: 148.5, cy: 105, pan: null, ptrs: new Map(), pinch: null};
  const KMAX = 10;
  function applyView() {
    const w = 297 / view.k, h = 210 / view.k;
    view.cx = Math.max(w / 2, Math.min(297 - w / 2, view.cx));
    view.cy = Math.max(h / 2, Math.min(210 - h / 2, view.cy));
    if (view.k === 1) svg.setAttribute('viewBox', '0 0 297 210');
    else svg.setAttribute('viewBox', `${(view.cx - w / 2).toFixed(3)} ${(view.cy - h / 2).toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)}`);
    cb.onZoom?.(view.k);
  }
  function zoomAt(f, X, Y) { // giữ điểm (X, Y) của tờ giấy đứng yên dưới con trỏ
    const k0 = view.k, k1 = Math.max(1, Math.min(KMAX, k0 * f));
    if (k1 === k0) return;
    const w0 = 297 / k0, h0 = 210 / k0, x0 = view.cx - w0 / 2, y0 = view.cy - h0 / 2;
    const fx = (X - x0) / w0, fy = (Y - y0) / h0, w1 = 297 / k1, h1 = 210 / k1;
    view.k = k1; view.cx = X - fx * w1 + w1 / 2; view.cy = Y - fy * h1 + h1 / 2;
    applyView();
  }
  function resetZoom() { view.k = 1; view.cx = 148.5; view.cy = 105; applyView(); }

  // ---------------------------------------------------------------- bố trí
  function layout(bb) {
    const L = bb.max[0] - bb.min[0], H = bb.max[1] - bb.min[1], W = bb.max[2] - bb.min[2];
    const g = 18;
    let s = 0.5;
    for (const k of [2, 1, 0.5]) if ((L + W) * k + g <= 248 && (H + W) * k + g <= 158) { s = k; break; }
    const cw = (L + W) * s + g, ch = (H + W) * s + g;
    const fx0 = 28 + (258 - cw) / 2, fy0 = 14 + (158 - ch) / 2;
    const ty0 = fy0 + H * s + g, sx0 = fx0 + L * s + g;
    const [xmin, ymin, zmin] = bb.min, ymax = bb.max[1];
    const map = {
      front: (u, v) => [fx0 + (u - xmin) * s, fy0 + (ymax - v) * s],
      top: (u, v) => [fx0 + (u - xmin) * s, ty0 + (v - zmin) * s],
      side: (u, v) => [sx0 + (u - zmin) * s, fy0 + (ymax - v) * s],
    };
    const inv = {
      front: (X, Y) => [xmin + (X - fx0) / s, ymax - (Y - fy0) / s],
      top: (X, Y) => [xmin + (X - fx0) / s, zmin + (Y - ty0) / s],
      side: (X, Y) => [zmin + (X - sx0) / s, ymax - (Y - fy0) / s],
    };
    const rect = {front: [fx0, fy0, L * s, H * s], top: [fx0, ty0, L * s, W * s], side: [sx0, fy0, W * s, H * s]};
    // gốc lưới vẽ (toạ độ chuẩn hoá 0..5 ô) của từng hình chiếu
    const gmin = {front: [xmin, ymin], top: [xmin, zmin], side: [zmin, ymin]};
    const gridPt = (view, gu, gv) => map[view](gmin[view][0] + gu * UNIT, gmin[view][1] + gv * UNIT);
    return {L, H, W, s, g, fx0, fy0, ty0, sx0, map, inv, rect, gridPt, bb};
  }

  // ---------------------------------------------------------------- vẽ
  const el = (tag, attrs = {}, parent = svg) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent.appendChild(n);
    return n;
  };
  let gLines, gGuide, gOver, gDraw, gHover, clips = {};

  function render() {
    const sp = st.spec;
    svg.innerHTML = '';
    const defs = el('defs');
    const mk = el('marker', {id: 'cv-ar', viewBox: '0 0 10 10', refX: 10, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse'}, defs);
    el('path', {d: 'M0 1.5 L10 5 L0 8.5 Z', fill: '#334155'}, mk);
    // giấy, ảnh nền mờ để đồ lại bản vẽ (nếu có), khung bản vẽ
    el('rect', {x: 0, y: 0, width: 297, height: 210, fill: '#fffdf8'});
    if (sp?.bgImage) {
      el('image', {href: sp.bgImage, x: 22, y: 7, width: 268, height: 168, preserveAspectRatio: 'xMidYMid meet', opacity: sp.bgOpacity ?? 0.36});
    }
    el('rect', {x: 20, y: 5, width: 272, height: 200, fill: 'none', stroke: '#1f2937', 'stroke-width': 0.6});
    if (!sp || !sp.bb) { st.L = null; gLines = gGuide = gOver = gDraw = gHover = null; titleBlock(sp); return; }
    const L = (st.L = layout(sp.bb));

    // vùng cắt để "hiện dần" từng hình chiếu theo đèn chiếu
    for (const v of VK) {
      const cp = el('clipPath', {id: `cv-clip-${v}`}, defs);
      const [x, y, w, h] = L.rect[v];
      clips[v] = el('rect', {x: x - 6, y: y - 10, width: 0, height: h + 20}, cp);
      clips[v].dataset.w = w + 12;
    }
    gGuide = el('g', {class: 'cv-guide'});
    // đường 45° (dựng hình) và trục chia vùng
    if (sp.guides) {
      const {sx0, ty0, W, s} = L;
      el('line', {x1: sx0 - 6, y1: ty0 - 6, x2: sx0 + W * s + 10, y2: ty0 + W * s + 10, stroke: COL.cen, 'stroke-width': 0.3, 'stroke-dasharray': '4 1.5'}, gGuide);
    }
    // lưới chấm để tự vẽ (1 hình chiếu hoặc cả 3 hình chiếu trong chế độ suy luận 2D → 3D)
    if (sp.grid) {
      const gv = sp.grid, g = el('g', {class: 'cv-grid'});
      const [nu, nv] = sp.gridSize || [5, 5];
      const [x, y] = L.gridPt(gv, 0, 0), [x2, y2] = L.gridPt(gv, nu, nv);
      el('rect', {x: Math.min(x, x2) - 3, y: Math.min(y, y2) - 3, width: Math.abs(x2 - x) + 6, height: Math.abs(y2 - y) + 6, rx: 2, fill: '#eff6ff', stroke: '#93c5fd', 'stroke-width': 0.4, 'stroke-dasharray': '2 1.5'}, g);
      for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { const [px, py] = L.gridPt(gv, a, b); el('circle', {cx: px, cy: py, r: 0.85, fill: '#3b82f6'}, g); }
    }
    if (sp.multiGrid) {
      const n = sp.multiGrid.size || 4, g = el('g', {class: 'cv-grid'});
      for (const gv of VK) {
        const [x, y] = L.gridPt(gv, 0, 0), [x2, y2] = L.gridPt(gv, n, n);
        el('rect', {x: Math.min(x, x2) - 2.5, y: Math.min(y, y2) - 2.5, width: Math.abs(x2 - x) + 5, height: Math.abs(y2 - y) + 5, rx: 2, fill: 'rgba(239,246,255,.72)', stroke: COL[gv], 'stroke-opacity': 0.45, 'stroke-width': 0.35, 'stroke-dasharray': '2 1.5'}, g);
        for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const [px, py] = L.gridPt(gv, a, b); el('circle', {cx: px, cy: py, r: 0.8, fill: COL[gv], opacity: 0.75}, g); }
      }
    }
    // nét của các hình chiếu (+ gạch gạch 45° mặt cắt và ký hiệu vết mặt phẳng cắt A–A)
    gLines = el('g', {class: 'cv-lines'});
    for (const v of VK) {
      if (sp.hide && sp.hide[v]) continue;
      const g = el('g', {'clip-path': `url(#cv-clip-${v})`, 'data-v': v}, gLines);
      // gạch mặt cắt 45° (vẽ dưới đường bao đậm)
      for (const h of sp.hatch?.[v] || []) {
        const [x1, y1] = L.map[v](...h.a), [x2, y2] = L.map[v](...h.b);
        el('line', {x1, y1, x2, y2, class: 'ln t-x'}, g);
      }
      (sp.views[v] || []).forEach((l, i) => {
        if (l.t === 'h' && sp.hidden === false) return;
        const [x1, y1] = L.map[v](...l.a), [x2, y2] = L.map[v](...l.b);
        const a = {x1, y1, x2, y2, class: `ln t-${l.t}`, 'data-i': i};
        el('line', a, g);
        if (l.t !== 'c' && sp.interactive) el('line', {x1, y1, x2, y2, class: 'hit', 'data-i': i, 'data-v': v}, g);
      });
      if (sp.labels !== false) {
        const [x, y, w, h] = L.rect[v];
        const ty = v === 'top' ? y + h + 6.5 : y - 3.5;
        const customLab = sp.viewLabels?.[v] || LABEL[v];
        el('text', {x: x + (v === 'side' ? w : 0), y: ty, 'text-anchor': v === 'side' ? 'end' : 'start', class: 'vlab', fill: COL[v]}, g).textContent = customLab;
      }
    }
    // ký hiệu vết mặt phẳng cắt A–A / B–B / C–C đúng chuẩn TCVN
    if (sp.cutMark) {
      const cm = sp.cutMark, mv = cm.view;
      const [x1, y1] = L.map[mv](...cm.a), [x2, y2] = L.map[mv](...cm.b);
      const gm = el('g', {class: 'cv-cutmark'}, gLines);
      el('line', {x1, y1, x2, y2, stroke: '#9a3412', 'stroke-width': 0.28, 'stroke-dasharray': '6 1.5 1.2 1.5'}, gm);
      const dx = x2 - x1, dy = y2 - y1, dl = Math.hypot(dx, dy) || 1, ux = dx / dl, uy = dy / dl;
      // 2 nét đậm ở hai đầu vết cắt (dài 5 mm)
      el('line', {x1, y1, x2: x1 + ux * 5, y2: y1 + uy * 5, stroke: '#111827', 'stroke-width': 0.95}, gm);
      el('line', {x1: x2 - ux * 5, y1: y2 - uy * 5, x2, y2, stroke: '#111827', 'stroke-width': 0.95}, gm);
      // 2 mũi tên chỉ hướng nhìn + chữ A, A
      const ax = cm.arrowDir[0] * 6.5, ay = -cm.arrowDir[1] * 6.5; // chú ý trục Y của SVG hướng xuống nên đổi dấu dy thế giới
      for (const [px, py] of [[x1 + ux * 2, y1 + uy * 2], [x2 - ux * 2, y2 - uy * 2]]) {
        el('line', {x1: px - ax, y1: py - ay, x2: px, y2: py, stroke: '#111827', 'stroke-width': 0.35, 'marker-end': 'url(#cv-ar)'}, gm);
        el('text', {x: px - ax + (ax ? Math.sign(ax) * -2.8 : 2.8), y: py - ay + (ay ? Math.sign(ay) * -1.8 : 1.2), class: 'vlab', fill: '#9a3412', 'text-anchor': 'middle'}, gm).textContent = cm.code;
      }
    }
    // kích thước bao (hoặc bộ kích thước tương tác của bài Thẩm định kích thước TCVN)
    if (sp.dims && !sp.dimChallenge) dims(L, sp);
    if (sp.dimChallenge) renderDimChallenge(L, sp.dimChallenge);
    // hình chiếu trục đo đính kèm ở góc phải-dưới (phía trên khung tên)
    if (sp.axoInset) renderAxoInset(sp.axoInset);
    // khay lát cắt ngang Z-Slicer (hiển thị khi chọn xem bản đồ lát cắt)
    if (sp.sliceSheet) renderSliceSheet(sp.sliceSheet);
    gOver = el('g', {class: 'cv-over'});
    gDraw = el('g', {class: 'cv-draw'});
    gHover = el('g', {class: 'cv-hover'});
    titleBlock(sp);
    setReveal(sp.reveal || {front: 1, top: 1, side: 1});
    drawStudent();
    drawFeedback();
  }

  function renderAxoInset(axo) {
    const g = el('g', {class: 'cv-axo'});
    const bx = Math.max(174, st.L ? st.L.fx0 + st.L.L * st.L.s + 10 : 180);
    const by = Math.max(96, st.L ? st.L.fy0 + st.L.H * st.L.s + 6 : 96);
    const bw = Math.max(60, 290 - bx), bh = Math.max(46, 173 - by);
    el('rect', {x: bx, y: by, width: bw, height: bh, rx: 2, fill: '#f8fafc', stroke: '#cbd5e1', 'stroke-width': 0.35, 'stroke-dasharray': '2 1.2'}, g);
    const {u0, u1, v0, v1} = axo.bounds;
    const uw = Math.max(10, u1 - u0), vh = Math.max(10, v1 - v0);
    const sc = Math.min((bw - 18) / uw, (bh - 20) / vh);
    const cx = bx + bw / 2 - ((u0 + u1) / 2) * sc;
    const cy = by + bh / 2 + 3 + ((v0 + v1) / 2) * sc;
    for (const l of axo.lines) {
      el('line', {
        x1: cx + l.a[0] * sc, y1: cy - l.a[1] * sc,
        x2: cx + l.b[0] * sc, y2: cy - l.b[1] * sc,
        class: `ln t-${l.t}`,
      }, g);
    }
    const ox = bx + 11, oy = by + bh - 10, al = 7.5;
    const m = axo.mode;
    for (const [vec, lab, col] of [[m.ex, "X'", COL.front], [m.ey, "Y'", COL.top], [m.ez, "Z'", COL.side]]) {
      const tx = ox + vec[0] * al, ty = oy - vec[1] * al;
      el('line', {x1: ox, y1: oy, x2: tx, y2: ty, stroke: col, 'stroke-width': 0.4}, g);
      el('text', {x: tx + (vec[0] >= 0 ? 1.5 : -1.8), y: ty + (vec[1] > 0.5 ? -1 : 2.2), 'font-size': 2.7, 'font-weight': 700, fill: col, 'text-anchor': 'middle'}, g).textContent = lab;
    }
    el('text', {x: bx + 3, y: by + 5, class: 'vlab', fill: '#334155'}, g).textContent = `Trục đo · ${m.short}`;
  }

  function renderDimChallenge(L, dc) {
    const g = el('g', {class: 'cv-dimch'});
    const sel = new Set(dc.selectedIds || []);
    const bad = new Set(dc.badIds || []);
    const good = new Set(dc.goodIds || []);
    for (const s of dc.slots) {
      const on = sel.has(s.id);
      const isBad = on && bad.has(s.id);
      const isGood = on && good.has(s.id);
      const col = isBad ? '#dc2626' : isGood ? '#16a34a' : on ? '#1d4ed8' : '#94a3b8';
      const op = on ? 1 : 0.42;
      const item = el('g', {class: 'dim-slot', 'data-dim': s.id, opacity: op, style: 'cursor:pointer'}, g);
      if (s.kind === 'lin') {
        const [x1, y1] = L.map[s.view](...s.a), [x2, y2] = L.map[s.view](...s.b);
        if (s.dir === 'h') {
          const yd = y1 - s.off;
          el('line', {x1, y1, x2: x1, y2: yd, stroke: col, 'stroke-width': 0.22}, item);
          el('line', {x1: x2, y1: y2, x2, y2: yd, stroke: col, 'stroke-width': 0.22}, item);
          el('line', {x1, y1: yd, x2, y2: yd, stroke: col, 'stroke-width': on ? 0.38 : 0.26, 'stroke-dasharray': on ? '' : '1.5 1'}, item);
          el('line', {x1, y1: yd, x2, y2: yd, stroke: 'transparent', 'stroke-width': 4.5}, item);
          const tx = el('text', {x: (x1 + x2) / 2, y: yd - 1.3, 'text-anchor': 'middle', 'font-size': 3.4, 'font-weight': 700, fill: col, 'font-family': 'JetBrains Mono,monospace'}, item);
          tx.textContent = on ? s.val : `+ ${s.val}`;
        } else {
          const xd = x1 + s.off;
          el('line', {x1, y1, x2: xd, y2: y1, stroke: col, 'stroke-width': 0.22}, item);
          el('line', {x1: x2, y1: y2, x2: xd, y2, stroke: col, 'stroke-width': 0.22}, item);
          el('line', {x1: xd, y1, x2: xd, y2, stroke: col, 'stroke-width': on ? 0.38 : 0.26, 'stroke-dasharray': on ? '' : '1.5 1'}, item);
          el('line', {x1: xd, y1, x2: xd, y2, stroke: 'transparent', 'stroke-width': 4.5}, item);
          const my = (y1 + y2) / 2;
          const tx = el('text', {x: xd - 1.4, y: my, transform: `rotate(-90 ${xd - 1.4} ${my})`, 'text-anchor': 'middle', 'font-size': 3.4, 'font-weight': 700, fill: col, 'font-family': 'JetBrains Mono,monospace'}, item);
          tx.textContent = on ? s.val : `+ ${s.val}`;
        }
      } else if (s.kind === 'dia') {
        const [cx, cy] = L.map[s.view](...s.c);
        const rr = s.r * L.s;
        const dx = rr * 0.707, dy = -rr * 0.707;
        const lx = cx + rr + 6, ly = cy - rr - 4;
        el('line', {x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy, stroke: col, 'stroke-width': on ? 0.36 : 0.25, 'stroke-dasharray': on ? '' : '1.2 1'}, item);
        el('line', {x1: cx + dx, y1: cy + dy, x2: lx, y2: ly, stroke: col, 'stroke-width': 0.3}, item);
        el('line', {x1: lx, y1: ly, x2: lx + 11, y2: ly, stroke: col, 'stroke-width': 0.3}, item);
        el('circle', {cx: lx + 5, cy: ly - 2, r: 5, fill: 'transparent'}, item);
        const txtVal = dc.variantOf?.[s.id] || s.variants[0];
        const tx = el('text', {x: lx + 5.5, y: ly - 1.2, 'text-anchor': 'middle', 'font-size': 3.4, 'font-weight': 700, fill: col, 'font-family': 'JetBrains Mono,monospace'}, item);
        tx.textContent = on ? txtVal : '+ Ø?';
      }
    }
  }

  function renderSliceSheet(ss) {
    const g = el('g', {class: 'cv-slices'});
    el('rect', {x: 22, y: 7, width: 268, height: 168, fill: '#fffdf8'}, g);
    const all = ss.layers;
    const picks = Array.from({length: Math.min(12, all.length)}, (_, k) => all[Math.min(all.length - 1, Math.round((k * (all.length - 1)) / 11))]);
    const bb = ss.bbox, uw = bb.max[0] - bb.min[0], vh = bb.max[2] - bb.min[2];
    const cw = 63, ch = 51;
    const sc = Math.min((cw - 10) / Math.max(10, uw), (ch - 14) / Math.max(10, vh));
    picks.forEach((ly, k) => {
      const col = k % 4, row = Math.floor(k / 4);
      const x0 = 26 + col * 66, y0 = 11 + row * 54;
      const active = ly.idx === ss.activeIdx;
      el('rect', {x: x0, y: y0, width: cw, height: ch, rx: 2, fill: active ? '#fff7ed' : '#f8fafc', stroke: active ? '#ea580c' : '#cbd5e1', 'stroke-width': active ? 0.65 : 0.3}, g);
      const cx = x0 + cw / 2 - ((bb.min[0] + bb.max[0]) / 2) * sc;
      const cy = y0 + ch / 2 + 2 - ((bb.min[2] + bb.max[2]) / 2) * sc;
      for (const s of ly.infill2D) {
        el('line', {x1: cx + s.a[0] * sc, y1: cy + s.a[1] * sc, x2: cx + s.b[0] * sc, y2: cy + s.b[1] * sc, stroke: '#d97706', 'stroke-width': 0.2, opacity: 0.75}, g);
      }
      for (const s of ly.contour2D) {
        el('line', {x1: cx + s.a[0] * sc, y1: cy + s.a[1] * sc, x2: cx + s.b[0] * sc, y2: cy + s.b[1] * sc, stroke: '#111827', 'stroke-width': 0.55}, g);
      }
      el('text', {x: x0 + 2.5, y: y0 + 5, 'font-size': 2.9, 'font-weight': 700, fill: active ? '#c2410c' : '#475569', 'font-family': 'Be Vietnam Pro,sans-serif'}, g).textContent = `Lớp ${ly.idx + 1} · h = ${Math.round(ly.y - bb.min[1])} mm`;
    });
  }

  function dims(L, sp) {
    const g = el('g', {class: 'cv-dim'});
    const line = (x1, y1, x2, y2, txt, vert) => {
      el('line', {x1, y1, x2, y2, 'marker-start': 'url(#cv-ar)', 'marker-end': 'url(#cv-ar)'}, g);
      const t = el('text', vert ? {x: x1 - 1.6, y: (y1 + y2) / 2, transform: `rotate(-90 ${x1 - 1.6} ${(y1 + y2) / 2})`, 'text-anchor': 'middle'} : {x: (x1 + x2) / 2, y: y1 - 1.4, 'text-anchor': 'middle'}, g);
      t.textContent = txt;
    };
    const ext = (x1, y1, x2, y2) => el('line', {x1, y1, x2, y2, class: 'ext'}, g);
    const {fx0, fy0, sx0, s, L: Lx, H, W} = L;
    const y = fy0 - 8;
    ext(fx0, fy0 - 1, fx0, y - 1.5); ext(fx0 + Lx * s, fy0 - 1, fx0 + Lx * s, y - 1.5);
    line(fx0, y, fx0 + Lx * s, y, f1(Lx));
    const x = fx0 - 8;
    ext(fx0 - 1, fy0, x - 1.5, fy0); ext(fx0 - 1, fy0 + H * s, x - 1.5, fy0 + H * s);
    line(x, fy0 + H * s, x, fy0, f1(H), true);
    ext(sx0, fy0 - 1, sx0, y - 1.5); ext(sx0 + W * s, fy0 - 1, sx0 + W * s, y - 1.5);
    line(sx0, y, sx0 + W * s, y, f1(W));
  }

  function titleBlock(sp) {
    const g = el('g', {class: 'cv-title'});
    const x0 = 172, y0 = 177, w = 120, h = 28;
    el('rect', {x: x0, y: y0, width: w, height: h, fill: '#fffdf8', stroke: '#1f2937', 'stroke-width': 0.6}, g);
    for (const yy of [y0 + 9.3, y0 + 18.6]) el('line', {x1: x0, y1: yy, x2: x0 + w, y2: yy, stroke: '#1f2937', 'stroke-width': 0.3}, g);
    el('line', {x1: x0 + 72, y1: y0, x2: x0 + 72, y2: y0 + h, stroke: '#1f2937', 'stroke-width': 0.3}, g);
    const tx = (x, y, s, cls = '') => { const t = el('text', {x, y, class: `tb ${cls}`}, g); t.textContent = s; return t; };
    const rawName = sp?.name || 'Vật thể';
    tx(x0 + 2.5, y0 + 6.4, rawName.length > 27 ? rawName.slice(0, 26) + '…' : rawName, 'big');
    tx(x0 + 2.5, y0 + 15.6, `Vật liệu: ${sp?.material || 'Thép'}`);
    tx(x0 + 2.5, y0 + 24.9, 'Bài: Hình chiếu vuông góc');
    tx(x0 + 74.5, y0 + 6.4, `Tỉ lệ ${st.L ? (st.L.s >= 1 ? `${st.L.s}:1` : `1:${1 / st.L.s}`) : '1:1'}`);
    tx(x0 + 74.5, y0 + 15.6, 'Góc chiếu thứ nhất');
    tx(x0 + 74.5, y0 + 24.9, 'Công nghệ 10');
  }

  function setReveal(r) {
    if (!st.L) return;
    for (const v of VK) if (clips[v]) clips[v].setAttribute('width', (r[v] ?? 1) * +clips[v].dataset.w);
  }

  // ---------------------------------------------------------------- tô sáng
  function highlight(fn /* (view, line, i) → bool */) {
    if (!gLines) return;
    gLines.querySelectorAll('line.ln').forEach((n) => {
      const v = n.parentNode.dataset.v, i = +n.dataset.i;
      n.classList.toggle('hi', !!fn && fn(v, st.spec.views[v][i], i));
    });
  }
  function flash(view, i, cls = 'ask') {
    if (!gLines) return;
    gLines.querySelectorAll('line.ln').forEach((n) => n.classList.toggle(cls, n.parentNode.dataset.v === view && +n.dataset.i === i));
  }
  function clearClass(cls) { gLines?.querySelectorAll('.' + cls).forEach((n) => n.classList.remove(cls)); }

  // ---------------------------------------------------------------- gióng theo con trỏ
  function guideAt(X, Y) {
    if (!gHover) return;
    gHover.innerHTML = '';
    const sp = st.spec, L = st.L;
    if (!sp || !L || !sp.guides || sp.grid) return;
    let best = null, bd = 2.6;
    for (const v of VK) {
      if (sp.hide && sp.hide[v]) continue;
      for (const l of sp.views[v] || []) {
        if (l.t === 'c') continue;
        for (const p of [l.a, l.b]) {
          const [px, py] = L.map[v](...p), d = Math.hypot(px - X, py - Y);
          if (d < bd) { bd = d; best = {v, p}; }
        }
      }
    }
    if (!best) return;
    const {v, p} = best, {fx0, fy0, ty0, sx0, s, L: Lx, H, W} = L;
    const ln = (x1, y1, x2, y2) => el('line', {x1, y1, x2, y2, class: 'gio'}, gHover);
    let x, y, z;
    if (v === 'front') [x, y] = p; else if (v === 'top') [x, z] = p; else [z, y] = p;
    if (x !== undefined) { const X0 = L.map.front(x, 0)[0]; ln(X0, fy0 - 3, X0, ty0 + W * s + 3); }
    if (y !== undefined) { const Y0 = L.map.front(0, y)[1]; ln(fx0 - 3, Y0, sx0 + W * s + 3, Y0); }
    if (z !== undefined) {
      const Yt = L.map.top(0, z)[1], Xs = L.map.side(z, 0)[0];
      ln(fx0 - 3, Yt, Xs, Yt); ln(Xs, Yt, Xs, fy0 - 3);
      el('circle', {cx: Xs, cy: Yt, r: 0.9, class: 'gio-d'}, gHover);
    }
    const [px, py] = L.map[v](...p);
    el('circle', {cx: px, cy: py, r: 1.3, class: 'gio-p'}, gHover);
    const parts = [x !== undefined ? `x = ${f1(x - L.bb.min[0])}` : null, y !== undefined ? `y = ${f1(y - L.bb.min[1])}` : null, z !== undefined ? `z = ${f1(z - L.bb.min[2])}` : null].filter(Boolean);
    const t = el('text', {x: px + 2.5, y: py - 2.5, class: 'gio-t'}, gHover); t.textContent = parts.join(' · ') + ' mm';
    cb.onGuide?.(v, p);
  }

  // ---------------------------------------------------------------- tự vẽ trên lưới (đơn hoặc cả 3 lưới)
  const nearestGrid = (X, Y, viewOverride = null) => {
    const sp = st.spec, L = st.L;
    if (sp.multiGrid && !viewOverride) {
      const n = sp.multiGrid.size || 4;
      let best = null, bd = Infinity, bv = 'front';
      for (const v of VK) {
        for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) {
          const [px, py] = L.gridPt(v, a, b), d = Math.hypot(px - X, py - Y);
          if (d < bd) { bd = d; best = [a, b]; bv = v; }
        }
      }
      return {g: best, d: bd, v: bv};
    }
    const v = viewOverride || sp.grid;
    const [nu, nv] = sp.multiGrid ? [sp.multiGrid.size || 4, sp.multiGrid.size || 4] : (sp.gridSize || [5, 5]);
    let best = null, bd = Infinity;
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { const [px, py] = L.gridPt(v, a, b), d = Math.hypot(px - X, py - Y); if (d < bd) { bd = d; best = [a, b]; } }
    return {g: best, d: bd, v};
  };
  function drawStudent() {
    if (!gDraw) return;
    gDraw.innerHTML = '';
    const sp = st.spec, L = st.L;
    if (!sp || !L || (!sp.grid && !sp.multiGrid)) return;
    if (sp.multiGrid) {
      for (const v of VK) {
        (st.multi[v] || []).forEach((s, i) => {
          const [x1, y1] = L.gridPt(v, s.u0, s.v0), [x2, y2] = L.gridPt(v, s.u1, s.v1);
          el('line', {x1, y1, x2, y2, class: `ln stu t-${s.t}`, 'data-k': i, 'data-mv': v}, gDraw);
        });
      }
    } else {
      st.draw.forEach((s, i) => {
        const [x1, y1] = L.gridPt(sp.grid, s.u0, s.v0), [x2, y2] = L.gridPt(sp.grid, s.u1, s.v1);
        el('line', {x1, y1, x2, y2, class: `ln stu t-${s.t}`, 'data-k': i}, gDraw);
      });
    }
    if (st.drag && st.drag.to) {
      const dv = st.drag.v || sp.grid;
      const [x1, y1] = L.gridPt(dv, ...st.drag.from), [x2, y2] = L.gridPt(dv, ...st.drag.to);
      el('line', {x1, y1, x2, y2, class: `ln rub t-${st.tool === 'erase' ? 'v' : st.tool}`}, gDraw);
    }
  }
  function drawFeedback() {
    if (!gOver) return;
    gOver.innerHTML = '';
    const sp = st.spec, L = st.L, fb = st.fb;
    if (!fb || !L) return;
    const view = fb.view;
    const seg = (k, cls, vw = view) => {
      const [a, b, c, d] = k.split(',').map(Number);
      const [x1, y1] = L.gridPt(vw, a, b), [x2, y2] = L.gridPt(vw, c, d);
      el('line', {x1, y1, x2, y2, class: `fb ${cls}`}, gOver);
    };
    for (const k of fb.focus || []) seg(k, 'focus', fb.focusView || view);
    for (const k of fb.right || []) seg(k, 'ok');
    for (const k of fb.bad || []) seg(k, 'bad');
    for (const k of fb.missing || []) seg(k, 'miss');
    // lớp so sánh (dựng vật): nét của bài làm, toạ độ thế giới đã căn theo góc hộp bao
    if (fb.compare) for (const v of VK) for (const l of fb.compare[v] || []) {
      const [x1, y1] = L.map[v](...l.a), [x2, y2] = L.map[v](...l.b);
      el('line', {x1, y1, x2, y2, class: `fb cmp t-${l.t} ${fb.viewOk?.[v] ? 'good' : 'off'}`}, gOver);
    }
    if (fb.badge) for (const v of VK) {
      if (fb.badge[v] === undefined) continue;
      const [x, y, w] = L.rect[v];
      const t = el('text', {x: x + w + 2, y: y + 4, class: `badge ${fb.badge[v] ? 'ok' : 'bad'}`}, gOver);
      t.textContent = fb.badge[v] ? '✓' : '✗';
    }
  }

  // ---------------------------------------------------------------- sự kiện
  const toSheet = (e) => {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM(); if (!m) return [0, 0];
    const q = pt.matrixTransform(m.inverse()); return [q.x, q.y];
  };
  const hitLine = (e) => {
    const n = e.target.closest && e.target.closest('line.hit');
    if (!n) return null;
    const v = n.dataset.v, i = +n.dataset.i;
    return {v, i, line: st.spec.views[v][i]};
  };
  const segAt = (X, Y, view = null) => {
    const sp = st.spec, L = st.L;
    const arr = sp.multiGrid ? (st.multi[view] || []) : st.draw;
    const gv = sp.multiGrid ? view : sp.grid;
    let best = -1, bd = 1.6;
    arr.forEach((s, i) => {
      const [x1, y1] = L.gridPt(gv, s.u0, s.v0), [x2, y2] = L.gridPt(gv, s.u1, s.v1);
      const vx = x2 - x1, vy = y2 - y1, L2 = vx * vx + vy * vy;
      const t = Math.max(0, Math.min(1, L2 ? ((X - x1) * vx + (Y - y1) * vy) / L2 : 0));
      const d = Math.hypot(X - x1 - t * vx, Y - y1 - t * vy);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  };
  function describeSheetHover(e, X, Y, h) {
    const sp = st.spec, L = st.L;
    if (!sp) return null;
    const dimEl = e.target.closest && e.target.closest('[data-dim]');
    if (dimEl) return '📏 Chạm để bật/tắt kích thước này (với lỗ tròn: bấm tiếp để đổi Ø → số trơn → R → tắt)';
    if (e.target.closest?.('.cv-axo')) return '🧊 Hình chiếu trục đo giúp hình dung dáng 3D của vật ngay trên bản vẽ';
    if (e.target.closest?.('.cv-slices')) return '🧁 Khay 12 lát cắt ngang (Z-Slicer): viền đậm là thành ngoài, gạch mảnh là ruột in 3D';
    if (e.target.closest?.('.cv-cutmark') || e.target.classList?.contains('t-x')) return '🔪 Gạch nghiêng 45°: phần đặc của vật thể chạm vào dao cắt (TCVN)';
    if (e.target.closest?.('.cv-title')) return '📋 Khung tên bản vẽ: tên chi tiết, vật liệu, tỉ lệ và góc chiếu thứ nhất';
    if (h) {
      const vn = LABEL[h.v] || h.v;
      if (h.line.t === 'v') return `━ Nét liền đậm (${vn}): cạnh nhìn thấy trực tiếp · Chạm để soi cạnh 3D bên trái`;
      if (h.line.t === 'h') return `┅ Nét đứt (${vn}): cạnh khuất nằm phía sau bị che · Chạm để xem nằm ở đâu trên vật`;
      return `─·─ Đường tâm gạch chấm (${vn}): trục đối xứng của lỗ trụ`;
    }
    if ((sp.grid || sp.multiGrid) && L) {
      return '✏️ Lưới chấm vẽ: nhấn giữ và kéo từ chấm này sang chấm khác để kẻ nét · chạm vào nét đã vẽ để xoá';
    }
    if (L) {
      for (const v of VK) {
        const [rx, ry, rw, rh] = L.rect[v];
        if (X >= rx - 4 && X <= rx + rw + 4 && Y >= ry - 4 && Y <= ry + rh + 4) {
          const hintByV = {
            front: '📐 Hình chiếu đứng (nhìn từ trước A): cho biết Chiều Dài & Chiều Cao',
            top: '📐 Hình chiếu bằng (nhìn từ trên B, nằm dưới Đứng): cho biết Chiều Dài & Chiều Rộng',
            side: '📐 Hình chiếu cạnh (nhìn từ trái C, nằm bên phải Đứng): cho biết Chiều Rộng & Chiều Cao',
          };
          return hintByV[v];
        }
      }
    }
    return null;
  }
  svg.addEventListener('pointermove', (e) => {
    if (view.pan || view.pinch) return;
    const [X, Y] = toSheet(e);
    if (st.drag) {
      cb.onTip?.(null);
      const {g} = nearestGrid(X, Y, st.drag.v), f = st.drag.from;
      const to = Math.abs(g[0] - f[0]) >= Math.abs(g[1] - f[1]) ? [g[0], f[1]] : [f[0], g[1]];
      st.drag.to = to; st.drag.moved = st.drag.moved || to[0] !== f[0] || to[1] !== f[1];
      drawStudent();
      return;
    }
    const h = hitLine(e);
    const key = h ? `${h.v}:${h.i}` : null;
    if (key !== st.hoverLine) { st.hoverLine = key; cb.onHover?.(h); }
    if (!h) guideAt(X, Y); else gHover && (gHover.innerHTML = '');
    if (e.pointerType !== 'touch') cb.onTip?.(describeSheetHover(e, X, Y, h), e.clientX, e.clientY);
  });
  svg.addEventListener('pointerleave', () => { if (st.hoverLine) { st.hoverLine = null; cb.onHover?.(null); } if (gHover) gHover.innerHTML = ''; cb.onGuide?.(null); cb.onTip?.(null); });
  svg.addEventListener('pointerdown', (e) => {
    cb.onTip?.(null);
    const sp = st.spec;
    if (!sp) return;
    const [X, Y] = toSheet(e);
    if ((sp.grid || sp.multiGrid) && st.L) {
      const {g, d, v} = nearestGrid(X, Y);
      const arr = sp.multiGrid ? st.multi[v] : st.draw;
      const si = segAt(X, Y, v);
      if (st.tool === 'erase' || (d > 3.2 && si >= 0)) {
        e.__used = true; if (si >= 0) { arr.splice(si, 1); drawStudent(); sp.multiGrid ? cb.onMultiDraw?.(st.multi) : cb.onDraw?.(st.draw); }
        return;
      }
      if (d <= 3.2 * Math.max(1, st.L.s)) { e.__used = true; st.drag = {from: g, to: g, moved: false, si, v}; svg.setPointerCapture(e.pointerId); e.preventDefault(); }
      return;
    }
    const dimEl = e.target.closest && e.target.closest('[data-dim]');
    if (dimEl) { e.__used = true; cb.onDimClick?.(dimEl.dataset.dim); e.preventDefault(); return; }
    const h = hitLine(e);
    if (h) { e.__used = true; cb.onTap?.(h); e.preventDefault(); }
  });
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const [X, Y] = toSheet(e);
    zoomAt(Math.exp(-e.deltaY * 0.0016), X, Y);
  }, {passive: false});
  svg.addEventListener('dblclick', () => resetZoom());
  const unitsPerPx = () => (297 / view.k) / Math.max(1, svg.getBoundingClientRect().width);
  svg.addEventListener('pointerdown', (e) => {
    view.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (view.ptrs.size === 2) { // chụm hai ngón
      st.drag = null; view.pan = null;
      const [a, b] = [...view.ptrs.values()];
      view.pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k: view.k};
      return;
    }
    if (e.__used && e.button !== 1) return;
    if (view.k <= 1 && e.button !== 1 && !e.shiftKey) return;
    view.pan = {x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy};
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* bỏ qua */ }
  });
  svg.addEventListener('pointermove', (e) => {
    if (view.ptrs.has(e.pointerId)) view.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (view.pinch && view.ptrs.size >= 2) {
      const [a, b] = [...view.ptrs.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
      const [X, Y] = toSheet({clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2});
      zoomAt(Math.max(1, Math.min(KMAX, view.pinch.k * d / view.pinch.d)) / view.k, X, Y);
      return;
    }
    if (view.pan) {
      const u = unitsPerPx();
      view.cx = view.pan.cx - (e.clientX - view.pan.x) * u;
      view.cy = view.pan.cy - (e.clientY - view.pan.y) * u;
      applyView();
    }
  });
  const endPtr = (e) => {
    view.ptrs.delete(e.pointerId);
    if (view.ptrs.size < 2) view.pinch = null;
    view.pan = null;
  };
  svg.addEventListener('pointerup', endPtr);
  svg.addEventListener('pointercancel', endPtr);
  svg.addEventListener('pointerup', () => {
    const d = st.drag;
    if (!d) return;
    st.drag = null;
    const sp = st.spec;
    const arr = sp.multiGrid ? st.multi[d.v] : st.draw;
    if (d.moved) {
      const s = {u0: d.from[0], v0: d.from[1], u1: d.to[0], v1: d.to[1], t: st.tool};
      arr.push(s);
      sp.multiGrid ? cb.onMultiDraw?.(st.multi) : cb.onDraw?.(st.draw);
    } else if (d.si >= 0) { arr.splice(d.si, 1); sp.multiGrid ? cb.onMultiDraw?.(st.multi) : cb.onDraw?.(st.draw); }
    drawStudent();
  });

  return {
    svg,
    set(spec) { st.spec = spec; st.fb = spec.feedback || null; render(); },
    patch(p) { Object.assign(st.spec, p); if ('feedback' in p) st.fb = p.feedback; render(); },
    setReveal,
    highlight, flash, clearClass,
    setTool(t) { st.tool = t; },
    get tool() { return st.tool; },
    get drawing() { return st.draw; },
    setDrawing(d) { st.draw = d.slice(); drawStudent(); },
    clearDrawing() { st.draw = []; drawStudent(); },
    get multiDrawing() { return st.multi; },
    setMultiDrawing(m) { st.multi = {front: (m.front || []).slice(), top: (m.top || []).slice(), side: (m.side || []).slice()}; drawStudent(); },
    clearMultiDrawing() { st.multi = {front: [], top: [], side: []}; drawStudent(); },
    setFeedback(fb) { st.fb = fb; drawFeedback(); },
    get layout() { return st.L; },
    zoomBy(f) { zoomAt(f, view.cx, view.cy); },
    resetZoom,
    get zoom() { return view.k; },
  };
}

export const SHEET_CSS = `
.cv-sheet{display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none}
.cv-sheet .ln{stroke-linecap:round;fill:none}
.cv-sheet .t-v{stroke:#111827;stroke-width:.7}
.cv-sheet .t-h{stroke:#475569;stroke-width:.38;stroke-dasharray:2.6 1.4}
.cv-sheet .t-c{stroke:#b45309;stroke-width:.26;stroke-dasharray:7 1.4 1 1.4}
.cv-sheet .t-x{stroke:#475569;stroke-width:.23}
.cv-sheet .ln.hi{stroke:#f97316!important;stroke-width:1.1}
.cv-sheet .ln.t-h.hi{stroke-width:.8}
.cv-sheet .ln.ask{stroke:#f97316!important;stroke-width:1.1;animation:cvBlink 1s steps(2) infinite}
.cv-sheet .ln.pick-ok{stroke:#16a34a!important;stroke-width:1.1}
.cv-sheet .ln.pick-bad{stroke:#dc2626!important;stroke-width:1.1}
.cv-sheet .hit{stroke:transparent;stroke-width:3.2;cursor:pointer;pointer-events:stroke}
.cv-sheet .vlab{font:600 4.2px 'Be Vietnam Pro',system-ui,sans-serif;letter-spacing:.02em}
.cv-sheet .cv-dim line{stroke:#334155;stroke-width:.25}
.cv-sheet .cv-dim line.ext{stroke-width:.2}
.cv-sheet .cv-dim text{font:500 3.4px 'JetBrains Mono',ui-monospace,monospace;fill:#1f2937}
.cv-sheet .tb{font:500 3.1px 'Be Vietnam Pro',system-ui,sans-serif;fill:#1f2937}
.cv-sheet .tb.big{font-weight:700;font-size:4px}
.cv-sheet .gio{stroke:#f97316;stroke-width:.3;stroke-dasharray:1.6 1}
.cv-sheet .gio-p{fill:#f97316}
.cv-sheet .gio-d{fill:#b45309}
.cv-sheet .gio-t{font:600 3.2px 'JetBrains Mono',ui-monospace,monospace;fill:#c2410c;paint-order:stroke;stroke:#fffdf8;stroke-width:1.2}
.cv-sheet .stu{stroke:#1d4ed8}
.cv-sheet .stu.t-v{stroke-width:.8}
.cv-sheet .stu.t-h{stroke-width:.5}
.cv-sheet .rub{stroke:#60a5fa;opacity:.8}
.cv-sheet .fb{stroke-linecap:round}
.cv-sheet .fb.focus{stroke:#f97316;stroke-width:3.4;opacity:.35;animation:cvPulse 1.2s ease-in-out infinite}
@keyframes cvPulse{50%{opacity:.12}}
.cv-sheet .fb.ok{stroke:#16a34a;stroke-width:1.3;opacity:.55}
.cv-sheet .fb.bad{stroke:#dc2626;stroke-width:1.3;opacity:.75}
.cv-sheet .fb.miss{stroke:#f97316;stroke-width:1.1;stroke-dasharray:1.4 1.2;animation:cvBlink 1s steps(2) infinite}
.cv-sheet .fb.cmp{stroke-width:.9;opacity:.6}
.cv-sheet .fb.cmp.good{stroke:#16a34a}
.cv-sheet .fb.cmp.off{stroke:#dc2626}
.cv-sheet .fb.cmp.t-h{stroke-dasharray:2 1.2}
.cv-sheet .badge{font:700 7px 'Be Vietnam Pro',system-ui,sans-serif}
.cv-sheet .badge.ok{fill:#16a34a}.cv-sheet .badge.bad{fill:#dc2626}
@keyframes cvBlink{50%{opacity:.25}}
html[data-chieu] .cv-sheet .t-v{stroke-width:1}
html[data-chieu] .cv-sheet .t-h{stroke-width:.6}
`;
