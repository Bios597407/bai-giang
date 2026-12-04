// Cảnh 3D: hộp ba mặt phẳng chiếu, vật thể (CAD hoặc khối ghép), hình chiếu vẽ lên mặt phẳng, đèn chiếu, tia chiếu,
// tô sáng liên kết 3D ↔ 2D, bàn ghép khối. Toàn bộ dựng trong nhóm đơn vị mm (rig.scale = 0.001).
import * as THREE from 'three';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {createStage, MAT, setOpacity} from '../kit/stage.js';
import {hole} from '../kit/shapes.js';
import {featureEdges} from './projector.js';
import {meshFeatureEdges} from './meshproj.js';
import {buildMachinedMesh3D} from './machining.js';
import {N, UNIT, gx, gy, gz} from './voxel.js';

export const COL = {front: '#2563eb', top: '#16a34a', side: '#ea580c', ink: '#16181d', hid: '#475569', cen: '#b45309', hi: '#f97316'};
// kích thước hộp chiếu (mm)
export const BOXG = {S: 210, YB: 230, CY: 335, ZB: -105, XR: 105};
const {S, YB, CY, ZB, XR} = BOXG;
const D2R = Math.PI / 180;

const lineMat = (color, px, o = {}) => new LineMaterial({color, linewidth: px, transparent: true, opacity: 1, depthWrite: false, ...o});
function segLines(pairs, mat) {
  const pos = [];
  for (const [a, b] of pairs) pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
  const g = new LineSegmentsGeometry();
  g.setPositions(pos.length ? pos : [0, 0, 0, 0, 0, 0]);
  const l = new LineSegments2(g, mat);
  if (mat.dashed) l.computeLineDistances();
  l.visible = pos.length > 0;
  l.userData.noPick = true;
  return l;
}

function planeTex(code, sub, hex) {
  const W = 512, cv = document.createElement('canvas');
  cv.width = W; cv.height = W;
  const g = cv.getContext('2d');
  g.fillStyle = '#fdfdfb'; g.fillRect(0, 0, W, W);
  const st = W / 21;
  g.strokeStyle = 'rgba(29,27,22,.06)'; g.lineWidth = 1;
  for (let i = 1; i < 21; i++) { g.beginPath(); g.moveTo(i * st, 0); g.lineTo(i * st, W); g.stroke(); g.beginPath(); g.moveTo(0, i * st); g.lineTo(W, i * st); g.stroke(); }
  g.strokeStyle = hex; g.globalAlpha = 0.55; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, W - 6); g.globalAlpha = 1;
  g.fillStyle = hex; g.font = '700 30px "Be Vietnam Pro",system-ui,sans-serif'; g.fillText(code, 20, 44);
  g.fillStyle = '#5b6472'; g.font = '600 19px "Be Vietnam Pro",system-ui,sans-serif'; g.fillText(sub, 70, 42);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// lưới khối của một vật CAD: mỗi khối cộng là một hình đùn; lỗ trụ xuyên đúng trục đùn thì khoét luôn vào hình
