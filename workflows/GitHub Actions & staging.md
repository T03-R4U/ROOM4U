# Room4U — Hướng dẫn Cấu hình Staging, CI/CD & Triển khai Commit SHA

Tài liệu này ghi nhận cấu hình hạ tầng Staging, biến môi trường, quy trình migrate cơ sở dữ liệu, cách triển khai một Commit SHA cụ thể và thông tin bàn giao kiểm thử cho hệ thống **Room4U**.

---

## 1. Kiến trúc & URL Môi trường Staging

| Thành phần | Nền tảng | URL / Endpoint | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Frontend (Static UI)** | Vercel | `https://room4u-staging.vercel.app` | Phục vụ trực tiếp thư mục `frontend/` |
| **Backend API** | Render | `https://room4u-staging-api.onrender.com` | Health/Auth check: `GET /api/v1/me` |
| **Database** | Neon PostgreSQL | `neondb` (Singapore `ap-southeast-1`) | Tách biệt role `neondb_owner` và `room4u_app` |
| **Authentication** | Firebase Auth | Shared Test Project | Đã authorize domain `room4u-staging.vercel.app` |

---

## 2. Cấu hình CI (GitHub Actions)

Workflow CI (`.github/workflows/ci.yml`) tự động chạy khi có Pull Request vào nhánh `main`:
1. Cài đặt dependencies (`npm ci`) trong `src/backend`.
2. Kiểm tra kiểu dữ liệu & biên dịch TypeScript (`npm run build`).
3. Chạy bộ unit test (`npm test`) khi các test script sẵn sàng.
4. Lưu minh chứng log/link run thành công trên GitHub Actions cho hồ sơ **PA5**.

---

## 3. Biến môi trường & Quản lý Secrets

> **Nguyên tắc bảo mật:** Tuyệt đối không commit file `.env`, chuỗi kết nối DB hoặc khóa bí mật lên Git. Toàn bộ giá trị nhạy cảm được lưu trong **Environment Variables / Secrets** của Render và GitHub.

### 3.1. Backend (`src/backend` trên Render)
* **Root Directory:** `src/backend`
* **Build Command:** `npm ci && npm run build`
* **Start Command:** `npm start`

| Biến môi trường | Giá trị / Định dạng | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| `HOST` | `0.0.0.0` | Có | Lắng nghe trên mọi network interface của container Render |
| `PORT` | `3000` | Có | Cổng chạy dịch vụ Express |
| `NODE_ENV` | `staging` | Có | Định danh môi trường staging |
| `TZ` | `Asia/Ho_Chi_Minh` | Có | Đồng bộ múi giờ Việt Nam cho lịch đặt phòng |
| `DATABASE_URL` | `postgresql://room4u_app:Room4uApp2026Secure@ep-empty-king-biipyzxv-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require` | Có | Chuỗi kết nối bằng role hạn chế quyền (`room4u_app`) |
| `WEB_ORIGIN` | `https://room4u-staging.vercel.app` | Có | Origin hợp lệ cho CORS (**không có dấu `/` ở cuối**) |
| `FIREBASE_PROJECT_ID` | `<firebase-test-project-id>` | Hiện chưa có | ID dự án Firebase dùng để xác thực ID Token |

### 3.2. Frontend (`frontend` trên Vercel)
* **Framework Preset:** `Other`
* **Root Directory:** `frontend`
* **Build Command / Install Command:** Để trống (Override bật, bỏ qua bước build)
* **Output Directory:** `.` (hoặc cấu hình thông qua `frontend/vercel.json`)

---

## 4. Quy trình Migrate & Cấp quyền Database (Neon PostgreSQL)

Migration được chạy thủ công từ máy quản trị hoặc CI bằng role sở hữu (`neondb_owner`), không cấp quyền DDL cho runtime server:

1. **Chạy migration tạo schema:**
   ```bash
   cd src/backend
   MIGRATION_DATABASE_URL="postgresql://neondb_owner:<owner_pass>@<neon-host>/neondb?sslmode=require" npm run migrate
