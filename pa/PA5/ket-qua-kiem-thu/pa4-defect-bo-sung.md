# Phát hiện từ lượt tự động bổ sung PA4

Các mục dưới đây ghi theo build local `9eee35b`, Chrome và PostgreSQL test riêng. Mã dùng để đối chiếu trong CSV và PA5.

## PA5-D01 · TC-25 C4 — Thiếu mã khối bảo trì trong phản hồi UI

1. Seed `TC-25 C4`. S08 có R02 với khối M-B ngày D, 12:00–13:00.
2. Tạo thêm lịch bảo trì R02 vào cùng ngày, 12:00–12:30.
3. Theo PA4, phản hồi S08 cần hiển thị mã khối xung đột và khoảng thời gian để Admin nhận ra lịch đã có.

API trả HTTP 409, `SCHEDULE_CONFLICT` và ID khối M-B. UI hiển thị khoảng 12:00–13:00 cùng nhãn “Lịch bảo trì”, nhưng không hiển thị ID khối. Snapshot trước và sau khớp. Xem `TC-25-C4.png` và biến thể C4 trong `pa4-additional.json`.

## PA5-D02 · TC-33 — Chữ có độ tương phản thấp

1. Mở các màn hình S01–S08 bằng phiên Student và Administrator của fixture.
2. Chạy axe-core với các rule `label`, `button-name` và `color-contrast`. Các selector được lưu cùng kết quả phân tích.
3. PA4 yêu cầu tương phản chữ thường ít nhất 4,5:1.

Rule `color-contrast` báo vi phạm trên S01, S02, S03, S04, S05, S07 và S08 trong lần quét này. Các điểm axe đánh dấu cần kiểm tra thêm nằm riêng ở `needsReview`. Lượt keyboard đã thực hiện được các thao tác mẫu trong JSON. Đăng nhập bằng bàn phím trên staging cũng qua bằng tài khoản Firebase thật ở hai vai trò.

Minh chứng nằm trong `pa4-additional-rerun.json`, `TC-33-keyboard-approval.png` và `staging-keyboard-auth.json`.

## PA5-D03 · TC-38 — Nhãn bảo trì còn lẫn tiếng Anh

Danh mục nhãn hiển thị S01–S08 ghi nhận nút **Tạo block bảo trì** tại S08. PA4 yêu cầu nhãn ứng dụng bằng tiếng Việt trong toàn bộ danh mục. Các kiểm tra định dạng ngày giờ ICT và chuyển ngày ở 00:00 đã qua. Xem `pa4-final-matrix.json` và `TC-38-midnight.png`.
