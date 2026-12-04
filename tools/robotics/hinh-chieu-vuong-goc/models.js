// Dữ liệu bài: chỉ MÔ TẢ KHỐI. Mọi hình chiếu do projector.js (khối CAD) và voxel.js (khối ghép) tính ra.
import {box, union, without} from './voxel.js';

// ---------------------------------------------------------------- 3 vật thể CAD (mm, gốc ở tâm hộp bao)
// k: 'box' {min, max} · 'prism' {poly [[x,y]...], z:[z0,z1]} đùn theo Z · 'cyl' (chỉ dùng làm lỗ) {axis, c, r, t:[t0,t1]}
export const CAD = [
  {
    id: 'gia-chu-l',
    name: 'Giá chữ L có hai lỗ',
    short: 'Giá chữ L',
    size: [90, 60, 70],
    desc: 'Đế ngang dày 24 mm khoan lỗ đứng Ø20; thành đứng dày 28 mm khoan lỗ ngang Ø18. Hai lỗ vuông góc nhau nên mỗi hình chiếu đều có cả nét thấy lẫn nét khuất.',
    parts: [
      {name: 'Đế ngang', dim: '90 × 60 × 24 mm'},
      {name: 'Thành đứng', dim: '28 × 60 × 46 mm'},
      {name: 'Lỗ đứng', dim: 'Ø20 mm, xuyên đế'},
      {name: 'Lỗ ngang', dim: 'Ø18 mm, xuyên thành'},
    ],
    solid: {
      add: [
        {k: 'box', min: [-45, -35, -30], max: [45, -11, 30]},
        {k: 'box', min: [-45, -11, -30], max: [-17, 35, 30]},
      ],
      sub: [
        {k: 'cyl', axis: 'y', c: [16, 0, 0], r: 10, t: [-35, -11]},
        {k: 'cyl', axis: 'x', c: [0, 12, 0], r: 9, t: [-45, -17]},
      ],
    },
  },
  {
    id: 'goi-do',
    name: 'Gối đỡ có rãnh đáy',
    short: 'Gối đỡ',
    size: [100, 60, 66],
    desc: 'Đế có rãnh thoát 44 × 10 mm dưới đáy, gờ nổi 48 × 40 mm ở giữa khoan lỗ Ø22 xuyên trước – sau. Vật đối xứng nên có trục đối xứng trên hình chiếu.',
    parts: [
      {name: 'Đế có rãnh đáy', dim: '100 × 60 × 26 mm'},
      {name: 'Gờ nổi', dim: '48 × 40 × 40 mm'},
      {name: 'Lỗ xuyên', dim: 'Ø22 mm, trước – sau'},
    ],
    solid: {
      add: [
        {k: 'prism', poly: [[-50, -33], [-22, -33], [-22, -23], [22, -23], [22, -33], [50, -33], [50, -7], [-50, -7]], z: [-30, 30]},
        {k: 'box', min: [-24, -7, -20], max: [24, 33, 20]},
      ],
      sub: [{k: 'cyl', axis: 'z', c: [0, 13, 0], r: 11, t: [-20, 20]}],
    },
  },
  {
    id: 'khoi-vat',
    name: 'Khối vát có rãnh chữ U',
    short: 'Khối vát',
    size: [96, 60, 68],
    desc: 'Mặt vát nghiêng bên phải, rãnh chữ U ở mặt trên và rãnh trượt xuyên dọc dưới đáy. Mặt nghiêng chỉ hiện đúng độ dốc trên hình chiếu đứng; hai hình chiếu kia nó co thành hình chữ nhật.',
    parts: [
      {name: 'Mặt vát', dim: 'vát 36 × 38 mm'},
      {name: 'Rãnh chữ U', dim: 'rộng 24, sâu 20 mm'},
      {name: 'Rãnh trượt đáy', dim: 'rộng 24, cao 16 mm'},
    ],
    solid: {
      add: [
        {k: 'prism', poly: [[-48, -18], [48, -18], [48, -4], [12, 34], [-8, 34], [-8, 14], [-32, 14], [-32, 34], [-48, 34]], z: [-30, 30]},
        {k: 'box', min: [-48, -34, -30], max: [48, -18, -12]},
        {k: 'box', min: [-48, -34, 12], max: [48, -18, 30]},
      ],
      sub: [],
    },
  },
];
export const CAD_BY_ID = Object.fromEntries(CAD.map((m) => [m.id, m]));

// ---------------------------------------------------------------- vật mẫu cho Xưởng khối
export const SAMPLES = [
  {id: 'bac', name: 'Bậc thang', cells: union(box(1, 3, 0, 0, 1, 2), box(1, 2, 1, 1, 1, 2), box(1, 1, 2, 2, 1, 2))},
  {id: 'chu-l', name: 'Chữ L', cells: union(box(1, 3, 0, 0, 1, 2), box(1, 1, 1, 2, 1, 2))},
  {id: 'chu-u', name: 'Chữ U', cells: union(box(1, 3, 0, 0, 1, 2), box(1, 1, 1, 1, 1, 2), box(3, 3, 1, 1, 1, 2))},
  {id: 'ham', name: 'Khối có hầm', cells: without(box(1, 3, 0, 1, 1, 3), box(2, 2, 0, 0, 1, 3))},
  {id: 'goc', name: 'Góc ba chiều', cells: union(box(1, 3, 0, 0, 1, 1), box(1, 1, 0, 0, 1, 3), box(1, 1, 1, 2, 1, 1))},
  {id: 'khuyet', name: 'Khối khuyết sau', cells: without(box(1, 3, 0, 1, 1, 2), [[2, 1, 1]])},
];

