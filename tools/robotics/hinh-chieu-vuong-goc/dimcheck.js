// Thẩm định ghi kích thước bản vẽ kĩ thuật theo TCVN 5705 / TCVN 7583:
// Kiểm tra đủ 4 quy tắc cốt lõi mà học sinh thường mất điểm:
//   1. Đủ kích thước chế tạo (kích thước bao L, W, H + kích thước thành phần + kích thước định vị tâm lỗ).
//   2. Không ghi trùng lặp một kích thước trên hai hình chiếu hoặc khép kín chuỗi kích thước thừa.
//   3. Không ghi kích thước bám vào nét đứt (cạnh khuất) khi đã có hình chiếu biểu diễn cạnh thấy.
//   4. Đúng kí hiệu quy ước: đường tròn trọn vòng ghi Ø (không ghi trống hay R); chữ số đặt đúng phía trên/trái đường kích thước.

// Bộ bài tập thẩm định kích thước trên mẫu Giá chữ L có hai lỗ (90 × 60 × 70 mm, lỗ đứng Ø20 tại x=+16, lỗ ngang Ø18 tại y=+12)
// Mỗi slot có toạ độ trong hệ mặt phẳng chiếu của nó (u, v mm) để sheet.js vẽ trực tiếp và bấm chọn / đổi ký hiệu!
export const DIM_CHALLENGE = {
  modelId: 'gia-chu-l',
  name: 'Giá chữ L · Thẩm định TCVN',
  // Nhóm bậc tự do bắt buộc phải có ĐÚNG 1 đại diện hợp lệ để đủ thông tin chế tạo:
  requiredGroups: [
    {g: 'L', name: 'Chiều dài chung (90 mm)'},
    {g: 'H', name: 'Chiều cao chung (70 mm)'},
    {g: 'W', name: 'Chiều rộng chung (60 mm)'},
    {g: 'wallT', name: 'Chiều dày thành đứng (28 mm)'},
    {g: 'baseH', name: 'Chiều dày đế ngang (24 mm)'},
    {g: 'vPos', name: 'Kích thước định vị tâm lỗ đứng Ø20 (cách mép phải 29 mm)'},
    {g: 'vDia', name: 'Đường kính lỗ đứng (Ø20)'},
    {g: 'hPos', name: 'Độ cao tâm lỗ ngang Ø18 (cách đáy 47 mm)'},
    {g: 'hDia', name: 'Đường kính lỗ ngang (Ø18)'},
  ],
  slots: [
    // --- Các vị trí chuẩn ---
    {id: 'L_front', g: 'L', view: 'front', kind: 'lin', dir: 'h', a: [-45, -35], b: [45, -35], off: -11, val: '90', good: true},
    {id: 'H_front', g: 'H', view: 'front', kind: 'lin', dir: 'v', a: [-45, -35], b: [-45, 35], off: -11, val: '70', good: true},
    {id: 'W_top',   g: 'W', view: 'top',   kind: 'lin', dir: 'v', a: [-45, -30], b: [-45, 30], off: -11, val: '60', good: true},
    {id: 'wall_f',  g: 'wallT', view: 'front', kind: 'lin', dir: 'h', a: [-45, 35], b: [-17, 35], off: 9, val: '28', good: true},
    {id: 'base_f',  g: 'baseH', view: 'front', kind: 'lin', dir: 'v', a: [45, -35], b: [45, -11], off: 10, val: '24', good: true},
    {id: 'vpos_t',  g: 'vPos',  view: 'top',   kind: 'lin', dir: 'h', a: [16, 30],  b: [45, 30],  off: 9,  val: '29', good: true},
    {id: 'vdia_t',  g: 'vDia',  view: 'top',   kind: 'dia', c: [16, 0], r: 10, variants: ['Ø20', '20', 'R10'], goodVariant: 'Ø20', good: true},
    {id: 'hpos_s',  g: 'hPos',  view: 'side',  kind: 'lin', dir: 'v', a: [30, -35], b: [30, 12],  off: 10, val: '47', good: true},
    {id: 'hdia_s',  g: 'hDia',  view: 'side',  kind: 'dia', c: [0, 12], r: 9,  variants: ['Ø18', '18', 'R9'],  goodVariant: 'Ø18', good: true},

    // --- Các bẫy lỗi kinh điển trong bài làm học sinh ---
    {id: 'L_top_dup', g: 'L', view: 'top', kind: 'lin', dir: 'h', a: [-45, -30], b: [45, -30], off: -8, val: '90', trap: 'dup',
      trapMsg: 'Dư kích thước 90 ở hình chiếu bằng (đã có hoặc trùng nhóm chiều dài chung).'},
    {id: 'chain_62', g: 'wallChain', view: 'front', kind: 'lin', dir: 'h', a: [-17, 35], b: [45, 35], off: 9, val: '62', trap: 'chain',
      trapMsg: 'Khép kín chuỗi kích thước thừa (28 + 62 = 90): trong bản vẽ cơ khí phải để hở một khâu dung sai.'},
    {id: 'vdia_hid', g: 'vDia', view: 'front', kind: 'lin', dir: 'h', a: [6, -11], b: [26, -11], off: 7, val: 'Ø20', onHidden: true, trap: 'hidden',
      trapMsg: 'Sai quy ước TCVN: không ghi kích thước Ø20 bám vào nét đứt (cạnh khuất) khi hình chiếu bằng đã thấy rõ đường tròn.'},
  ],
  // Đề bài mặc định chứa sẵn 4 lỗi điển hình để học sinh tự rà soát và sửa (hoặc làm từ đầu)
  brokenPreset: {
    on: ['L_front', 'L_top_dup', 'H_front', 'W_top', 'wall_f', 'chain_62', 'base_f', 'vdia_hid', 'hpos_s', 'hdia_s'],
    variantOf: {vdia_t: '20', hdia_s: '18'}, // quên ký hiệu Ø ở lỗ Ø18 và thiếu định vị tâm lỗ vpos_t!
  },
};

