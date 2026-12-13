# Room4U frontend — issue #67

Frontend Student và Administrator theo PA3. Bản UI mock ngày 12/12 hỗ trợ tìm phòng, xem lịch, gửi yêu cầu Pending và Admin duyệt yêu cầu; luồng đặt phòng/duyệt chưa kết nối API thật.

## Chạy local

Yêu cầu: VS Code, Live Server và trình duyệt hiện đại.

1. Mở repository bằng VS Code.
2. Mở `frontend/index.html` bằng Live Server.
3. Truy cập URL Live Server hiển thị (ví dụ `http://127.0.0.1:5501`).

4. Nếu muốn chạy luồng đăng nhập thì xem phần 'Tài khoản Student giả lập'

## Tài khoản Student giả lập

Tự tạo tài khoản dùng để kiểm thử đăng nhập như trong video trên PR hoặc có thể tự tạo data khác:

| Thông tin | Giá trị |
|---|---|
| Email | `nvana@gmail.com` |
| Họ tên | Nguyễn Văn A |
| Mã sinh viên | `20134523` |
| Vai trò | `Student` |
| Firebase UID | `AXyQ5DeaD5NNIfToF1zmVSUyTZv2` |
| Mật khẩu | Mật khẩu đã đặt trong Firebase Authentication |

Mật khẩu được Firebase Authentication quản lý, không lưu trong PostgreSQL.

### Chuẩn bị dữ liệu PostgreSQL

Tạo database local `room4u_dev`, sau đó mở pgAdmin → **Query Tool** và chạy:

```sql
INSERT INTO public.users (
    id, firebase_uid, email, full_name, student_code, phone, role, created_at
)
VALUES (
    gen_random_uuid(),
    'AXyQ5DeaD5NNIfToF1zmVSUyTZv2',
    'nvana@gmail.com',
    'Nguyễn Văn A',
    '20134523',
    NULL,
    'Student',
    NOW()
)
ON CONFLICT (firebase_uid) DO NOTHING;
```

Kiểm tra bản ghi:

```sql
SELECT *
FROM public.users
WHERE email = 'nvana@gmail.com';
```

Đồng thời, tài khoản phải tồn tại trong Firebase Authentication và UID phải trùng với `firebase_uid` trong PostgreSQL. Bật phương thức đăng nhập Email/Password trong Firebase.

### Đăng nhập

1. Chạy backend trong thư mục `src/backend`:

   ```powershell
   npm start
   ```

2. Chạy frontend bằng Live Server.
3. Đăng nhập bằng email `nvana@gmail.com` và mật khẩu Firebase đã thiết lập.

Firebase xác thực thông tin đăng nhập; frontend gửi ID Token đến `GET /api/v1/me`. Backend xác minh token, tra cứu UID trong PostgreSQL và trả về thông tin người dùng cùng vai trò `Student`.

Nếu chưa có mật khẩu, đặt lại mật khẩu trong Firebase Authentication. Không chia sẻ mật khẩu, token hoặc thông tin kết nối database trong mã nguồn công khai.

## Bàn giao và kiểm thử

### Ngân — Frontend

- Hoàn thiện giao diện Student/Admin và luồng UI mock theo payload mẫu của Phúc.
- Bàn giao route và locator cho Thông.
- Phân biệt phần mock với phần đã tích hợp API. Khi thay đổi route, `id` hoặc selector kiểm thử, cập nhật tài liệu locator và thông báo cho Thông.

### Thông — Playwright

Đọc `frontend/TEST-ROUTES-LOCATORS.md` trước khi viết hoặc cập nhật Playwright test. Kiểm tra selector trên source hiện tại trước khi sử dụng.

## Lưu ý

- Dữ liệu mock không được lưu trong PostgreSQL.
- Ưu tiên selector ổn định như `id`, `data-testid` hoặc accessible role/name.
- Tách biệt tài khoản test, fixture và dữ liệu demo với tài khoản/dữ liệu thật.
- Tuân theo quy tắc nghiệp vụ và kết quả kiểm thử trong PA2–PA4.
- Không commit mật khẩu, token, file `.env` hoặc service-account credentials.
