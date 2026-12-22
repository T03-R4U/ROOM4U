# Kết quả kiểm thử PA5

[CSV kết quả](PA5-ket-qua-kiem-thu-cap-nhat.csv) và [minh chứng](ket-qua-kiem-thu/) ghi nhận 42 ca PA4 tính đến ngày 22/12/2026 (ICT). Đếm mỗi mã TC một lần theo cột trang_thai_toan_ca. Cột trang_thai giữ kết quả của từng lượt và biến thể, kể cả lượt gốc trước khi sửa.

**37 Pass, 1 Fail, 1 Partial, 0 Blocked và 3 Not run.** Cả 5 ca Critical đã Pass. PA4 còn thiếu 1 ca Pass so với ngưỡng 38/42 và vẫn còn các điều kiện kết thúc khác chưa đạt.

- TC-02 Pass trên staging. API từ chối token Firebase đã hết hạn với HTTP 401. Playwright xác nhận trình duyệt trở về trang đăng nhập. [Minh chứng](ket-qua-kiem-thu/TC-02-firebase-expiry-retest.json)
- TC-25, TC-33 và TC-38 Pass khi chạy lại trên bản sửa local của [PR #84](https://github.com/T03-R4U/ROOM4U/pull/84). [Minh chứng hồi quy](ket-qua-kiem-thu/TC-33-fix-regression.json)
- TC-35 Fail, TC-37 Partial. TC-32, TC-34 và TC-36 Not run. Lý do nằm trong từng dòng của CSV.
- TC-03 ghi kết quả trên luồng Student. Log staging có một lượt Admin hết thời gian chờ. Video Student được giữ ngoài repo. [Log kiểm thử xác thực](ket-qua-kiem-thu/staging-auth-cases.json)

## Kết quả xác minh staging bổ sung

| Ca | Kết quả | Minh chứng |
| --- | --- | --- |
| TC-35 | **Fail.** HTTPS đạt. Credential cũ còn trong lịch sử Git. Mật khẩu cũ được báo đã đổi; lịch sử repo được giữ nguyên. Log ứng dụng và cấu hình Render chưa được rà. | [Rà lịch sử Git và HTTPS](ket-qua-kiem-thu/TC-35-git-history-scan.json) |
| TC-37 | **Partial.** Lượt khôi phục branch Neon khớp số lượng ở 6 bảng. Diễn tập độc lập tại local khớp cả 7 bảng và kiểm tra đọc qua trong 1.075 giây. Còn thiếu xác minh bản backup trước demo trên staging. | [Diễn tập DS-REST local](ket-qua-kiem-thu/TC-37-local-ds-rest-rehearsal.json) |
