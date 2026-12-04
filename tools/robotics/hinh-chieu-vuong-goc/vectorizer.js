// Bắt nét tự động từ ảnh chụp bản vẽ 3 hình chiếu (Auto-Snap Vectorizer):
//   1. Đọc điểm ảnh sang thang xám và lọc ngưỡng thích nghi cục bộ (Bradley–Roth bằng ảnh tích phân) để khử bóng râm khi chụp vở/SGK.
//   2. Tự động tách 3 vùng hình chiếu (Đứng: trên-trái, Cạnh: trên-phải, Bằng: dưới-trái) và tìm khung bao mực đen của từng hình.
//   3. Quét mật độ điểm đen và chu kỳ đứt quãng dọc theo từng đoạn cạnh lưới để phân loại: không nét / nét liền ('v') / nét đứt ('h').
import {mergeUnits} from './voxel.js';

// Lọc ngưỡng thích nghi cục bộ trên mảng xám lum (W × H) → Uint8Array (1 = mực đen, 0 = giấy trắng)
export function adaptiveThreshold(lum, W, H, winRadius = 14, dropRatio = 0.13) {
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += lum[y * W + x];
      S[(y + 1) * (W + 1) + (x + 1)] = S[y * (W + 1) + (x + 1)] + row;
    }
  }
  const bin = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - winRadius), y1 = Math.min(H - 1, y + winRadius);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - winRadius), x1 = Math.min(W - 1, x + winRadius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum = S[(y1 + 1) * (W + 1) + (x1 + 1)] - S[y0 * (W + 1) + (x1 + 1)] - S[(y1 + 1) * (W + 1) + x0] + S[y0 * (W + 1) + x0];
      bin[y * W + x] = lum[y * W + x] < (sum / area) * (1 - dropRatio) ? 1 : 0;
    }
  }
  return bin;
}

