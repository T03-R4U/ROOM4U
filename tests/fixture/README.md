# Fixture test ROOM4U PA5 (issue #69)

Bộ này dựng dữ liệu test DS-FUNC theo PA4 §3.5 để cả nhóm chạy 42 ca test trên cùng một trạng thái.

## Ba khái niệm

- **Fixture**: bộ dữ liệu giả cố định mà mọi ca test bắt đầu từ đó. Trạng thái gốc gọi là **F0**:
  4 tài khoản, 3 phòng R02/R03/R04 đang hoạt động, chưa có yêu cầu đặt phòng, lịch sử tạm ngưng hay bảo trì.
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
| `sql/00_pa3_assumed_schema.sql` | Schema 7 bảng theo PA3 §6, **chỉ để chạy thử** khi không có backend (migration thật của #77 dùng cùng tên cột) |
| `scripts/provision-firebase-accounts.mjs` | Tạo 4 tài khoản trên Firebase test project, ghi UID |
| `scripts/get-id-token.mjs` | Lấy ID token của một tài khoản để gọi API, lưu vào `.tokens/` |
| `TAI-KHOAN-TEST.md` | Danh sách tài khoản, giá trị âm cố định, cách tạo trên Firebase |
| `DOI-CHIEU-PA4.md` | Đối chiếu TC-04, TC-09, TC-15 A4b, TC-25 với PA4 và các điểm cần chốt |
| `results/ket-qua-pa4-template.csv` | Mẫu ghi kết quả theo mã ca, biến thể, SHA, bằng chứng (65 dòng) |
| `results/tong-hop-gui-long.md` | Mẫu tổng hợp gửi Long (#73) |
| `fixture.env.example`, `accounts.example.csv` | Mẫu cấu hình; bản thật nằm trong `.gitignore` |

Các đường dẫn mặc định tính theo vị trí `tests/fixture/` trong repo.

## Cần có

- Node 22 (backend đã yêu cầu) và `psql` (PostgreSQL client 13 trở lên). Fixture không cài thêm gói npm nào; backend cần `npm ci`.
- PostgreSQL có extension `btree_gist`, với role `room4u_migrator` (LOGIN, CREATEDB) và `room4u_app` (LOGIN, chỉ dùng lúc backend chạy),
  giống `.env.example` của backend.
- Backend trên `main` sau khi merge #77, gồm migration 001–003, đồng hồ test và fault hook.
- 4 tài khoản trên Firebase test project và file `accounts.local.csv`. Chưa có thì vẫn build được,
  nhưng đăng nhập thật sẽ bị 401.

## Cài đặt lần đầu

Nếu nhánh fixture chưa có backend, lấy backend từ `main` vào một worktree riêng:

```bash
# từ gốc repo, đang ở nhánh test/69-pa4-fixture
git fetch origin main
git worktree add --detach ../room4u-backend origin/main
pushd ../room4u-backend/src/backend
npm ci                                 # Windows PowerShell: npm.cmd ci
popd                                   # quay lại gốc repo fixture
```

Nếu backend và fixture đã nằm cùng checkout, chạy `npm ci` trong `src/backend` rồi dùng
`BACKEND_DIR=../../src/backend`. Quay về gốc repo fixture để dựng database bằng migration thật:

```bash
cd tests/fixture
cp fixture.env.example fixture.env     # Windows: copy fixture.env.example fixture.env
# sửa fixture.env: PGPASSWORD của room4u_migrator,
#                  BACKEND_DIR=../../../room4u-backend/src/backend
node scripts/fixture.mjs build
```

`build` chạy `npm run build` và `npm run migrate` của backend vào database mẫu F0, áp `scripts/grant-runtime.sql`
cho `room4u_app`, cài `test_support` và F0, khóa F0 rồi tạo database chạy test từ mẫu đó.

Chỉ khi muốn chạy thử fixture mà không có backend, dùng schema giả định:

```bash
node scripts/fixture.mjs build --assumed-schema
```

`build` tạo database mẫu `room4u_func_f0` (F0) và database chạy test `room4u_func`.
Backend trỏ `DATABASE_URL` vào `room4u_func` (xem mục *Chạy backend trên DS-FUNC*).
Sau migration, `build` và `build-inplace` chạy `scripts/grant-runtime.sql` của backend để `room4u_app` có đủ quyền;
`reset` giữ nguyên các quyền này.

Migration 003 thêm bảng `public.room_suspensions`. Fixture dọn lịch sử tạm ngưng trong cả hai chế độ reset, kiểm số dòng
trong hash F0 và ghi các dòng vào snapshot PRE/POST. Với `--assumed-schema`, snapshot của bảng này là mảng rỗng.
Nếu DS-FUNC đã dựng bằng fixture cũ, chạy lại `build` để cập nhật các hàm SQL và hash F0. Nếu chỉ được cấp quyền
dựng tại chỗ, dùng một database test trống và chạy `build-inplace` theo hướng dẫn bên dưới.

**Chỉ dùng cho database test riêng (PA4 §3.5.4, E3).** `FUNC_DB` và `F0_TEMPLATE_DB` phải tên là `room4u_func` hoặc
`room4u_test`, có thể thêm hậu tố `_<chữ-số>` (cùng quy tắc với `ROOM4U_PROFILE=test` của backend #77), và không chứa
`release`, `demo`, `prod` hay `live`. Công cụ cũng dừng nếu `NODE_ENV=production` hoặc `ROOM4U_PROFILE` khác `test`.
Không chạy build, seed hay reset trên database demo hoặc release, kể cả khi database đó đang trống.

**Chặn ghi và xóa nhầm:** công cụ ghi dấu `room4u-fixture:<tên DB>` vào comment của database do nó dựng.
`build`, `reset`, `seed`, `clock`, `fault`, `snap`, `compare` và `check` dừng lại nếu database không mang dấu này
hoặc role đang chạy không phải owner của database.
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

Mỗi lần `seed` in dòng `F0 OK <hash>` của bước reset, rồi tạo thư mục `runs/<FUNC_DB>/<mã-run>_<ca>_<biến-thể>/`
gồm `manifest.json` (mã run, alias -> id thật, giờ quy đổi, đồng hồ, F0 hash) và `snapshot-PRE.json`.
Khi ghi kết quả, dẫn tới manifest này. Đọc ID của lượt chạy từ manifest.

- Mã run gồm thời điểm tới mili giây và 6 ký tự ngẫu nhiên, nên hai lần seed trong cùng một giây không trùng thư mục
  (TC-16 chạy 100 lượt).
- `runs/<FUNC_DB>/CURRENT.json` ghi lần seed hiện hành. `snap` và `compare` chỉ ghi file vào đúng thư mục đó; nếu
  database đã reset hoặc được seed lại từ nơi khác thì vẫn chụp/so trong DB nhưng không ghi file, và báo ra màn hình.
- Mỗi `FUNC_DB` có thư mục riêng, nên chạy song song hai DS-FUNC không ghi lẫn vào nhau.

**Hai cách reset** (đặt `RESET_MODE` trong `fixture.env`):
- `template` (mặc định, máy local): xóa rồi tạo lại `room4u_func` từ database mẫu, nhanh và sạch nhất.
  **Cần dừng backend (hoặc đóng mọi kết nối của `room4u_app` vào `room4u_func`) trước khi `seed`/`reset`.**
  `room4u_migrator` có `CREATEDB` nhưng không phải superuser, nên `DROP DATABASE ... WITH (FORCE)` không ngắt được
  kết nối của role khác và báo `permission denied to terminate process`. Khởi động lại backend sau khi reset xong.
- `inplace`: xóa dữ liệu rồi nạp lại F0 trong cùng database. Dùng khi chỉ được cấp sẵn một database test
  (không có quyền tạo database), cho TC-16 cần reset 100 lần, hoặc khi cần giữ backend chạy giữa các lượt seed/reset.
  DS-FUNC dựng bằng `build` cũng reset tại chỗ được: đặt `RESET_MODE=inplace` trong `fixture.env` hoặc chỉ cho một lệnh,
  ví dụ `RESET_MODE=inplace node scripts/fixture.mjs seed TC-30` (PowerShell: `$env:RESET_MODE="inplace"` rồi chạy lệnh).

Database test có sẵn được dựng lần đầu bằng:

```bash
node scripts/fixture.mjs build-inplace --init-existing-db room4u_func_xxx
```

Lệnh chỉ chạy khi database đó tồn tại, đúng tên test, role chạy lệnh là owner, chưa có dấu fixture và chưa có
phòng, yêu cầu, bảo trì hay người dùng ngoài `@example.test`. Tên sau `--init-existing-db` phải trùng `FUNC_DB`,
để xác nhận đây là database dành riêng cho kiểm thử. Mọi bước kiểm chạy trước migration. Database đã có dấu thì dùng `reset`.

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
- Đồng hồ nằm ở bảng `test_support.clock`. Backend #77 với `ROOM4U_PROFILE=test` đọc giờ quyết định bằng
  `coalesce(fixed_at, statement_timestamp())` từ bảng này. Chạy backend không có profile test thì hầu hết ca gửi và
  duyệt yêu cầu sẽ bị từ chối, vì ngày D (năm 2030) cách giờ thật quá 7 ngày.
  Bản release không có schema `test_support` và dùng giờ thật.
- TC-34, TC-35 và bản release (#74) dùng giờ thật.

## Chạy backend trên DS-FUNC

Trong `.env` của backend (`../room4u-backend/src/backend/.env`, không commit):

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | `postgresql://room4u_app:<mật khẩu>@127.0.0.1:5432/room4u_func`: role runtime, không dùng migrator |
| `ROOM4U_PROFILE` | `test` |
| `NODE_ENV` | để trống hoặc `development`, không được là `production` |
| `FIREBASE_PROJECT_ID` | ID của Firebase test project (không dùng emulator) |
| `ROOM_PHOTO_REFS` | `fixture-r02.jpg` (khớp `photo_ref` của R02 trong F0) |
| `WEB_ORIGIN` | origin của UI, chỉ khi UI chạy ở server riêng |

Rồi `npm run build` và `npm start`. Ở profile test, backend từ chối khởi động nếu tên database không phải
`room4u_func...`/`room4u_test...` hoặc `NODE_ENV=production`. Nó đọc giờ từ `test_support.clock` và kiểm
`test_support.fault_hook` trước COMMIT; bản release dùng giờ thật và bỏ qua các móc này.
Khi backend đang chạy, dùng `RESET_MODE=inplace` cho các vòng `seed`/`reset` (smoke check, TC-30 hai lượt...), vì
template reset không xóa được `room4u_func` khi `room4u_app` còn kết nối. Nếu dùng `template`, dừng backend trước mỗi
`seed`/`reset` rồi `npm start` lại; quyền của `room4u_app` được chép từ F0 nên backend đọc được database mới ngay.

Kỳ vọng cần lưu ý theo [API handoff #77](https://github.com/T03-R4U/ROOM4U/blob/c1b9c985e94d396132bae8d0bfdb1f6fa7aa194d/src/backend/docs/api-handoff.md):

- **TC-04:** tìm phòng với `groupSize=1.5` trả `422 VALIDATION_ERROR` có `fieldErrors.groupSize`; UI S02 báo lỗi tại ô group size.
- **TC-15 A4b:** `seed TC-15 A4b` rồi duyệt P-A: `409 BOOKING_INELIGIBLE`, yêu cầu vẫn Pending.
- **TC-30:** chạy hai lượt độc lập, mỗi lượt seed lại từ đầu (reset cũng tắt mọi lỗi giả):
  1. `seed TC-30`, `fault approve`, A-A duyệt P-A: `500 INTERNAL_ERROR`. Rồi `snap POST`, `compare PRE POST` phải ra PRE = POST, `fault off`.
  2. `seed TC-30`, `fault room_update`, A-A sửa R02 (`PATCH /admin/rooms/:id`): `500 INTERNAL_ERROR`. Rồi `snap POST`, `compare`, `fault off`.

  Ghi hai dòng kết quả cho TC-30, cột `ghi_chu` là `approve` hoặc `room_update`.
- Tên thao tác `fault` nhận: `submit, approve, reject, cancel, room_create, room_update, suspend, resume, maintenance, maintenance_remove`.
  Chạy `fault` bằng role owner qua CLI; `room4u_app` chỉ đọc được bảng này.

## Hai phiên độc lập

Ca cần hai người dùng cùng lúc (TC-02, TC-06, TC-15 A2, TC-16, TC-17, TC-22, TC-40):
- Playwright: mỗi tài khoản một `browser.newContext()` riêng, không dùng chung cookie hay localStorage.
- API: mỗi tài khoản một token riêng (`node scripts/get-id-token.mjs S-A`, rồi `S-B`, `A-A`, `A-B`).
  Token lưu ở `.tokens/`, không in ra, không đưa vào bằng chứng.

## Smoke check (PA4 E4)

Chạy trước khi bắt đầu một đợt test và mỗi khi có build mới. Backend chạy suốt các bước 2-5, nên ở bước 6 dùng
`RESET_MODE=inplace` hoặc dừng backend trước (xem *Hai cách reset*):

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

## Đã xác nhận và còn chờ

Đã xác nhận:
- Backend #77 đã merge vào `main` với migration 001–003, đồng hồ test và fault hook. Trạng thái phòng dùng
  `active` và `suspended`. Fixture tự quản lý việc dọn lịch sử tạm ngưng.
- Đã chạy trên PostgreSQL 18.6 với migration 001–003: TC-15 A4b đặt đúng 07:59:59 ICT, TC-11 seed được và cả hai
  chế độ reset về cùng hash F0. Backend khởi động bằng `room4u_app` sau một lần reset từ template.
- Đã kiểm tra dữ liệu tạm ngưng mở và đã kết thúc: snapshot/diff ghi đúng lần seed, `check` phát hiện khi lịch sử còn
  sót, reset đưa R02 về `active` và lịch sử về 0 dòng. Reset ở cả hai chế độ cũng chạy được với `--assumed-schema`.
- Đã kiểm tra `build-inplace` trên database test trống, cùng các chốt chặn với database chưa có dấu và database release.

## Minh chứng thực tế bổ sung cho TC-35 & TC-37 (issue #85 follow up)

### 1. TC-35 — HTTPS đạt, toàn ca Fail ở tiêu chí lịch sử Git
- **Bản bàn giao (Commit SHA / Release Tag):** `9eee35b` — tag **`v1.0.0-pa5`**
  - **Backend (Render `room4u-staging-api`):** `https://room4u-staging-api.onrender.com` (Deploy ID: `srv-dchbhk2vcj2c73aiqbd0`, trạng thái `Live`)
  - **Frontend (Vercel `room4u-staging`):** `https://room4u-staging.vercel.app` (Deploy ID: `jyMtDvJUJ`, trạng thái `Production / Current`)
- **Kiểm tra HTTPS & CORS:**
  - FE: `curl.exe -I https://room4u-staging.vercel.app` → **`HTTP/1.1 200 OK`**, bật `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`.
  - BE: `curl.exe -i https://room4u-staging-api.onrender.com/api/v1/me` → **`HTTP/1.1 401 Unauthorized`** (`UNAUTHENTICATED`), `access-control-allow-origin: https://room4u-staging.vercel.app` (đã khắc phục lỗi HTTP 502 `R-04`).
- **Kiểm tra rò rỉ thông tin nhạy cảm & thu hồi mật khẩu cũ (`R-05`):**
  - Lượt rà cây mã hiện tại không tìm thấy mật khẩu cũ. Lượt [rà lịch sử Git](../../pa/PA5/ket-qua-kiem-thu/TC-35-git-history-scan.json) xác nhận credential cũ còn trong lịch sử. Nhóm giữ nguyên lịch sử sau khi mật khẩu đã được báo đổi.
  - Mật khẩu `room4u_app` cũ đã được đổi trên Neon (`ALTER ROLE room4u_app WITH PASSWORD ...`) và cập nhật lại `DATABASE_URL` trong Environment Variables trên Render.
- Đã lưu kết quả probe HTTPS. Báo cáo vẫn ghi phần kiểm tra mẫu log ứng dụng đã che và cấu hình Render là chưa xác minh.

### 2. TC-37 — Khôi phục branch Neon và đối chiếu dữ liệu (Partial)
- **Mốc sao lưu & khôi phục:** Ngày **22/12/2026**, tạo branch khôi phục **`demo`** từ branch gốc **`production` (Default)** của database `neondb` (`room4u-staging`) trên Neon Console.
- **Thời gian tạo branch được báo cáo:** Vài giây. Chưa ghi thời gian từ lúc restore bản backup đã xác minh đến lúc hoàn thành đối chiếu dữ liệu.
- **Đối chiếu số lượng bản ghi:** 6 bảng được báo cáo đều khớp. Lượt này chưa đối chiếu tập khóa và chưa kiểm đủ 7 bảng theo PA4.

| Bảng (`public`) | Branch gốc (`production`) | Branch khôi phục (`demo`) | Kết quả |
| :--- | :---: | :---: | :---: |
| `users` | `6` | `6` | Khớp |
| `rooms` | `1` | `1` | Khớp |
| `room_equipment` | `5` | `5` | Khớp |
| `booking_requests` | `3` | `3` | Khớp |
| `booking_events` | `8` | `8` | Khớp |
| `room_occupancy` | `0` | `0` | Khớp |

[Lượt DS-REST local](../../pa/PA5/ket-qua-kiem-thu/TC-37-local-ds-rest-rehearsal.json) khớp khóa và dữ liệu cho cả 7 bảng trong 1.075 giây. Kết quả local không thay thế lượt kiểm bản backup trước demo trên staging.

- **Ngân**: dùng mã thiết bị ADR-005 và dữ liệu API thay cho `mock-data.js` khi chạy TC-04.
- Chưa làm: 496 tài khoản tải DS-PERF (TC-32) và script Playwright (#73).
