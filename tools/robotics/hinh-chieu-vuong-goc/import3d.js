// Nhập file 3D (STL, OBJ, GLB/GLTF) từ máy người dùng và xuất file STL nhị phân từ mô hình trong bài.
// Hàn các đỉnh trùng (mergeVertices) trước khi trích cạnh vì file STL lưu từng tam giác rời.
import * as THREE from 'three';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries, mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {prepareMesh} from './meshproj.js';

const MAX_TRIS = 65000;

function collectGeometries(root) {
  const list = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    let g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    // chỉ giữ thuộc tính position để mergeGeometries không lỗi khi các mesh khác thuộc tính
    const clean = new THREE.BufferGeometry();
    clean.setAttribute('position', g.getAttribute('position'));
    list.push(clean);
  });
  return list;
}

export async function loadMeshFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const buf = await file.arrayBuffer();
  let geos = [];
  if (ext === 'stl') {
    const g = new STLLoader().parse(buf);
    const clean = new THREE.BufferGeometry();
    clean.setAttribute('position', g.index ? g.toNonIndexed().getAttribute('position') : g.getAttribute('position'));
    geos = [clean];
  } else if (ext === 'obj') {
    const txt = new TextDecoder('utf-8').decode(buf);
    geos = collectGeometries(new OBJLoader().parse(txt));
  } else if (ext === 'glb' || ext === 'gltf') {
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
    geos = collectGeometries(gltf.scene);
  } else {
    throw new Error('Chỉ hỗ trợ định dạng .stl, .obj, .glb, .gltf');
  }
  if (!geos.length) throw new Error('Không tìm thấy lưới tam giác 3D trong file.');

  let merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  const triCount = merged.getAttribute('position').count / 3;
  if (triCount > MAX_TRIS) {
    throw new Error(`Mô hình có ${Math.round(triCount).toLocaleString('vi-VN')} tam giác (vượt giới hạn ${MAX_TRIS.toLocaleString('vi-VN')}). Hãy giảm độ mịn khi xuất STL.`);
  }

  merged.computeBoundingBox();
  const bb = merged.boundingBox;
  const sz = new THREE.Vector3(); bb.getSize(sz);
  const maxDim = Math.max(sz.x, sz.y, sz.z);
  if (maxDim < 1e-9) throw new Error('Mô hình có kích thước bằng 0.');

  // Đưa tâm hộp bao về gốc toạ độ và quy đổi đơn vị hợp lí để vừa hộp chiếu (cạnh lớn nhất khoảng 60–110 mm)
  const center = new THREE.Vector3(); bb.getCenter(center);
  merged.translate(-center.x, -center.y, -center.z);
  let unitScale = 1, unitNote = '1:1 (mm)';
  if (maxDim < 2.5) { unitScale = 1000; if (maxDim * 1000 > 130) unitScale = 96 / maxDim; unitNote = unitScale === 1000 ? 'đổi m → mm' : `co dãn ×${unitScale.toFixed(1)}`; }
  else if (maxDim < 14) { unitScale = 10; unitNote = 'đổi cm → mm'; }
  else if (maxDim > 125) { unitScale = 100 / maxDim; unitNote = `thu nhỏ vừa hộp (×${unitScale.toFixed(2)})`; }
  if (unitScale !== 1) merged.scale(unitScale, unitScale, unitScale);

  // Hàn đỉnh trùng để các mặt kề chia sẻ cạnh chung
  const tol = Math.max(1e-4, (maxDim * unitScale) * 1e-5);
  const indexed = mergeVertices(merged, tol);
  indexed.computeVertexNormals();

  const posAttr = indexed.getAttribute('position');
  const idxAttr = indexed.getIndex();
  const pos = new Float32Array(posAttr.array);
  const idx = idxAttr ? new Uint32Array(idxAttr.array) : Uint32Array.from({length: pos.length / 3}, (_, i) => i);
  const prep = prepareMesh({pos, idx});
  const name = file.name.replace(/\.[^.]+$/, '');
  const dims = [0, 1, 2].map((a) => Math.round(prep.bbox.max[a] - prep.bbox.min[a]));
  return {name, ext: ext.toUpperCase(), tris: idx.length / 3, dims, unitNote, geometry: indexed, prep};
}

// Xuất một nhóm/mesh Three.js ra mảng byte STL nhị phân (đơn vị mm) để tải về hoặc kiểm thử vòng kín
export function exportBinarySTL(object3D) {
  const tris = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  object3D.updateMatrixWorld(true);
  object3D.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData.noPick) return;
    const g = o.geometry, pos = g.getAttribute('position'), idx = g.getIndex();
    const cnt = idx ? idx.count : pos.count;
    for (let i = 0; i < cnt; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
      ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac).normalize();
      tris.push([n.x, n.y, n.z, a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z]);
    }
  });
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, tris.length, true);
  let off = 84;
  for (const t of tris) {
    for (let k = 0; k < 12; k++) { dv.setFloat32(off, t[k], true); off += 4; }
    dv.setUint16(off, 0, true); off += 2;
  }
  return buf;
}