function tightBox(bin, W, rx0, ry0, rx1, ry1) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cnt = 0;
  for (let y = ry0; y <= ry1; y++) {
    for (let x = rx0; x <= rx1; x++) {
      if (bin[y * W + x]) {
        cnt++;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  return cnt >= 18 && x1 - x0 >= 12 && y1 - y0 >= 12 ? {x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cnt} : null;
}

// Tìm rãnh trắng nhất trong khoảng [lo..hi] để tách hai hình chiếu cạnh nhau
function bestGap(hist, lo, hi) {
  let best = Math.round((lo + hi) / 2), minVal = Infinity;
  for (let i = Math.max(0, Math.floor(lo)); i <= Math.min(hist.length - 1, Math.ceil(hi)); i++) {
    // làm trơn 5 điểm lân cận
    let s = 0;
    for (let d = -2; d <= 2; d++) s += hist[Math.max(0, Math.min(hist.length - 1, i + d))];
    if (s < minVal) { minVal = s; best = i; }
  }
  return best;
}

// Trích đoạn đơn vị từ ma trận nhị phân bin (W × H) cho 3 hình chiếu với kích thước lưới G × G tối đa
export function vectorizeBinaryViews(bin, W, H, gridSize = 4) {
  // Bỏ viền mép ngoài 3% (tránh khung giấy A4 nếu người dùng chụp cả khung)
  const mx = Math.round(W * 0.03), my = Math.round(H * 0.03);
  const full = tightBox(bin, W, mx, my, W - 1 - mx, H - 1 - my);
  if (!full) return {ok: false, msg: 'Ảnh quá trắng hoặc chưa thấy nét vẽ rõ.', multi: {front: [], top: [], side: []}};

  // Chiếu mật độ ngang & dọc trong vùng có mực để tìm rãnh phân cách giữa Đứng / Bằng (ngang) và Đứng / Cạnh (dọc)
  const colHist = new Int32Array(W), rowHist = new Int32Array(H);
  for (let y = full.y0; y <= full.y1; y++) {
    for (let x = full.x0; x <= full.x1; x++) {
      if (bin[y * W + x]) { colHist[x]++; rowHist[y]++; }
    }
  }
  const splitX = bestGap(colHist, full.x0 + full.w * 0.28, full.x0 + full.w * 0.75);
  const splitY = bestGap(rowHist, full.y0 + full.h * 0.28, full.y0 + full.h * 0.75);

  const bFront = tightBox(bin, W, full.x0, full.y0, splitX, splitY);
  const bTop   = tightBox(bin, W, full.x0, splitY, splitX, full.y1);
  const bSide  = tightBox(bin, W, splitX, full.y0, full.x1, splitY);

  if (!bFront && !bTop) {
    return {ok: false, msg: 'Chưa tách được các vùng hình chiếu riêng biệt trên ảnh.', multi: {front: [], top: [], side: []}};
  }

  // Ước lượng bước 1 ô lưới (px): chiều dài hình chiếu đứng fit vào spanL ô (≤ gridSize)
  const refW = bFront ? bFront.w : bTop.w;
  const refH = bFront ? bFront.h : (bSide ? bSide.h : refW);
  const refD = bTop ? bTop.h : (bSide ? bSide.w : refW);
  const maxRef = Math.max(refW, refH, refD);
  // chọn số ô của cạnh dài nhất (ưu tiên 3 hoặc gridSize tuỳ tỉ lệ)
  // Tìm số ô n ∈ [2..gridSize] cho cạnh dài nhất sao cho cả 3 kích thước đều gần bội nguyên nhất (sai số nhỏ nhất)
  let bestCellPx = maxRef / Math.min(gridSize, 3), minErr = Infinity;
  for (let n = gridSize; n >= 2; n--) {
    const c = maxRef / n;
    const err = Math.abs(refW / c - Math.round(refW / c)) + Math.abs(refH / c - Math.round(refH / c)) + Math.abs(refD / c - Math.round(refD / c));
    if (err + 0.04 < minErr) { minErr = err; bestCellPx = c; }
  }

  const scanBox = (bx, flipV) => {
    if (!bx) return [];
    const nu = Math.max(1, Math.min(gridSize, Math.round(bx.w / bestCellPx)));
    const nv = Math.max(1, Math.min(gridSize, Math.round(bx.h / bestCellPx)));
    const su = bx.w / nu, sv = bx.h / nv;
    const tol = Math.max(2, Math.round(Math.min(su, sv) * 0.1));
    const units = new Map();

    const classifySeg = (x1, y1, x2, y2) => {
      const S = 32;
      let hit = 0, total = 0, trans = 0, prev = -1;
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L;
      // Bỏ 12% hai đầu mút để không dính mực của cạnh vuông góc tại đỉnh lưới
      for (let s = 4; s <= S - 4; s++) {
        total++;
        const t = s / S;
        const px = x1 + dx * t, py = y1 + dy * t;
        let on = 0;
        for (let off = -tol; off <= tol; off++) {
          const ix = Math.round(px + nx * off), iy = Math.round(py + ny * off);
          if (ix >= 0 && ix < W && iy >= 0 && iy < H && bin[iy * W + ix]) { on = 1; break; }
        }
        if (on) hit++;
        if (prev !== -1 && on !== prev) trans++;
        prev = on;
      }
      const cov = hit / total;
      if (cov < 0.24) return null;
      if (trans >= 2 && cov < 0.88) return 'h';
      return cov >= 0.68 ? 'v' : null;
    };

    // Đoạn ngang (u → u+1 tại hàng j)
    for (let j = 0; j <= nv; j++) {
      const py = bx.y0 + j * sv;
      const gv = flipV ? nv - j : j; // với Đứng & Cạnh, trục v hướng lên nên đảo y của ảnh!
      for (let i = 0; i < nu; i++) {
        const tp = classifySeg(bx.x0 + i * su, py, bx.x0 + (i + 1) * su, py);
        if (tp) units.set(`${i},${gv},${i + 1},${gv}`, tp);
      }
    }
    // Đoạn đứng (v → v+1 tại cột i)
    for (let i = 0; i <= nu; i++) {
      const px = bx.x0 + i * su;
      for (let j = 0; j < nv; j++) {
        const tp = classifySeg(px, bx.y0 + j * sv, px, bx.y0 + (j + 1) * sv);
        if (tp) {
          const vA = flipV ? nv - (j + 1) : j;
          const vB = flipV ? nv - j : j + 1;
          units.set(`${i},${vA},${i},${vB}`, tp);
        }
      }
    }
    return mergeUnits(units);
  };

  const multi = {
    front: scanBox(bFront, true),
    top:   scanBox(bTop, false),
    side:  scanBox(bSide, true),
  };
  const total = multi.front.length + multi.top.length + multi.side.length;
  return {
    ok: total >= 6,
    total,
    msg: total >= 6
      ? `Đã bắt tự động ${total} nét từ ảnh (Đứng ${multi.front.length} · Bằng ${multi.top.length} · Cạnh ${multi.side.length}). Em có thể chạm chỉnh lại nếu cần!`
      : 'Ảnh có ít nét thẳng rõ trên lưới — đã đặt làm nền mờ để đồ thêm bằng tay.',
    multi,
  };
}

// Hàm chạy trong trình duyệt: nhận DataURL của ảnh → trả về kết quả bắt nét tự động
export async function autoVectorizeImageUrl(dataUrl, gridSize = 4) {
  const img = await new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = dataUrl;
  });
  const maxW = 680;
  const scale = Math.min(1, maxW / Math.max(img.width, img.height));
  const W = Math.max(64, Math.round(img.width * scale));
  const H = Math.max(64, Math.round(img.height * scale));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  const data = ctx.getImageData(0, 0, W, H).data;
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  }
  const bin = adaptiveThreshold(lum, W, H, Math.max(10, Math.round(Math.min(W, H) / 28)), 0.14);
  return vectorizeBinaryViews(bin, W, H, gridSize);
}