function cadMesh(solid, mat) {
  const grp = new THREE.Group();
  const holesFor = (axis, rect, range) => (solid.sub || []).filter((c) => c.k === 'cyl' && c.axis === axis && c.t[0] <= range[0] + 0.01 && c.t[1] >= range[1] - 0.01)
    .map((c) => ({c, ok: true})).filter(({c}) => {
      const [u, v] = axis === 'x' ? [c.c[2], c.c[1]] : axis === 'y' ? [c.c[0], c.c[2]] : [c.c[0], c.c[1]];
      return u - c.r > rect[0] && u + c.r < rect[2] && v - c.r > rect[1] && v + c.r < rect[3];
    }).map(({c}) => c);
  for (const P of solid.add) {
    let geo;
    if (P.k === 'prism') {
      const sh = new THREE.Shape(P.poly.map(([x, y]) => new THREE.Vector2(x, y)));
      geo = new THREE.ExtrudeGeometry(sh, {depth: P.z[1] - P.z[0], bevelEnabled: false});
      geo.translate(0, 0, P.z[0]);
    } else if (P.k === 'box') {
      const [x0, y0, z0] = P.min, [x1, y1, z1] = P.max;
      // chọn trục đùn: trục có lỗ xuyên (nếu có), mặc định Z
      let axis = 'z', hs = [];
      for (const ax of ['x', 'y', 'z']) {
        const rect = ax === 'x' ? [z0, y0, z1, y1] : ax === 'y' ? [x0, z0, x1, z1] : [x0, y0, x1, y1];
        const range = ax === 'x' ? [x0, x1] : ax === 'y' ? [y0, y1] : [z0, z1];
        const h = holesFor(ax, rect, range);
        if (h.length) { axis = ax; hs = h; break; }
      }
      const sh = new THREE.Shape();
      if (axis === 'z') {
        sh.moveTo(x0, y0); sh.lineTo(x1, y0); sh.lineTo(x1, y1); sh.lineTo(x0, y1); sh.closePath();
        for (const c of hs) sh.holes.push(hole(c.c[0], c.c[1], c.r, 48));
        geo = new THREE.ExtrudeGeometry(sh, {depth: z1 - z0, bevelEnabled: false, curveSegments: 48});
        geo.translate(0, 0, z0);
      } else if (axis === 'y') {
        // hình (sx, sy) = (x, −z), đùn theo +Z rồi xoay −90° quanh X: (x, y, z) → (x, z, −y)
        sh.moveTo(x0, -z1); sh.lineTo(x1, -z1); sh.lineTo(x1, -z0); sh.lineTo(x0, -z0); sh.closePath();
        for (const c of hs) sh.holes.push(hole(c.c[0], -c.c[2], c.r, 48));
        geo = new THREE.ExtrudeGeometry(sh, {depth: y1 - y0, bevelEnabled: false, curveSegments: 48});
        geo.rotateX(-Math.PI / 2); geo.translate(0, y0, 0);
      } else {
        // hình (sx, sy) = (−z, y), đùn theo +Z rồi xoay +90° quanh Y: (x, y, z) → (z, y, −x)
        sh.moveTo(-z1, y0); sh.lineTo(-z0, y0); sh.lineTo(-z0, y1); sh.lineTo(-z1, y1); sh.closePath();
        for (const c of hs) sh.holes.push(hole(-c.c[2], c.c[1], c.r, 48));
        geo = new THREE.ExtrudeGeometry(sh, {depth: x1 - x0, bevelEnabled: false, curveSegments: 48});
        geo.rotateY(Math.PI / 2); geo.translate(x0, 0, 0);
      }
    }
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true; m.userData.part = 'solid';
    grp.add(m);
  }
  return grp;
}

