# Fixture test ROOM4U PA5 (issue #69)

Bộ này dựng dữ liệu test DS-FUNC theo PA4 §3.5 để cả nhóm chạy 42 ca test trên cùng một trạng thái.

## Ba khái niệm

- **Fixture**: bộ dữ liệu giả cố định mà mọi ca test bắt đầu từ đó. Trạng thái gốc gọi là **F0**:
  4 tài khoản, 3 phòng R02/R03/R04, chưa có yêu cầu đặt phòng, lịch sử hay bảo trì nào.
  Mỗi ca thêm đúng phần nó cần lên F0 (ví dụ TC-14 thêm một yêu cầu Pending P-A).
- **Tài khoản test**: 4 tài khoản giả trên Firebase test project, S-A và S-B là sinh viên,
  A-A và A-B là quản trị. Xem `TAI-KHOAN-TEST.md`.
- **Seed / reset**: *seed* là nạp dữ liệu của một ca vào database; *reset* là xóa hết những gì ca
  trước để lại và đưa database về đúng F0. Reset kiểm bằng mã hash, nên không có chuyện ca này
  vô tình dùng dữ liệu của ca khác.

## Trong thư mục có gì

| File | Dùng để |
|---|---|
| `scripts/fixture.mjs` | Công cụ chính: build, reset, seed, đồng hồ test, snapshot. Chạy được trên Windows, macOS, Linux |
| `sql/01_test_support.sql` | Bảng đồng hồ test và lỗi giả (chỉ có ở môi trường test) |
| `sql/10_fixture_lib.sql` | F0, các hàm seed, reset, snapshot, manifest |
| `sql/20_cases.sql` | Danh mục 42 ca và biến thể, seed cho từng ca theo PA4 §3.5.5 |
| `sql/00_pa3_assumed_schema.sql` | Schema 7 bảng theo PA3 §6, **chỉ để chạy thử** khi backend chưa có migration |
| `scripts/provision-firebase-accounts.mjs` | Tạo 4 tài khoản trên Firebase test project, ghi UID |
| `scripts/get-id-token.mjs` | Lấy ID token của một tài khoản để gọi API, lưu vào `.tokens/` |
| `TAI-KHOAN-TEST.md` | Danh sách tài khoản, giá trị âm cố định, cách tạo trên Firebase |
| `DOI-CHIEU-PA4.md` | Đối chiếu TC-04, TC-09, TC-15 A4b, TC-25 với PA4 và các điểm cần chốt |
| `results/ket-qua-pa4-template.csv` | Mẫu ghi kết quả theo mã ca, biến thể, SHA, bằng chứng (65 dòng) |
| `results/tong-hop-gui-long.md` | Mẫu tổng hợp gửi Long (#73) |
| `fixture.env.example`, `accounts.example.csv` | Mẫu cấu hình; bản thật nằm trong `.gitignore` |

Đề xuất đặt cả thư mục ở `tests/fixture/` trong repo. Các đường dẫn mặc định đã tính theo vị trí đó.

## Cần có

- Node 22 (backend đã yêu cầu) và `psql` (PostgreSQL client 13 trở lên). Không cài thêm gói npm nào.
- PostgreSQL local với role `room4u_migrator` (có quyền CREATEDB) và `room4u_app`, giống `.env.example` của backend.
- 4 tài khoản trên Firebase test project và file `accounts.local.csv`. Chưa có thì vẫn build được,
  nhưng đăng nhập thật sẽ bị 401.

## Cài đặt lần đầu

```bash
cd tests/fixture
cp fixture.env.example fixture.env     # Windows: copy fixture.env.example fixture.env
# sửa fixture.env: PGPASSWORD của room4u_migrator, BACKEND_DIR
node scripts/fixture.mjs build         # chạy migration của backend rồi dựng F0
```

Khi backend chưa có đủ migration, chạy thử bằng schema giả định:

```bash
node scripts/fixture.mjs build --assumed-schema
```

`build` tạo database mẫu `room4u_func_f0` (F0) và database chạy test `room4u_func`.
Đặt `DATABASE_URL` của backend trỏ vào `room4u_func`.
Sau migration, `build` và `build-inplace` chạy `scripts/grant-runtime.sql` của backend để `room4u_app` có đủ quyền;
`reset` giữ nguyên các quyền này.

**Chặn xóa nhầm:** công cụ ghi dấu `room4u-fixture:<tên DB>` vào comment của database do nó dựng.
`build`, `reset` và `seed` dừng lại nếu database đang có không mang dấu này. `build-inplace` chỉ nhận
database chưa có phòng, yêu cầu, bảo trì hay người dùng ngoài `@example.test`, và role chạy lệnh phải là chủ database.
Database dựng bằng bản công cụ cũ chưa có dấu: làm theo hướng dẫn trong thông báo lỗi để đánh dấu một lần.

## Dùng hằng ngày

```bash
node scripts/fixture.mjs list                    # xem ca và biến thể
node scripts/fixture.mjs seed TC-14              # reset rồi seed ca TC-14
node scripts/fixture.mjs seed TC-15 A4b          # ca có biến thể
node scripts/fixture.mjs seed TC-12 pending --clock "D 14:00:01"   # đổi đồng hồ của lần chạy
node scripts/fixture.mjs clock "+1m"             # tiến đồng hồ 1 phút (TC-31)
node scripts/fixture.mjs snap POST               # chụp trạng thái sau thao tác
node scripts/fixture.mjs compare PRE POST        # ca "bị từ chối" phải ra PRE = POST
node scripts/fixture.mjs reset                   # về F0, in hash để đối chiếu
```

Mỗi lần `seed` tạo thư mục `runs/<thời-điểm>_<ca>_<biến-thể>/` gồm `manifest.json`
(alias -> id thật, giờ quy đổi, đồng hồ, F0 hash) và `snapshot-PRE.json`. Khi ghi kết quả, dẫn tới manifest này.
Id luôn sinh mới mỗi lần, nên test phải đọc id từ manifest, không ghi cứng.

**Hai cách reset** (đặt `RESET_MODE` trong `fixture.env`):
- `template` (mặc định, máy local): tạo lại `room4u_func` từ database mẫu, nhanh và sạch nhất.
  Lệnh này ngắt các kết nối đang mở vào `room4u_func`; backend sẽ tự kết nối lại.
- `inplace`: xóa dữ liệu rồi nạp lại F0 trong cùng database. Dùng cho staging chỉ có một database
  (dựng lần đầu bằng `build-inplace`) hoặc TC-16 cần reset 100 lần.

## Quy ước đồng hồ test

| Mốc | Giờ Việt Nam (UTC+7) | UTC |
|---|---|---|
| T0 | 2030-07-01 08:00:00 | 2030-07-01T01:00:00Z |
| D | 2030-07-02 | |
| D+1 | 2030-07-03 | |

- Mọi giờ trong fixture và trong PA4 là giờ Việt Nam (Asia/Ho_Chi_Minh), lưu dạng `timestamptz`.
- Cú pháp cho `--clock` và `clock`: `T0`, `T0-1s`, `T0+7d`, `D 13:59:59`, `D+1 10:00`,
  `2030-07-08 08:00`, hoặc `real` để dùng giờ thật.
- Mỗi ca có đồng hồ mặc định theo PA4 §3.5.4 (xem `list`); các mốc biên khác ghi ở `otherClocksForThisCase` trong manifest.
- Đồng hồ nằm ở bảng `test_support.clock`. **Backend cần đọc giờ từ đây khi chạy profile test**
  (đề xuất: `SELECT coalesce(fixed_at, now()) FROM test_support.clock`). Chưa có phần này thì
  hầu hết ca gửi và duyệt yêu cầu sẽ bị từ chối, vì ngày D (năm 2030) cách giờ thật quá 7 ngày.
  Bản release không có schema `test_support`.
- TC-34, TC-35 và bản release (#74) dùng giờ thật.

## Hai phiên độc lập

Ca cần hai người dùng cùng lúc (TC-02, TC-06, TC-15 A2, TC-16, TC-17, TC-22, TC-40):
- Playwright: mỗi tài khoản một `browser.newContext()` riêng, không dùng chung cookie hay localStorage.
- API: mỗi tài khoản một token riêng (`node scripts/get-id-token.mjs S-A`, rồi `S-B`, `A-A`, `A-B`).
  Token lưu ở `.tokens/`, không in ra, không đưa vào bằng chứng.

## Smoke check (PA4 E4)

Chạy trước khi bắt đầu một đợt test và mỗi khi có build mới:

1. `node scripts/fixture.mjs seed SMOKE` và kiểm dòng `F0 OK`.
2. Đăng nhập S-A ở `/index.html`, phải vào trang tìm phòng.
3. Tìm phòng ngày D (2030-07-02), nhóm 4: thấy R02 và R04, không thấy R03.
4. S-A gửi yêu cầu R02, D 14:00, 60 phút, nhóm 4, GROUP_STUDY: yêu cầu ở trạng thái Pending.
5. Đăng nhập A-A trong phiên khác, mở danh sách yêu cầu, duyệt yêu cầu vừa gửi: thành Approved.
6. `node scripts/fixture.mjs reset` và kiểm dòng `F0 OK` với cùng hash ở bước 1.

Trên URL release (#74, giờ thật) dùng ngày mai thay cho D.

## Ghi kết quả

Chép `results/ket-qua-pa4-template.csv` thành `ket-qua-pa4-<ngày>.csv`, mỗi lần chạy một dòng
(cột `chay_lai_cua` để ghi lần chạy lại). Điền `build_sha`, `manifest`, `pre_hash`/`post_hash`
(từ lệnh `snap`), `trang_thai` là Pass, Fail, Blocked hoặc Not run, và link bằng chứng.
Tổng hợp gửi Long theo `results/tong-hop-gui-long.md`.

## Dữ liệu theo ca (tóm tắt)

| Seed | Ca |
|---|---|
| Chỉ F0 | SMOKE, TC-01, 06, 07, 08, 09, 10, 20, 24, 31, 34, 39 |
| P-A (S-A, R02, D 14:00-15:00, nhóm 4, Pending) | TC-03, 14, 17, 22, 27, 30, 36, 40 (đồng hồ D 13:00) |
| REQ-B của S-B | TC-02 |
| R02 thêm WIFI, bảo trì D+1, thêm R05 | TC-04 |
| Lịch chung có booking, Pending, bảo trì, R04 tạm ngưng | TC-05 |
| Bốn trạng thái, hai chủ | TC-11, TC-13 |
| Q theo trạng thái | TC-12, TC-18, TC-29 |
| P-A cộng một thay đổi mỗi biến thể | TC-15 (A2-api, A2-pw, A3, A4, A4b, A5, A6, A7) |
| P-A và P-B cùng giờ | TC-16 |
| B-A, B-B Approved | TC-19, TC-21, TC-42 |
| Booking, bảo trì và Pending của S-B | TC-23 |
| Xung đột bảo trì | TC-25 (C3, C4, C5, started, AC17) |
| Gỡ bảo trì | TC-26 (M1-M4) |
| Ba trạng thái phòng | TC-28 |
| P-A và một Pending riêng của S-A | TC-33 |
| Bảo trì qua đêm | TC-38 |
| Không dùng DS-FUNC | TC-15 A8 và TC-41 (unit test), TC-32 (DS-PERF), TC-35, TC-37 (DS-REST) |

Chi tiết từng ca: `node scripts/fixture.mjs list` hoặc `sql/20_cases.sql`.

## Còn phụ thuộc người khác

- **Phúc**: migration cho 6 bảng còn lại, đồng hồ test và lỗi giả TC-30 trong backend (chi tiết ở `DOI-CHIEU-PA4.md`).
  Khi có migration thật, chạy `build` không có `--assumed-schema`; nếu tên cột khác PA3 thì sửa `sql/10_fixture_lib.sql`.
- **Người giữ Firebase test project**: tạo 4 tài khoản (`TAI-KHOAN-TEST.md`).
- **Ngân**: dùng mã thiết bị ADR-005 và dữ liệu API thay cho `mock-data.js` khi chạy TC-04.
- Chưa làm: 496 tài khoản tải DS-PERF (TC-32) và script Playwright (#73).