export function auditDimensions(selectedIds, variantOf = {}) {
  const selSet = new Set(selectedIds);
  const chosen = DIM_CHALLENGE.slots.filter((s) => selSet.has(s.id));
  const issues = [];
  const goods = [];

  // 1. Kiểm tra ghi kích thước bám vào nét khuất
  for (const s of chosen) {
    if (s.onHidden) {
      issues.push({kind: 'hidden', id: s.id, msg: s.trapMsg});
    }
  }

  // 2. Kiểm tra ký hiệu Ø / R cho đường tròn trọn vòng
  for (const s of chosen) {
    if (s.kind === 'dia') {
      const v = variantOf[s.id] || s.variants[0];
      if (v !== s.goodVariant) {
        issues.push({
          kind: 'symbol',
          id: s.id,
          msg: v.startsWith('R')
            ? `Sai kí hiệu "${v}": lỗ tròn trọn vòng (360°) bắt buộc ghi đường kính "${s.goodVariant}", chỉ cung tròn mới ghi bán kính R.`
            : `Thiếu kí hiệu Ø ở kích thước "${v}": phải ghi "${s.goodVariant}" để biết đây là mặt trụ tròn.`,
        });
      }
    }
  }

  // 3. Kiểm tra ghi trùng lặp cùng 1 bậc tự do hoặc khép kín chuỗi thừa
  const byGroup = new Map();
  for (const s of chosen) {
    if (!byGroup.has(s.g)) byGroup.set(s.g, []);
    byGroup.get(s.g).push(s);
  }
  for (const [g, arr] of byGroup) {
    if (arr.length > 1) {
      const gName = DIM_CHALLENGE.requiredGroups.find((x) => x.g === g)?.name || g;
      issues.push({
        kind: 'duplicate',
        id: arr[arr.length - 1].id,
        msg: `Ghi trùng lặp "${gName}" ở ${arr.length} nơi trên bản vẽ — theo TCVN mỗi kích thước chỉ ghi một lần duy nhất.`,
      });
    }
  }
  if (selSet.has('chain_62') && selSet.has('wall_f') && (selSet.has('L_front') || selSet.has('L_top_dup'))) {
    issues.push({
      kind: 'chain',
      id: 'chain_62',
      msg: DIM_CHALLENGE.slots.find((s) => s.id === 'chain_62').trapMsg,
    });
  }

  // 4. Kiểm tra thiếu kích thước chế tạo (bậc tự do chưa khoá)
  const missing = [];
  for (const req of DIM_CHALLENGE.requiredGroups) {
    const valid = (byGroup.get(req.g) || []).filter((s) => !s.onHidden && (s.kind !== 'dia' || (variantOf[s.id] || s.variants[0]) === s.goodVariant));
    if (!valid.length && !(byGroup.get(req.g) || []).length) {
      missing.push(req);
      issues.push({kind: 'missing', id: null, msg: `Thiếu "${req.name}" — người thợ không đủ số liệu để gia công chi tiết.`});
    } else if (valid.length === 1 && (byGroup.get(req.g) || []).length === 1) {
      goods.push(valid[0].id);
    }
  }

  const ok = issues.length === 0 && missing.length === 0;
  return {
    ok,
    issues,
    missingCount: missing.length,
    selectedCount: chosen.length,
    goodIds: goods,
    summary: ok
      ? 'Chuẩn TCVN 100%! Bản vẽ đủ đúng 9 kích thước chế tạo, không trùng lặp, đúng kí hiệu Ø và không bám nét khuất.'
      : `Phát hiện ${issues.length} lỗi ghi kích thước cần chỉnh sửa.`,
  };
}
