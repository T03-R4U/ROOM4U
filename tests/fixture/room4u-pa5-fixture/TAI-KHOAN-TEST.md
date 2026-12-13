# Tài khoản test ROOM4U (PA4 §3.5.1)

Tất cả là dữ liệu giả, chỉ tồn tại trên **Firebase test project** và database test.
Không có mật khẩu nào trong repo: mật khẩu đặt trong biến môi trường hoặc CI secret theo tên ở cột cuối.

| Alias | Email | Vai trò | Tên hiển thị | Mã SV | Dùng ở | Biến mật khẩu |
|---|---|---|---|---|---|---|
| S-A | student-a@example.test | Student | Student A | SA001 | Hầu hết ca phía sinh viên | `S_A_PASSWORD` |
| S-B | student-b@example.test | Student | Student B | SB001 | Chủ sở hữu khác (TC-02, 05, 06, 11, 16, 19...) | `S_B_PASSWORD` |
| A-A | admin-a@example.test | Administrator | Admin A | (trống) | Mọi ca quản trị | `A_A_PASSWORD` |
| A-B | admin-b@example.test | Administrator | Admin B | (trống) | Phiên quản trị thứ hai: TC-15 A2, TC-16, 17, 22, 40 | `A_B_PASSWORD` |

A-B chỉ có ở môi trường test, không tạo trên bản release.
PA4 không ghi mã SV cho S-B; `SB001` là giá trị giả cùng dạng với `SA001`.

## Giá trị âm cố định (PA4 §3.5.1)

- Mật khẩu sai cho TC-01: `Wrong-PA4-Password!`
- Token sai cho TC-02: `invalid-test-token`
- Token hết hạn cho TC-02: một ID token thật của S-A đã lấy quá 61 phút
- Khóa gửi lại TC-06/TC-07: KEY-1 `11111111-1111-4111-8111-111111111111` (S-A), KEY-2 `22222222-2222-4222-8222-222222222222` (S-B)

## Tạo tài khoản trên Firebase

Người quản trị Firebase test project làm một trong hai cách:

1. **Bằng script** (cần quyền service account của test project):
   ```bash
   export BACKEND_DIR=../../src/backend FIREBASE_PROJECT_ID=<test-project-id>
   export GOOGLE_APPLICATION_CREDENTIALS=/duong-dan-ngoai-repo/service-account.json
   export S_A_PASSWORD=... S_B_PASSWORD=... A_A_PASSWORD=... A_B_PASSWORD=...
   node scripts/provision-firebase-accounts.mjs
   ```
   Script tạo tài khoản còn thiếu và ghi `accounts.local.csv` (alias, UID).
2. **Bằng Firebase Console**: Authentication > Users > Add user, nhập email và mật khẩu ở trên,
   rồi chép cột User UID vào `accounts.local.csv` theo mẫu `accounts.example.csv`.

Thành viên khác chỉ cần nhận `accounts.local.csv` (UID không phải bí mật) và mật khẩu qua kênh riêng
của nhóm. Sau đó chạy `build` để đưa 4 tài khoản vào bảng `users` với đúng vai trò.
