/* Kiểm tra độ mượt (màn Đã tải): đo trên chính máy người dùng để biết app lag ở đâu, rồi cho một đoạn chữ để chép gửi đi.
   Không gửi gì ra ngoài: kết quả chỉ hiện trên màn hình.

   Mỗi phép đo: đếm khung hình bằng requestAnimationFrame trong 4 đến 5 giây (của trang app khi cuộn Thư viện, của khung bài khi
   xem bài), báo số khung mỗi giây, khoảng giữa hai khung (trung vị, phân vị 95), tỉ lệ khung giật (trên 34 ms), tổng tác vụ dài.
   Các cặp đo cùng một cảnh, chỉ khác một điều (kính mờ của app bật hoặc tắt; mật độ điểm ảnh bình thường hoặc 1), nên chênh lệch
   chỉ ra phần nào tốn: lớp kính của app, số điểm ảnh của cảnh 3D, hay bản thân bài. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ngu = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const BAI = [['hexapod', 'Robot sáu chân (bộ kit)'], ['enzyme-step', 'Enzyme (bài thư viện)'], ['than-kinh', 'Neuron (WebGPU)']];

  function doKhung(win, ms) {
    return new Promise((ok) => {
      const d = []; let t0 = 0, truoc = 0, dai = 0, ob = null;
      try { ob = new win.PerformanceObserver((l) => { for (const e of l.getEntries()) dai += e.duration; }); ob.observe({ type: 'longtask' }); } catch (e) { ob = null; }
      const f = (t) => {
        if (!t0) { t0 = truoc = t; return win.requestAnimationFrame(f); }
        d.push(t - truoc); truoc = t;
        if (t - t0 < ms) win.requestAnimationFrame(f);
        else {
          if (ob) ob.disconnect();
          const s = [...d].sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0;
          ok({ fps: d.length / ((t - t0) / 1000), giua: q(0.5), p95: q(0.95), giat: d.filter((x) => x > 34).length / Math.max(1, d.length), dai: ob ? dai : null });
        }
      };
      win.requestAnimationFrame(f);
    });
  }
  const dong = (ten, r) => r ? `${ten}: ${r.fps.toFixed(0)} khung/giây (giữa hai khung ${r.giua.toFixed(1)} ms, p95 ${r.p95.toFixed(0)} ms, giật ${(r.giat * 100).toFixed(0)}%${r.dai != null ? `, tác vụ dài ${Math.round(r.dai)} ms` : ''})` : `${ten}: không đo được`;

  async function thongTin() {
    const n = navigator, out = [];
    let model = '', pv = '';
    try { if (n.userAgentData && n.userAgentData.getHighEntropyValues) { const h = await n.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); model = h.model || ''; pv = h.platformVersion || ''; } } catch (e) { /* không có */ }
    const ua = n.userAgent, android = (/Android ([\d.]+)/.exec(ua) || [])[1], chrome = (/Chrome\/([\d.]+)/.exec(ua) || [])[1];
    out.push(`Máy: ${model || 'không rõ tên'}; Android ${android || pv || '?'}; WebView/Chrome ${chrome || '?'}${/; wv\)/.test(ua) ? ' (trong app)' : ''}`);
    out.push(`Màn: ${screen.width}×${screen.height} CSS, mật độ ${devicePixelRatio}; ${n.hardwareConcurrency || '?'} nhân; RAM ${n.deviceMemory ? '~' + n.deviceMemory + ' GB' : '?'}`);
    try {
      const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
      const x = gl && gl.getExtension('WEBGL_debug_renderer_info');
      out.push(`GPU: ${gl ? (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'không có WebGL'}; WebGL ${gl ? (gl instanceof WebGL2RenderingContext ? '2' : '1') : '-'}; WebGPU ${n.gpu ? 'có' : 'không'}`);
      if (gl && gl.getExtension('WEBGL_lose_context')) gl.getExtension('WEBGL_lose_context').loseContext();
    } catch (e) { out.push('GPU: không đọc được'); }
    out.push(`Chất lượng hình: ${document.documentElement.dataset.hinh || 'tu-dong'}`);
    return out;
  }

  // tấm báo tiến độ: không kính mờ (để không làm sai phép đo), góc trên
  function bang() {
    let b = $('km-bang');
    if (!b) { b = document.createElement('div'); b.id = 'km-bang'; b.className = 'km-bang'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
    return b;
  }
  const bao = (s) => { bang().textContent = s; };

  async function moBai(slug, han = 90000) {
    location.hash = '#/bai/' + slug;
    const t0 = performance.now();
    while (performance.now() - t0 < han) {
      if (/bước/i.test(($('cap-k') || {}).textContent || '')) return true;
      await ngu(300);
    }
    return false;
  }
  async function taiLaiKhung(themHinh) {
    const f = $('canh'), u = new URL(f.src);
    if (themHinh) u.searchParams.set('hinh', themHinh); else u.searchParams.delete('hinh');
    const k = $('cap-k').textContent; f.src = u.href;
    const t0 = performance.now();
    await ngu(800);
    while (performance.now() - t0 < 90000) { if (/bước/i.test($('cap-k').textContent) && f.contentWindow && f.contentDocument && f.contentDocument.readyState === 'complete') return true; await ngu(300); }
    return k && false;
  }

  let dangChay = false;
  async function chay() {
    if (dangChay) return; dangChay = true;
    const H = document.documentElement, kq = [];
    // phép đo cố ý mở bài nặng: không để nó ghi máy này là máy chậm (Chất lượng hình, Tự động)
    let cham0 = null; try { cham0 = localStorage.getItem('sak-hinh-cham'); } catch (e) { /* bỏ qua */ }
    const dau = await thongTin();
    try {
      // 1, 2: cuộn Thư viện, kính bật rồi tắt
      location.hash = '#/thu-vien'; await ngu(1500);
      for (const [nhan, tat] of [['Thư viện cuộn, kính bật', false], ['Thư viện cuộn, kính tắt', true]]) {
        bao(`Đang đo: ${nhan}…`); H.classList.toggle('km-khong-kinh', tat); scrollTo(0, 0); await ngu(600);
        let chay2 = true; const max = document.documentElement.scrollHeight - innerHeight;
        const cuon = () => { if (!chay2) return; scrollBy(0, 6); if (scrollY >= max - 2) scrollTo(0, 0); requestAnimationFrame(cuon); };
        requestAnimationFrame(cuon);
        kq.push(dong(nhan, await doKhung(window, 4000))); chay2 = false;
      }
      H.classList.remove('km-khong-kinh'); scrollTo(0, 0);
      // 3: từng bài: kính bật, kính tắt, rồi mật độ 1 (hình nhẹ)
      for (const [slug, ten] of BAI) {
        bao(`Đang mở: ${ten}…`);
        if (!(await moBai(slug))) { kq.push(`${ten}: không mở được trong 90 giây`); continue; }
        await ngu(3500);
        const w = () => $('canh').contentWindow;
        bao(`Đang đo: ${ten}, kính bật…`); kq.push(dong(`${ten}, kính bật`, await doKhung(w(), 5000)));
        H.classList.add('km-khong-kinh'); await ngu(400);
        bao(`Đang đo: ${ten}, kính tắt…`); kq.push(dong(`${ten}, kính tắt`, await doKhung(w(), 5000)));
        H.classList.remove('km-khong-kinh');
        bao(`Đang đo: ${ten}, mật độ 1…`);
        if (await taiLaiKhung('yeu')) { await ngu(3500); kq.push(dong(`${ten}, mật độ 1, bài ở chế độ nhẹ`, await doKhung(w(), 5000))); }
        else kq.push(`${ten}, mật độ 1: không mở lại được`);
      }
    } catch (e) { kq.push('Lỗi khi đo: ' + (e && e.message || e)); }
    H.classList.remove('km-khong-kinh');
    try { if (cham0 == null) localStorage.removeItem('sak-hinh-cham'); else localStorage.setItem('sak-hinh-cham', cham0); } catch (e) { /* bỏ qua */ }
    bang().remove();
    location.hash = '#/da-tai';
    await ngu(900);   // màn Đã tải vẽ lại và cuộn về đầu khi đổi địa chỉ: chờ xong rồi mới cuộn tới kết quả
    const chu = [`Kiểm tra độ mượt · Sáng Ăn Khoai · ${new Date().toLocaleString('vi-VN')}`, ...dau, '', ...kq].join('\n');
    const o = $('km-kq'); o.hidden = false; o.querySelector('pre').textContent = chu;
    o.scrollIntoView({ block: 'start' });
    dangChay = false;
  }

  function chep() {
    const t = $('km-kq').querySelector('pre').textContent, n = $('km-chep');
    const xong = () => { n.textContent = 'Đã chép'; setTimeout(() => { n.textContent = 'Chép kết quả'; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(xong, () => chonChu());
    else chonChu();
    function chonChu() { const r = document.createRange(); r.selectNodeContents($('km-kq').querySelector('pre')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  }

  window.SakKiem = { chay, chep };
})();
