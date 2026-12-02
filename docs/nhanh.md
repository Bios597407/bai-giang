# Nhánh chia sẻ và nhánh cá nhân

Từ ngày 2/12/2026 kho có hai nhánh với hai vai khác nhau.

| Nhánh | Vai | Ai thấy | Tự dựng khi đẩy |
|---|---|---|---|
| `main` | **Bản chia sẻ.** Chỉ đổi khi chủ dự án quyết định đưa bản mới lên | Mọi người nhận link | GitHub Pages (https://nclamvn.github.io/bai-giang/), APK bản thử `android-thu`, kiểm tra CI, dựng iOS |
| `ca-nhan` | **Phát triển hằng ngày.** Mọi thay đổi mới vào đây trước | Chủ dự án | Kiểm tra CI, dựng iOS, APK riêng `android-ca-nhan` (không đụng APK chia sẻ) |

Vì sao bản chia sẻ là `main`: GitHub Pages của kho đang phát từ `main`, và mọi link đã gửi đi (site, app web, APK `android-thu`) đều trỏ vào đó. Giữ `main` làm bản chia sẻ thì không link nào phải đổi; phần phát triển chuyển sang `ca-nhan`.

## Link

- Site và app web (theo `main`): https://nclamvn.github.io/bai-giang/ , https://nclamvn.github.io/bai-giang/app/
- APK chia sẻ (theo `main`): https://github.com/nclamvn/bai-giang/releases/tag/android-thu
- APK nhánh cá nhân (theo `ca-nhan`): https://github.com/nclamvn/bai-giang/releases/tag/android-ca-nhan

## Quy trình

1. Làm việc trên `ca-nhan`: commit, đẩy, CI kiểm, có APK `android-ca-nhan` để thử trên điện thoại.
2. Khi muốn đưa bản mới cho mọi người: gộp `ca-nhan` vào `main` (tua thẳng, không viết lại lịch sử), đẩy `main`. Pages và APK `android-thu` tự cập nhật.
3. Không đẩy thẳng lên `main` những thay đổi chưa được chủ dự án duyệt.

Muốn chặn hẳn việc đẩy nhầm lên `main`, chủ kho bật luật bảo vệ nhánh trong GitHub: Settings → Rules → Rulesets (yêu cầu pull request, cấm force push). Phiên làm việc của Claude không bật được thiết lập này qua API.

Nhánh `hoc-phan/thiet-ke-mang` là nhánh làm việc cũ (trùng `main` ở thời điểm tách), giữ lại để tra lịch sử.