// ---------------------------------------------------------------- 12 thử thách, 3 mức
// type: 'draw' (vẽ hình chiếu còn thiếu: miss) · 'build' (dựng vật từ 3 hình chiếu) · 'error' (chạm vào nét vẽ sai)
const VN = {front: 'hình chiếu đứng', top: 'hình chiếu bằng', side: 'hình chiếu cạnh'};
export const CHALLENGES = [
  {id: 'c1', lv: 1, type: 'draw', miss: 'top', name: 'Bậc thang', cells: union(box(0, 2, 0, 0, 0, 1), box(0, 1, 1, 1, 0, 1), box(0, 0, 2, 2, 0, 1)),
    hints: ['Hình chiếu bằng nhìn từ trên xuống: dài bằng hình chiếu đứng, rộng bằng hình chiếu cạnh.', 'Mỗi bậc thang tạo một cạnh ngang nhìn thấy từ trên, nên là nét liền.']},
  {id: 'c2', lv: 1, type: 'error', name: 'Chữ L', cells: union(box(0, 2, 0, 0, 0, 1), box(0, 0, 1, 1, 0, 1)), seed: 3,
    hints: ['Có một nét vẽ sai loại: nét thấy vẽ thành nét khuất, hoặc ngược lại.', 'Xét từng nét: nhìn theo hướng chiếu, cạnh đó có bị phần nào của vật che không?']},
  {id: 'c3', lv: 1, type: 'build', name: 'Khối năm ô', cells: union(box(0, 1, 0, 0, 0, 1), box(0, 0, 1, 1, 0, 0)),
    hints: ['Đếm số ô trên hình chiếu bằng: đó là số cột khối nhìn từ trên.', 'Hình chiếu đứng cho biết cột nào cao hai tầng.']},
  {id: 'c4', lv: 2, type: 'draw', miss: 'side', name: 'Khối khuyết sau', cells: without(box(0, 2, 0, 1, 0, 1), [[1, 1, 0]]),
    hints: ['Chỗ khuyết nằm ở phía sau, giữa vật.', 'Nhìn từ trái sang, chỗ khuyết bị khối bên trái che, nên phải vẽ bằng nét đứt.']},
  {id: 'c5', lv: 2, type: 'build', name: 'Chữ T', cells: union(box(0, 2, 0, 0, 1, 1), box(1, 1, 0, 0, 0, 0), box(1, 1, 1, 1, 1, 1)),
    hints: ['Hình chiếu bằng có dạng chữ T.', 'Chỉ ô giữa là cao hai tầng.']},
  {id: 'c6', lv: 2, type: 'error', name: 'Chữ U', cells: union(box(0, 2, 0, 0, 0, 1), box(0, 0, 1, 1, 0, 1), box(2, 2, 1, 1, 0, 1)), seed: 7,
    hints: ['Một nét bị vẽ sai loại.', 'Rãnh chữ U mở lên trên: nhìn từ trên thì thấy đáy rãnh.']},
  {id: 'c7', lv: 2, type: 'draw', miss: 'front', name: 'Hốc phía sau', cells: without(box(0, 2, 0, 1, 0, 2), [[1, 0, 0]]),
    hints: ['Hốc nằm ở mặt sau, sát đáy.', 'Nhìn từ trước tới thì hốc bị che hoàn toàn: các cạnh của hốc là nét đứt.']},
  {id: 'c8', lv: 2, type: 'build', name: 'Góc ba chiều', cells: union(box(0, 2, 0, 0, 0, 0), box(0, 0, 0, 0, 0, 2), box(0, 0, 1, 2, 0, 0)),
    hints: ['Vật gồm ba thanh gặp nhau ở một góc.', 'Thanh đứng cao ba tầng, nằm ở góc trái phía sau.']},
  {id: 'c9', lv: 3, type: 'draw', miss: 'top', name: 'Khối có hầm', cells: without(box(0, 2, 0, 1, 0, 2), box(1, 1, 0, 0, 0, 2)),
    hints: ['Hầm chạy xuyên từ trước ra sau, ở dưới đáy.', 'Nhìn từ trên, hầm bị nóc che: hai vách hầm là hai nét đứt chạy suốt.']},
  {id: 'c10', lv: 3, type: 'error', name: 'Bậc khuyết', cells: without(box(0, 3, 0, 1, 0, 1), [[1, 1, 0], [2, 1, 0]]), seed: 11,
    hints: ['Một nét bị vẽ sai loại.', 'Phần khuyết nằm phía sau: từ trước nhìn vào thì bị che, từ trên nhìn xuống thì thấy.']},
  {id: 'c11', lv: 3, type: 'build', name: 'Bậc góc', cells: union(box(0, 2, 0, 0, 0, 1), box(2, 2, 1, 2, 0, 0), box(0, 0, 1, 1, 1, 1)),
    hints: ['Có một cột cao ba tầng ở bên phải, phía sau.', 'Một ô tầng hai nằm bên trái, phía trước.']},
  {id: 'c12', lv: 3, type: 'draw', miss: 'side', name: 'Giá kê', cells: union(box(0, 3, 0, 0, 0, 2), box(0, 0, 1, 2, 0, 2), box(3, 3, 1, 1, 0, 0)),
    hints: ['Nhìn từ trái sang, thành đứng bên trái che gần hết phần còn lại.', 'Mấu nhỏ bên phải phía sau bị che: vẽ nét đứt.']},
].map((c) => ({...c, title: c.type === 'draw' ? `Vẽ ${VN[c.miss]}` : c.type === 'build' ? 'Dựng lại vật thể' : 'Tìm nét vẽ sai'}));
export const VIEW_NAME = VN;
