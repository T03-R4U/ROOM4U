# Kết quả kiểm thử PA5

[CSV kết quả](PA5-ket-qua-kiem-thu-cap-nhat.csv) và [minh chứng](ket-qua-kiem-thu/) ghi nhận 42 ca PA4 tính đến ngày 22/12/2026 (ICT). Đếm mỗi mã TC một lần theo cột trang_thai_toan_ca. Cột trang_thai giữ kết quả của từng lượt và biến thể, kể cả lượt gốc trước khi sửa.

**37 Pass, 0 Fail, 0 Partial, 2 Blocked và 3 Not run.** Cả 5 ca Critical đã Pass. PA4 còn thiếu 1 ca Pass so với ngưỡng 38/42 và vẫn còn các điều kiện kết thúc khác chưa đạt.

- TC-02 Pass trên staging. API từ chối token Firebase đã hết hạn với HTTP 401. Playwright xác nhận trình duyệt trở về trang đăng nhập. [Minh chứng](ket-qua-kiem-thu/TC-02-firebase-expiry-retest.json)
- TC-25, TC-33 và TC-38 Pass khi chạy lại trên bản sửa local của [PR #84](https://github.com/T03-R4U/ROOM4U/pull/84). [Minh chứng hồi quy](ket-qua-kiem-thu/TC-33-fix-regression.json)
- TC-35 và TC-37 Blocked. TC-32, TC-34 và TC-36 Not run. Lý do nằm trong từng dòng của CSV.
- TC-03 ghi kết quả trên luồng Student. Log staging có một lượt Admin hết thời gian chờ. Video Student được giữ ngoài repo. [Log kiểm thử xác thực](ket-qua-kiem-thu/staging-auth-cases.json)
