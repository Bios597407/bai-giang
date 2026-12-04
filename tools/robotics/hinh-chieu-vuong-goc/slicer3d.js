// Cắt lớp Z-Slicer (CT-Scan) & Mô phỏng Đầu phun Máy in 3D (FDM 3D Printer):
// Xắt vật thể thành K lát ngang dọc chiều cao Y (mỗi lát gồm đường bao thành ngoài/trong + đường đắp ruột đan chéo ±45°),
// vừa cho phép soi thiết diện ở từng độ cao trên khay 2D, vừa mô phỏng đầu phun đồng chạy đắp nhựa từng lớp từ đáy lên đỉnh!
import {insideLocal} from './projector.js';
import {computeCrossSection} from './section.js';

const applyT = (M, p) => [
  M[0][0] * p[0] + M[1][0] * p[1] + M[2][0] * p[2],
  M[0][1] * p[0] + M[1][1] * p[1] + M[2][1] * p[2],
  M[0][2] * p[0] + M[1][2] * p[1] + M[2][2] * p[2],
];

export function sliceObjectZ({prep, R, voxAnalysis, bbox, layerCount = 20}) {
  const yMin = bbox.min[1], yMax = bbox.max[1];
  const layerH = (yMax - yMin) / layerCount;
  const inWorld = prep
    ? (p) => insideLocal(prep.S, applyT(R, p))
    : (p) => {
        if (!voxAnalysis || !voxAnalysis.bb) return false;
        const i = Math.floor(p[0] / 20 + 2.5), j = Math.floor(p[1] / 20 + 2.5), k = Math.floor(p[2] / 20 + 2.5);
        return voxAnalysis.set.has(`${i},${j},${k}`);
      };

  const layers = [];
  let totalExtrudeMm = 0;

  for (let idx = 0; idx < layerCount; idx++) {
    const y = yMin + (idx + 0.5) * layerH;
    // Chu vi thành + đường chạy ruột (infill bước 6 mm; tầng lẻ lật hướng tạo đan chéo vuông góc chuẩn G-code!)
    const sec = computeCrossSection(
      idx % 2 === 0 ? inWorld : (p) => inWorld([-p[0], p[1], p[2]]),
      idx % 2 === 0 ? bbox : {min: [-bbox.max[0], bbox.min[1], bbox.min[2]], max: [-bbox.min[0], bbox.max[1], bbox.max[2]]},
      'top',
      y,
      6.0,
    );
    // Nếu tầng lẻ đã lật X để lấy gạch -45°, lật lại toạ độ X về đúng vật thật
    const contour2D = idx % 2 === 0
      ? sec.contour2D
      : sec.contour2D.map((s) => ({t: 'v', a: [-s.a[0], s.a[1]], b: [-s.b[0], s.b[1]]}));
    const infill2D = idx % 2 === 0
      ? sec.hatch2D
      : sec.hatch2D.map((s) => ({t: 'x', a: [-s.a[0], s.a[1]], b: [-s.b[0], s.b[1]]}));

    // Ghép đường chạy đầu in G-code tuần tự trên tầng này: chu vi trước, ruột sau
    const pathSegs3D = [];
    for (const s of [...contour2D, ...infill2D]) {
      const a3 = [s.a[0], y, s.a[1]], b3 = [s.b[0], y, s.b[1]];
      totalExtrudeMm += Math.hypot(b3[0] - a3[0], b3[2] - a3[2]);
      pathSegs3D.push({a: a3, b: b3, kind: s.t === 'v' ? 'wall' : 'infill'});
    }
    layers.push({idx, y, layerH, contour2D, infill2D, pathSegs3D});
  }

  return {
    layerCount,
    layerH,
    bbox,
    layers,
    totalFilamentMeters: +(totalExtrudeMm / 1000).toFixed(2),
  };
}

// Trả về các đoạn sợi nhựa đã đắp và toạ độ đầu phun Nozzle tại tiến độ p ∈ [0, 1] của quá trình in 3D
export function samplePrintState(sliced, progress) {
  const p = Math.max(0, Math.min(1, progress));
  const L = sliced.layers;
  if (!L.length) return {layerIdx: 0, nozzle: [0, 0, 0], wallPairs: [], infillPairs: []};
  const exact = p * L.length;
  const fullLayers = Math.min(L.length, Math.floor(exact));
  const frac = exact - fullLayers;
  const wallPairs = [], infillPairs = [];
  let nozzle = [0, sliced.bbox.max[1] + 10, 0];

  for (let i = 0; i < fullLayers; i++) {
    for (const seg of L[i].pathSegs3D) {
      (seg.kind === 'wall' ? wallPairs : infillPairs).push([seg.a, seg.b]);
    }
    if (L[i].pathSegs3D.length) nozzle = L[i].pathSegs3D[L[i].pathSegs3D.length - 1].b;
  }
  if (fullLayers < L.length) {
    const cur = L[fullLayers].pathSegs3D;
    const stopExact = frac * cur.length;
    const stopIdx = Math.floor(stopExact);
    const segFrac = stopExact - stopIdx;
    for (let s = 0; s < stopIdx; s++) {
      (cur[s].kind === 'wall' ? wallPairs : infillPairs).push([cur[s].a, cur[s].b]);
      nozzle = cur[s].b;
    }
    if (stopIdx < cur.length && segFrac > 0.01) {
      const sg = cur[stopIdx];
      const mid = [
        sg.a[0] + (sg.b[0] - sg.a[0]) * segFrac,
        sg.a[1],
        sg.a[2] + (sg.b[2] - sg.a[2]) * segFrac,
      ];
      (sg.kind === 'wall' ? wallPairs : infillPairs).push([sg.a, mid]);
      nozzle = mid;
    }
  }
  return {
    layerIdx: Math.min(L.length - 1, fullLayers),
    nozzle,
    wallPairs,
    infillPairs,
  };
}
