# ROOM4U frontend — #67 và #71

## Chạy local

1. Khởi động backend #77 theo README backend và chạy migration. Đặt `WEB_ORIGIN=http://127.0.0.1:5501` cho backend. Kiểm tra Firebase Web và Firebase Admin dùng cùng project.
2. Chuẩn bị tài khoản Student và Administrator trong Firebase Authentication. Ánh xạ UID thật vào dữ liệu người dùng theo hướng dẫn fixture #79 trong `tests/fixture`. UID giữ chỗ sẽ bị từ chối khi đăng nhập thật. Chỉ reset dữ liệu trong database kiểm thử.
3. Từ thư mục gốc repo, chạy lệnh dưới rồi mở http://127.0.0.1:5501/index.html.

```sh
python -m http.server 5501 --bind 127.0.0.1 --directory src/frontend
```

Frontend dùng ES modules và chạy trực tiếp trên trình duyệt. Local gọi `http://127.0.0.1:3000`. Trang `room4u-staging.vercel.app` gọi `https://room4u-staging-api.onrender.com`. Khi dùng API riêng, đặt `window.ROOM4U_API_BASE_URL` bằng origin API tin cậy trước khi tải module. Trình duyệt gửi ID token đến API này. Không đưa khóa Firebase Admin vào frontend.

## Kiểm thử

Chạy unit test từ gốc repo với Node.js 24.

```sh
node --test src/frontend/test/booking.test.mjs
```

Xem [routes và locators](TEST-ROUTES-LOCATORS.md) để kiểm tra trên trình duyệt. Với DS-FUNC, đồng bộ thời gian trình duyệt với đồng hồ fixture trước khi mở trang. Với dữ liệu hiện tại, chọn ngày trong giới hạn đặt phòng của API.

## Minh chứng UI local

Ảnh chụp Chrome dùng API #77, PostgreSQL tạm và fixture #79. Phiên kiểm tra giả lập xác thực Firebase và đặt đồng hồ trình duyệt theo DS-FUNC.

- [Lịch Student sau khi Admin duyệt](test/evidence/occupied.jpg)
- [Xung đột khi tạo bảo trì trùng lịch](test/evidence/conflict.jpg)
- [Admin nhập lý do hủy lịch](test/evidence/cancel.jpg)
