# Room4U — Hướng dẫn Cấu hình Staging, CI/CD & Triển khai Commit SHA

Tài liệu này ghi nhận cấu hình hạ tầng Staging, biến môi trường, quy trình migrate cơ sở dữ liệu, cách triển khai một Commit SHA cụ thể và thông tin bàn giao kiểm thử cho hệ thống **Room4U**.

---

## 1. Kiến trúc & URL Môi trường Staging

| Thành phần | Nền tảng | URL / Endpoint | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Frontend (Static UI)** | Vercel | `https://room4u-staging.vercel.app` | Phục vụ trực tiếp thư mục `src/frontend` |
| **Backend API** | Render | `https://room4u-staging-api.onrender.com` | Health/Auth check: `GET /api/v1/me` |
| **Database** | Neon PostgreSQL | `neondb` (Singapore `ap-southeast-1`) | Tách biệt role `neondb_owner` và `room4u_app` |
| **Authentication** | Firebase Auth | `room4u-72f4b` | Đã authorize domain `room4u-staging.vercel.app` |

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
- **Root Directory:** `src/backend`
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start`

| Biến môi trường | Giá trị / Định dạng | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| `HOST` | `0.0.0.0` | Có | Lắng nghe trên mọi network interface của container Render |
| `PORT` | `3000` | Có | Cổng chạy dịch vụ Express |
| `NODE_ENV` | `staging` | Có | Định danh môi trường staging |
| `TZ` | `Asia/Ho_Chi_Minh` | Có | Đồng bộ múi giờ Việt Nam cho lịch đặt phòng |
| `DATABASE_URL` | `postgresql://room4u_app:<password>@<neon-host>/neondb?sslmode=require` | Có | Chuỗi kết nối bằng role hạn chế quyền (`room4u_app`). Mật khẩu cũ đã được thu hồi và cập nhật lại trên Render. |
| `WEB_ORIGIN` | `https://room4u-staging.vercel.app` | Có | Origin hợp lệ cho CORS (**không có dấu `/` ở cuối**) |
| `FIREBASE_PROJECT_ID` | `room4u-72f4b` | Có | ID dự án Firebase dùng để xác thực ID Token |

### 3.2. Frontend (`src/frontend` trên Vercel)
- **Framework Preset:** `Other`
- **Root Directory:** `src/frontend` (nếu deploy trực tiếp từ repo `T03-R4U/room4u-staging`; nếu dùng repo mirror thì ghi rõ đường dẫn tương ứng)
- **Build Command / Install Command:** Để trống (Override bật, bỏ qua bước build)
- **Output Directory:** `.` (hoặc cấu hình thông qua `src/frontend/vercel.json`)

---

## 4. Quy trình Deploy & Migrate Database (Neon PostgreSQL)

Thứ tự triển khai chuẩn: **build → migrate đến `003` bằng owner → chạy `scripts/grant-runtime.sql` → khởi động API**.

Migration được chạy thủ công từ máy quản trị hoặc CI bằng role sở hữu (`neondb_owner`), không cấp quyền DDL cho runtime server:

1. **Cài đặt & build Backend:**
   ```bash
   cd src/backend
   npm ci && npm run build
   ```

2. **Chạy migration tạo schema đến bản `003` (bằng role `neondb_owner`):**
   ```bash
   MIGRATION_DATABASE_URL="postgresql://neondb_owner:<owner_pass>@<neon-host>/neondb?sslmode=require" npm run migrate
   ```

3. **Cấp quyền runtime cho role `room4u_app` (bằng role `neondb_owner`):**
   Chạy file `src/backend/scripts/grant-runtime.sql` trên Neon SQL Editor (hoặc qua `psql`):
   ```bash
   psql "postgresql://neondb_owner:<owner_pass>@<neon-host>/neondb?sslmode=require" -f scripts/grant-runtime.sql
   ```

4. **Khởi động API (bằng role `room4u_app`):**
   ```bash
   npm start
   ```
## 5. Quy trình triển khai lại một Commit SHA cụ thể & Đối chiếu Staging

### 5.1. Triển khai lại một Commit SHA cụ thể

Cả Backend và Frontend hiện triển khai trực tiếp từ repository chính **`T03-R4U/ROOM4U`** (không dùng repo mirror).

#### Backend (`src/backend` trên Render — `room4u-staging-api`)
1. Mở **Render Dashboard** → chọn service **`room4u-staging-api`**.
2. Vào mục **Deploys** (hoặc **Events**) ở menu bên trái.
3. Tìm bản deploy tương ứng với Commit SHA cần khôi phục (ví dụ `9eee35b`) → bấm **Rollback to this deploy** (hoặc **Manual Deploy → Deploy a specific commit** và dán mã SHA đầy đủ/7 ký tự).
4. Đợi trạng thái chuyển sang **`Live`**, sau đó kiểm tra lại endpoint `GET https://room4u-staging-api.onrender.com/api/v1/me` (phải trả về `HTTP 401 UNAUTHENTICATED`).

#### Frontend (`src/frontend` trên Vercel — `room4u-staging`)
1. Mở **Vercel Dashboard** → chọn project **`room4u-staging`**.
2. Vào tab **Deployments** ở thanh menu trên cùng.
3. Tìm bản deploy có đúng Commit SHA cần dùng (trên nhánh **`main`** hoặc nhánh PR tương ứng).
4. Bấm biểu tượng **`...`** bên phải bản deploy → chọn **Redeploy** (nếu cần build lại) hoặc **Promote to Production** (để trỏ domain `https://room4u-staging.vercel.app` về đúng bản đó).
5. Kiểm tra `https://room4u-staging.vercel.app` trả về `HTTP 200 OK`.

> **Lưu ý về Database:** Nếu Commit SHA cần deploy có thay đổi schema mới, thực hiện lại đúng thứ tự ở Mục 4 (`build → migrate bằng owner → scripts/grant-runtime.sql → khởi động API`).

---

### 5.2. Commit SHA & Link Deployment đang chạy trên Staging (đối chiếu kiểm thử)

| Thành phần | Dịch vụ / Project | Branch / Nguồn | Commit SHA đang chạy | URL Staging / Endpoint | Link Deployment minh chứng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Backend API** | Render (`room4u-staging-api`, ID: `srv-dchbhk2vcj2c73aiqbd0`) | `main` (`src/backend`) | `9eee35b` | `https://room4u-staging-api.onrender.com` | `https://dashboard.render.com/web/srv-dchbhk2vcj2c73aiqbd0/deploys` |
| **Frontend UI** | Vercel (`room4u-staging`, Deploy ID: `jyMtDvJUJ`) | `main` (`src/frontend`) | `9eee35b` | `https://room4u-staging.vercel.app` | `https://vercel.com/r4-u1/room4u-staging/jyMtDvJUjmZZDWrav9TLTVr666Ex` |

* **Release Tag tương ứng:** `v1.0.0-pa5` (trỏ tới commit `9eee35b`).
* **Trạng thái kiểm tra nhanh:** Frontend trả `HTTP 200 OK` (HSTS enabled); Backend `/api/v1/me` trả `HTTP 401 UNAUTHENTICATED` (CORS đúng origin `https://room4u-staging.vercel.app`).
```[cite: 22, 24]