export function createScene3D(canvas) {
  const st = createStage({canvas, extent: 0.42, grid: 0.02, fade: 2.6, fov: 30});
  st.ground.position.y = 0; // sàn studio ở y = 0, hộp chiếu đặt trên giá cao 230 mm
  const scene = st.scene;
  const rig = new THREE.Group(); rig.scale.setScalar(0.001); scene.add(rig);
  const lineMats = [];
  const LM = (c, px, o) => { const m = lineMat(c, px, o); lineMats.push(m); return m; };

  // ---------------------------------------------------------------- giá đỡ (cho hộp chiếu không lơ lửng)
  {
    const m = MAT.satin('#d9dde3');
    const post = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, YB - 4, 24), m);
    post.position.set(0, (YB - 4) / 2, 0); post.castShadow = true;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(60, 64, 6, 48), m);
    foot.position.set(0, 3, 0); foot.castShadow = true; foot.receiveShadow = true;
    rig.add(post, foot);
  }

  // ---------------------------------------------------------------- mặt phẳng chiếu
  const pmat = (code, sub, hex) => new THREE.MeshStandardMaterial({map: planeTex(code, sub, hex), roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.96, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1});
  const matP = {front: pmat('P₁', 'HÌNH CHIẾU ĐỨNG', COL.front), top: pmat('P₂', 'HÌNH CHIẾU BẰNG', COL.top), side: pmat('P₃', 'HÌNH CHIẾU CẠNH', COL.side)};
  const geoP = new THREE.PlaneGeometry(S, S);
  const P1 = new THREE.Group(); P1.position.set(0, CY, ZB); rig.add(P1);
  const mP1 = new THREE.Mesh(geoP, matP.front); mP1.receiveShadow = true; mP1.userData.part = 'p1'; P1.add(mP1);
  const dP1 = new THREE.Group(); dP1.position.z = 0.6; P1.add(dP1);

  const H2 = new THREE.Group(); H2.position.set(0, YB, ZB); rig.add(H2);
  const P2 = new THREE.Group(); P2.position.set(0, 0, S / 2); P2.rotation.x = -Math.PI / 2; H2.add(P2);
  const mP2 = new THREE.Mesh(geoP, matP.top); mP2.receiveShadow = true; mP2.userData.part = 'p2'; P2.add(mP2);
  const dP2 = new THREE.Group(); dP2.position.z = 0.6; P2.add(dP2);

  const H3 = new THREE.Group(); H3.position.set(XR, CY, ZB); rig.add(H3);
  const P3 = new THREE.Group(); P3.position.set(0, 0, S / 2); P3.rotation.y = -Math.PI / 2; H3.add(P3);
  const mP3 = new THREE.Mesh(geoP, matP.side); mP3.receiveShadow = true; mP3.userData.part = 'p3'; P3.add(mP3);
  const dP3 = new THREE.Group(); dP3.position.z = 0.6; P3.add(dP3);

  // tay nắm ở mép ngoài P₂, P₃ (gợi ý "kéo được")
  const gripMat = new THREE.MeshStandardMaterial({color: '#1f2937', roughness: 0.4});
  const grip2 = new THREE.Mesh(new THREE.CapsuleGeometry(3.2, 60, 6, 16), gripMat); grip2.rotation.z = Math.PI / 2; grip2.position.set(0, -S / 2 - 1, 2); grip2.userData.part = 'p2'; grip2.userData.isGrip = true; P2.add(grip2);
  const grip3 = new THREE.Mesh(new THREE.CapsuleGeometry(3.2, 60, 6, 16), gripMat); grip3.position.set(S / 2 + 1, 0, 2); grip3.userData.part = 'p3'; grip3.userData.isGrip = true; P3.add(grip3);

  const axMat = new THREE.MeshStandardMaterial({color: '#111827', roughness: 0.35, metalness: 0.2});
  const axX = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, S + 10, 16), axMat); axX.rotation.z = Math.PI / 2; axX.position.set(0, YB, ZB);
  const axZ = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, S + 10, 16), axMat); axZ.position.set(XR, CY, ZB);
  rig.add(axX, axZ);

  // nét hình chiếu trên mặt phẳng
  const drawMats = {};
  const drawGroups = {front: dP1, top: dP2, side: dP3};
  const mapLocal = {front: (u, v) => [u, v, 0], top: (u, v) => [u, -v, 0], side: (u, v) => [u, v, 0]};
  for (const k of ['front', 'top', 'side']) {
    drawMats[k] = {
      v: LM(COL.ink, 2.2),
      h: LM(COL.hid, 1.5, {dashed: true, dashSize: 3.2, gapSize: 2.0}),
      c: LM(COL.cen, 1.1, {dashed: true, dashSize: 7, gapSize: 2.2}),
      x: LM(COL.hi, 4.5),
    };
  }
  let viewsNow = null;
  function setDrawings(views) {
    viewsNow = views;
    for (const k of ['front', 'top', 'side']) {
      const g = drawGroups[k]; g.clear();
      const L = views ? views[k] : [];
      const f = mapLocal[k];
      for (const t of ['v', 'h', 'c']) {
        const ls = segLines(L.filter((l) => l.t === t).map((l) => [f(...l.a), f(...l.b)]), drawMats[k][t]);
        ls.position.z = t === 'v' ? 0.3 : t === 'h' ? 0.2 : 0.1;
        ls.renderOrder = 5; // vẽ sau mặt phẳng (trong suốt), nếu không mặt phẳng vẽ đè lên nét
        g.add(ls);
      }
      const hi = segLines([], drawMats[k].x); hi.position.z = 0.5; hi.name = 'hi'; hi.renderOrder = 6; g.add(hi);
    }
    dirty();
  }
  function setPlaneHighlight(byView /* {front:[[a,b]..]} 2D */) {
    for (const k of ['front', 'top', 'side']) {
      const g = drawGroups[k], old = g.getObjectByName('hi');
      if (old) g.remove(old);
      const f = mapLocal[k];
      const hi = segLines((byView?.[k] || []).map(([a, b]) => [f(...a), f(...b)]), drawMats[k].x); hi.position.z = 0.5; hi.name = 'hi'; hi.renderOrder = 6; g.add(hi);
    }
    dirty();
  }

  // ---------------------------------------------------------------- vật thể
  const obj = new THREE.Group(); obj.position.set(0, CY, 0); rig.add(obj);
  const orient = new THREE.Group(); obj.add(orient);
  const solidMat = MAT.satin('#c9d2de'); solidMat.polygonOffset = true; solidMat.polygonOffsetFactor = 1; solidMat.polygonOffsetUnits = 1; solidMat.side = THREE.DoubleSide;
  const edgeMat = LM('#1b1f27', 1.6);
  const hiMat = LM(COL.hi, 5, {depthTest: false});
  const hiGroup = new THREE.Group(); hiGroup.renderOrder = 10; obj.add(hiGroup);
  let solidMeshes = [];
  let mode = 'cad';

  function setCAD(model, prep, R) {
    mode = 'cad';
    orient.clear(); voxGroup.visible = false; plate.visible = false; ghost.visible = false;
    const m = cadMesh(model.solid, solidMat);
    orient.add(m);
    orient.add(segLines(featureEdges(prep), edgeMat));
    solidMeshes = m.children;
    setOrientation(R);
  }
  function setCustomMesh(geometry, prep, R) {
    mode = 'mesh';
    orient.clear(); voxGroup.visible = false; plate.visible = false; ghost.visible = false;
    const m = new THREE.Mesh(geometry, solidMat);
    m.castShadow = true; m.receiveShadow = true; m.userData.part = 'solid';
    orient.add(m);
    orient.add(segLines(meshFeatureEdges(prep), edgeMat));
    solidMeshes = [m];
    setOrientation(R);
  }
  function setMachined(stock, ops, prep, R) {
    mode = 'machined';
    orient.clear(); voxGroup.visible = false; plate.visible = false; ghost.visible = false;
    const grp = buildMachinedMesh3D(stock, ops, solidMat);
    orient.add(grp);
    orient.add(segLines(featureEdges(prep), edgeMat));
    solidMeshes = grp.children.filter((c) => c.userData.part === 'solid');
    setOrientation(R);
  }
  function setOrientation(R) {
    const M = new THREE.Matrix4().set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
    orient.quaternion.setFromRotationMatrix(M);
    dirty();
  }

  // khối ghép
  const voxGroup = new THREE.Group(); obj.add(voxGroup);
  const voxMat = MAT.satin('#c9d2de'); voxMat.polygonOffset = true; voxMat.polygonOffsetFactor = 1; voxMat.polygonOffsetUnits = 1; voxMat.side = THREE.DoubleSide;
  const voxGeo = new THREE.BoxGeometry(UNIT, UNIT, UNIT);
  const plateTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 500;
    const g = cv.getContext('2d'); g.fillStyle = '#eef2f7'; g.fillRect(0, 0, 500, 500);
    g.strokeStyle = '#94a3b8'; g.lineWidth = 3;
    for (let i = 0; i <= N; i++) { const p = (i / N) * 500; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 500); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(500, p); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(N * UNIT, 3, N * UNIT), [0, 1, 2, 3, 4, 5].map((i) => (i === 2 ? new THREE.MeshStandardMaterial({map: plateTex, roughness: 0.8, transparent: true, opacity: 0.92}) : new THREE.MeshStandardMaterial({color: '#cbd5e1', transparent: true, opacity: 0.92}))));
  plate.position.set(0, gy(0) - 1.5, 0); plate.userData.part = 'plate'; plate.receiveShadow = true; plate.visible = false; obj.add(plate);
  const ghost = new THREE.Mesh(voxGeo, new THREE.MeshStandardMaterial({color: '#22c55e', transparent: true, opacity: 0.35, depthWrite: false}));
  ghost.visible = false; obj.add(ghost);
  let voxCells = [];
  function setVoxels(analysis, {plateOn = true, ghostTarget = null} = {}) {
    mode = 'vox';
    orient.clear(); solidMeshes = [];
    voxGroup.clear(); voxGroup.visible = true; plate.visible = plateOn;
    voxCells = analysis.cells;
    for (const [i, j, k] of analysis.cells) {
      const m = new THREE.Mesh(voxGeo, voxMat);
      m.position.set(gx(i) + UNIT / 2, gy(j) + UNIT / 2, gz(k) + UNIT / 2);
      m.castShadow = true; m.receiveShadow = true; m.userData.part = 'vox'; m.userData.cell = [i, j, k];
      voxGroup.add(m);
    }
    voxGroup.add(segLines(analysis.edges3, edgeMat));
    if (ghostTarget) {
      const gm = new THREE.MeshStandardMaterial({color: '#60a5fa', transparent: true, opacity: 0.22, depthWrite: false});
      for (const [i, j, k] of ghostTarget) { const m = new THREE.Mesh(voxGeo, gm); m.position.set(gx(i) + UNIT / 2, gy(j) + UNIT / 2, gz(k) + UNIT / 2); m.userData.noPick = true; voxGroup.add(m); }
    }
    dirty();
  }
  function setGhost(cell) {
    ghost.visible = !!cell;
    if (cell) ghost.position.set(gx(cell[0]) + UNIT / 2, gy(cell[1]) + UNIT / 2, gz(cell[2]) + UNIT / 2);
    dirty();
  }
  function setSolidVisible(on) { obj.visible = on; dirty(); }

  function highlight3(pairs) {
    hiGroup.clear();
    if (pairs && pairs.length) hiGroup.add(segLines(pairs, hiMat));
    dirty();
  }

  // ---------------------------------------------------------------- lớp gia sư: khối che (đỏ), tia nhìn (xanh = thấy, đỏ = bị chặn)
  const tutorGroup = new THREE.Group(); obj.add(tutorGroup);
  const occMat = new THREE.MeshBasicMaterial({color: '#ef4444', transparent: true, opacity: 0.3, depthWrite: false});
  const occEdge = LM('#dc2626', 2.4, {depthTest: false});
  const rayOk = LM('#16a34a', 3.2, {depthTest: false});
  const rayBad = LM('#dc2626', 3.2, {depthTest: false, dashed: true, dashSize: 4, gapSize: 2.4});
  const tipMat = new THREE.MeshBasicMaterial({color: '#16a34a', depthTest: false});
  function setTutor(t) {
    tutorGroup.clear();
    if (t) {
      const pairs = [];
      for (const [i, j, k] of t.occ || []) {
        const x0 = gx(i), y0 = gy(j), z0 = gz(k), x1 = x0 + UNIT, y1 = y0 + UNIT, z1 = z0 + UNIT;
        const m = new THREE.Mesh(voxGeo, occMat); m.scale.setScalar(1.06); m.position.set(x0 + UNIT / 2, y0 + UNIT / 2, z0 + UNIT / 2); m.userData.noPick = true; m.renderOrder = 8; tutorGroup.add(m);
        const c = (a, b, d) => [a ? x1 : x0, b ? y1 : y0, d ? z1 : z0];
        for (let p = 0; p < 2; p++) for (let q = 0; q < 2; q++) pairs.push([c(0, p, q), c(1, p, q)], [c(p, 0, q), c(p, 1, q)], [c(p, q, 0), c(p, q, 1)]);
      }
      if (pairs.length) { const l = segLines(pairs, occEdge); l.renderOrder = 9; tutorGroup.add(l); }
      if (t.ray) {
        const l = segLines([[t.ray.a, t.ray.b]], t.ray.blocked ? rayBad : rayOk); l.renderOrder = 11; tutorGroup.add(l);
        if (!t.ray.blocked) { // mũi tên về phía người nhìn
          const dir = new THREE.Vector3(...t.ray.b).sub(new THREE.Vector3(...t.ray.a)).normalize();
          const cone = new THREE.Mesh(new THREE.ConeGeometry(3, 9, 16), tipMat); cone.position.set(...t.ray.b); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); cone.renderOrder = 11; cone.userData.noPick = true; tutorGroup.add(cone);
        }
      }
    }
    dirty();
  }

  // ---------------------------------------------------------------- dao cắt ảo 3D (clipping plane + tấm dao viền cam + gạch 45° tại vết cắt)
  const cutGroup = new THREE.Group(); obj.add(cutGroup);
  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  const knifeMat = new THREE.MeshBasicMaterial({color: '#fb923c', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false});
  const knifeBorderMat = LM('#ea580c', 2.0, {dashed: true, dashSize: 5, gapSize: 3});
  const cutHatchMat = LM('#c2410c', 1.8, {depthTest: true});
  const cutContourMat = LM('#9a3412', 3.0, {depthTest: true});

  function setSection3D(sec) {
    cutGroup.clear();
    if (!sec) {
      solidMat.clippingPlanes = [];
      voxMat.clippingPlanes = [];
      edgeMat.clippingPlanes = [];
      solidMat.needsUpdate = true; voxMat.needsUpdate = true;
      dirty();
      return;
    }
    const {planeKey, pos, hatch3D, contour3D} = sec;
    if (planeKey === 'front') clipPlane.set(new THREE.Vector3(0, 0, -1), pos * 0.001);
    else if (planeKey === 'top') clipPlane.set(new THREE.Vector3(0, -1, 0), (CY + pos) * 0.001);
    else clipPlane.set(new THREE.Vector3(1, 0, 0), -pos * 0.001);

    solidMat.clippingPlanes = [clipPlane];
    voxMat.clippingPlanes = [clipPlane];
    edgeMat.clippingPlanes = [clipPlane];
    solidMat.needsUpdate = true; voxMat.needsUpdate = true;

    // Tấm dao cắt trong suốt kích thước 144 × 124 mm
    const kw = 72, kh = 62;
    const kp = new THREE.Mesh(new THREE.PlaneGeometry(kw * 2, kh * 2), knifeMat);
    kp.userData.noPick = true; kp.renderOrder = 7;
    let bCorners;
    if (planeKey === 'front') {
      kp.position.set(0, 0, pos);
      bCorners = [[-kw, -kh, pos], [kw, -kh, pos], [kw, kh, pos], [-kw, kh, pos]];
    } else if (planeKey === 'top') {
      kp.rotation.x = -Math.PI / 2; kp.position.set(0, pos, 0);
      bCorners = [[-kw, pos, -kh], [kw, pos, -kh], [kw, pos, kh], [-kw, pos, kh]];
    } else {
      kp.rotation.y = Math.PI / 2; kp.position.set(pos, 0, 0);
      bCorners = [[pos, -kh, -kw], [pos, kh, -kw], [pos, kh, kw], [pos, -kh, kw]];
    }
    cutGroup.add(kp);
    const borderPairs = bCorners.map((c, i) => [c, bCorners[(i + 1) % 4]]);
    const kb = segLines(borderPairs, knifeBorderMat); kb.renderOrder = 8; cutGroup.add(kb);

    // Gạch 45° và đường bao thiết diện nổi nhẹ 0.25 mm về phía người nhìn để không trùng mặt cắt
    const off = planeKey === 'front' ? [0, 0, 0.25] : planeKey === 'top' ? [0, 0.25, 0] : [-0.25, 0, 0];
    const shift = (pairs) => pairs.map(([a, b]) => [[a[0] + off[0], a[1] + off[1], a[2] + off[2]], [b[0] + off[0], b[1] + off[1], b[2] + off[2]]]);
    if (hatch3D && hatch3D.length) { const hl = segLines(shift(hatch3D), cutHatchMat); hl.renderOrder = 9; cutGroup.add(hl); }
    if (contour3D && contour3D.length) { const cl = segLines(shift(contour3D), cutContourMat); cl.renderOrder = 10; cutGroup.add(cl); }
    dirty();
  }

  // ---------------------------------------------------------------- mô phỏng đầu phun máy in 3D (Z-Slicer & FDM Nozzle)
  const printGroup = new THREE.Group(); obj.add(printGroup);
  const prWallMat = LM('#ea580c', 2.4);
  const prInfillMat = LM('#d97706', 1.3);
  const nozzleHead = new THREE.Group();
  {
    const brass = new THREE.MeshStandardMaterial({color: '#f59e0b', roughness: 0.32, metalness: 0.4}), blk = MAT.dark();
    const tip = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7, 20), brass);
    tip.rotation.x = Math.PI; tip.position.y = 3.5; tip.userData.noPick = true;
    const heat = new THREE.Mesh(new THREE.BoxGeometry(11, 8, 11), brass);
    heat.position.y = 11; heat.userData.noPick = true;
    const sink = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 16, 20), blk);
    sink.position.y = 23; sink.userData.noPick = true;
    nozzleHead.add(tip, heat, sink);
  }
  function setPrint3D(st3d) {
    printGroup.clear();
    if (!st3d) { dirty(); return; }
    if (st3d.wallPairs?.length) { const wl = segLines(st3d.wallPairs, prWallMat); wl.renderOrder = 8; printGroup.add(wl); }
    if (st3d.infillPairs?.length) { const il = segLines(st3d.infillPairs, prInfillMat); il.renderOrder = 7; printGroup.add(il); }
    if (st3d.nozzle) {
      nozzleHead.position.set(st3d.nozzle[0], st3d.nozzle[1], st3d.nozzle[2]);
      printGroup.add(nozzleHead);
    }
    dirty();
  }

  // ---------------------------------------------------------------- tia chiếu & đèn chiếu
  const rayGroup = new THREE.Group(); obj.add(rayGroup);
  const rayMats = {front: LM(COL.front, 1.3, {dashed: true, dashSize: 4, gapSize: 3}), top: LM(COL.top, 1.3, {dashed: true, dashSize: 4, gapSize: 3}), side: LM(COL.side, 1.3, {dashed: true, dashSize: 4, gapSize: 3})};
  const target = {front: (p) => [p[0], p[1], ZB], top: (p) => [p[0], YB - CY, p[2]], side: (p) => [XR, p[1], p[2]]};
  let rayPts = {front: [], top: [], side: []};
  function setRayPoints(pts) { rayPts = pts; buildRays(); }
  function buildRays() {
    rayGroup.clear();
    for (const k of ['front', 'top', 'side']) {
      const pairs = rayPts[k].map((p) => [p, target[k](p)]);
      const l = segLines(pairs, rayMats[k]); l.name = k; l.renderOrder = 4; rayGroup.add(l);
    }
    dirty();
  }
  const beamMats = {};
  const beams = {};
  for (const k of ['front', 'top', 'side']) {
    beamMats[k] = new THREE.MeshBasicMaterial({color: COL[k], transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide});
    beams[k] = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), beamMats[k]); beams[k].visible = false; beams[k].userData.noPick = true;
    obj.add(beams[k]);
  }
  function setBeamBox(bb) { // bb: hộp bao vật (mm, quanh tâm vật)
    const [x0, y0, z0] = bb.min, [x1, y1, z1] = bb.max;
    const b = beams;
    b.front.scale.set(x1 - x0, y1 - y0, z0 - ZB); b.front.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + ZB) / 2);
    b.top.scale.set(x1 - x0, y0 - (YB - CY), z1 - z0); b.top.position.set((x0 + x1) / 2, (y0 + YB - CY) / 2, (z0 + z1) / 2);
    b.side.scale.set(XR - x1, y1 - y0, z1 - z0); b.side.position.set((x1 + XR) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }

  // ---------------------------------------------------------------- trạng thái hiển thị (gọi mỗi khung)
  const vis = {unfold: 0, xray: 0, rays: true, focus: null, reveal: {front: 1, top: 1, side: 1}, beam: {front: 0, top: 0, side: 0}, hidden: true};
  function applyVis() {
    const r = vis.unfold * D2R;
    H2.rotation.x = r; H3.rotation.y = r;
    const fold = Math.max(0, 1 - vis.unfold / 40);
    const op = (1 - vis.xray * 0.75) * (0.15 + 0.85 * fold);
    for (const m of [solidMat, voxMat]) setOpacity(m, op, op > 0.7);
    edgeMat.opacity = 0.25 + 0.75 * fold;
    for (const k of ['front', 'top', 'side']) {
      const on = !vis.focus || vis.focus === k;
      const rv = vis.reveal[k];
      drawMats[k].v.opacity = rv * (on ? 1 : 0.3);
      drawMats[k].h.opacity = vis.hidden ? rv * (on ? 0.95 : 0.25) : 0;
      drawMats[k].c.opacity = rv * (on ? 0.85 : 0.25);
      drawMats[k].v.color.set(vis.focus === k ? COL[k] : COL.ink);
      matP[k].opacity = on ? 0.96 : 0.55;
      const rl = rayGroup.getObjectByName(k);
      if (rl) { rl.visible = vis.rays && fold > 0.05 && (on || !vis.focus); rayMats[k].opacity = 0.85 * fold * (vis.beam[k] > 0 ? 1 : rv); }
      beams[k].visible = vis.beam[k] > 0.01 && fold > 0.05;
      beamMats[k].opacity = 0.2 * vis.beam[k];
    }
  }

  // ---------------------------------------------------------------- camera
  const VIEWS = {
    hero: {t: [0.005, 0.32, -0.01], az: -36, el: 22, d: 0.8},
    front: {t: [0, 0.335, 0], az: 0, el: 2, d: 0.7},
    top: {t: [0, 0.335, 0], az: 0, el: 86, d: 0.72},
    side: {t: [0, 0.335, 0], az: -90, el: 2, d: 0.7},
    flat: {t: [0.105, 0.23, -0.105], az: 0, el: 0, d: 1.3},
    build: {t: [0, 0.32, 0], az: -32, el: 32, d: 0.55},
  };
  const cam = {t: [...VIEWS.hero.t], az: VIEWS.hero.az, el: VIEWS.hero.el, d: VIEWS.hero.d};
  let goal = null;
  function setView(name) { const v = VIEWS[name]; if (!v) return; goal = {t: [...v.t], az: v.az, el: v.el, d: v.d}; dirty(); }
  function orbit(dx, dy) { goal = null; cam.az -= dx * 0.3; cam.el = Math.max(-10, Math.min(88, cam.el + dy * 0.3)); dirty(); }
  function zoom(k) { goal = null; cam.d = Math.max(0.16, Math.min(2.2, cam.d * k)); dirty(); }
  // dịch tâm nhìn (mét) theo màn hình: kéo phải/xuống = vật đi theo tay
  function pan(dx, dy) {
    goal = null;
    const a = cam.az * D2R, e = cam.el * D2R, s = cam.d * 0.0012;
    const right = [Math.cos(a), 0, -Math.sin(a)], up = [-Math.sin(e) * Math.sin(a), Math.cos(e), -Math.sin(e) * Math.cos(a)];
    for (let i = 0; i < 3; i++) cam.t[i] += (-right[i] * dx + up[i] * dy) * s;
    cam.t[1] = Math.max(0.1, Math.min(0.6, cam.t[1]));
    dirty();
  }

  // ---------------------------------------------------------------- khung hình
  let need = 2, size = {w: 0, h: 0}, lowSpec = false;
  function dirty() { need = Math.max(need, 2); }
  function resize(w, h) {
    if (w === size.w && h === size.h) return;
    size = {w, h};
    st.resize(w, h, lowSpec ? 1 : Math.min(2, devicePixelRatio || 1));
    for (const m of lineMats) m.resolution.set(w, h);
    dirty();
  }
  function setLowSpec(on) {
    lowSpec = !!on;
    st.renderer.shadowMap.enabled = !lowSpec;
    st.sun.castShadow = !lowSpec;
    st.setQuality(lowSpec ? {samples: 0, ao: false, shadow: 512} : {samples: 8, ao: true, shadow: 2048});
    if (size.w > 0 && size.h > 0) st.resize(size.w, size.h, lowSpec ? 1 : Math.min(2, devicePixelRatio || 1));
    dirty();
  }
  function frame(anim) {
    if (goal) {
      const k = 0.14;
      for (let i = 0; i < 3; i++) cam.t[i] += (goal.t[i] - cam.t[i]) * k;
      let da = ((goal.az - cam.az + 540) % 360) - 180;
      cam.az += da * k; cam.el += (goal.el - cam.el) * k; cam.d += (goal.d - cam.d) * k;
      if (Math.abs(da) < 0.05 && Math.abs(goal.el - cam.el) < 0.05 && Math.abs(goal.d - cam.d) < 0.0005) goal = null;
      need = 2;
    }
    if (!anim && need <= 0) return;
    need--;
    applyVis();
    st.frame({tx: cam.t[0], ty: cam.t[1], tz: cam.t[2], az: cam.az * D2R, el: cam.el * D2R, d: cam.d, sx: 0, sy: 0}, new THREE.Vector3(cam.t[0], 0.2, cam.t[2]));
  }

  // ---------------------------------------------------------------- chọn đối tượng
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, st.camera);
    const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
    const hits = rc.intersectObjects(rig.children, true).filter((h) => h.object.isMesh && !h.object.userData.noPick && h.object.userData.part && shown(h.object));
    for (const h of hits) {
      const part = h.object.userData.part;
      if ((part === 'solid' || part === 'vox') && (solidMat.opacity < 0.3 && voxMat.opacity < 0.3)) continue;
      const pLocal = obj.worldToLocal(h.point.clone()).divideScalar(1); // mm quanh tâm vật (obj nằm trong rig có scale 0.001 → worldToLocal ra mm)
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
      return {part, isGrip: !!h.object.userData.isGrip, point: [pLocal.x, pLocal.y, pLocal.z], normal: n ? [n.x, n.y, n.z] : null, cell: h.object.userData.cell || null};
    }
    return null;
  }
  // điểm trên mặt phẳng y = const (mm, quanh tâm vật) dưới con trỏ
  function rayToPlaneY(cx, cy, yMM) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    rc.setFromCamera(ndc, st.camera);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(CY + yMM) * 0.001), out = new THREE.Vector3();
    if (!rc.ray.intersectPlane(pl, out)) return null;
    const p = obj.worldToLocal(out);
    return [p.x, p.y, p.z];
  }
  // chiếu điểm 3D (mm quanh tâm vật) ra toạ độ màn hình của canvas
  function toScreen(p) {
    const v = new THREE.Vector3(p[0], p[1], p[2]); obj.localToWorld(v); v.project(st.camera);
    const r = canvas.getBoundingClientRect();
    return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
  }

  return {
    st, vis, VIEWS, cam, frame, resize, dirty, setView, orbit, zoom, pan, pick, rayToPlaneY, toScreen,
    setCAD, setCustomMesh, setMachined, setOrientation, setVoxels, setGhost, setDrawings, setPlaneHighlight, highlight3, setRayPoints, setBeamBox, setSolidVisible, setTutor, setSection3D, setPrint3D, setLowSpec,
    obj, orient, voxGroup,
    get mode() { return mode; }, get views() { return viewsNow; }, get lowSpec() { return lowSpec; },
  };
}
