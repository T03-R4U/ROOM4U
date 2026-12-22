# Đối chiếu fixture với bản PA4 cuối (issue #69)

Nguồn: `pa/PA4/T03-PA4.pdf` trên `main` (commit d0fe5da, 09/12/2026). Đối chiếu ba chỗ trong PDF cho mỗi ca:
bảng fixture theo ca (§3.5.5), bảng biên và quy tắc (§4.1, §4.2) và đặc tả ca chi tiết (§5).

Kết luận chung: bốn ca nhất quán, không có chỗ nào mâu thuẫn làm sai kỳ vọng. Có ba chỗ PDF viết
chưa rõ; fixture chọn cách hiểu ghi ở cột "Cách làm trong fixture" và cần Phúc/Long xác nhận.

## TC-04: tìm phòng, nhóm 1.5

| Kiểm | §3.5.5 | §5 TC-04 | Kết quả |
|---|---|---|---|
| R02 | capacity 6, WHITEBOARD + WIFI, trống D 10:00-11:00, M-A Active D+1 10:00-11:00 | giống | Khớp |
| R03 | capacity 3, mặc định (đối chứng lọc sức chứa) | capacity 3, chỉ WHITEBOARD | Khớp |
| R05 | Active, capacity 6, chỉ WHITEBOARD, chỉ dùng cho TC-04 | giống | Khớp |
| Nhóm 1.5 | lượt tìm độc lập: ngày D, không lọc thiết bị, group size 1.5 | S02 báo lỗi ở ô group size, không hiện kết quả | Khớp, §4.1 cũng ghi 1.5 là không hợp lệ |

Cách làm trong fixture: `seed TC-04` thêm WIFI cho R02, M-A ở D+1 và R05. Giá trị 1.5 là dữ liệu nhập lúc chạy, không cần seed.

Cần lưu ý:
- PA4 chỉ ghi kỳ vọng cho giao diện S02. Phía API đã chốt trong handoff #77 (`c1b9c98`): `GET /rooms` với `groupSize=1.5` trả `422 VALIDATION_ERROR` có `fieldErrors.groupSize`.
- Dữ liệu mock của frontend (`mock-data.js`) dùng R02 capacity 8, R05 capacity 12 và mã thiết bị chữ thường, không có WIFI. TC-04 phải chạy trên dữ liệu API thật, và frontend nên đổi sang mã ADR-005 (`WHITEBOARD`, `WIFI`...).
- `photo_ref` đã thống nhất với backend #77: tên asset tải sẵn `fixture-r02.jpg`, backend chạy với `ROOM_PHOTO_REFS=fixture-r02.jpg`.

## TC-09: thời lượng và số người

| Kiểm | §3.5.5 / §4.1 | §5 TC-09 | Kết quả |
|---|---|---|---|
| Phòng, giờ | R02 capacity 6 trống, bắt đầu D 14:00 | giống | Khớp |
| Thời lượng | chấp nhận 30/60/90/120; từ chối 29/31, 59/61, 89/91, 119/121, 45, null, chữ, bỏ trống | giống | Khớp |
| Số người | chấp nhận 1, 2, 4, 5, 6; từ chối 0, 7, 1.5, null, chữ, bỏ trống | giống | Khớp |

Cách làm trong fixture: `seed TC-09` chỉ là F0 (R02 trống). Reset trước mỗi giá trị như PA4 yêu cầu (lệnh `seed` tự reset).
Tên trường trong request (`durationMinutes`, `groupSize`, `submissionKey`) lấy theo PA4 và khớp `POST /requests` trong API handoff #77.

## TC-15 A4b: duyệt khi giờ bắt đầu vượt 7 ngày

| Kiểm | §3.5.5 | §4.1 / §4.2 / §5 | Kết quả |
|---|---|---|---|
| Yêu cầu | "a separate Pending request" của S-A, R02, 2030-07-08 08:00, 60 phút, nhóm 4, seed qua tầng setup | §4.2 và §5 gọi luôn là P-A, bắt đầu 08/07/2030 08:00:00 | Khác chữ, cùng dữ liệu |
| Đồng hồ | T0 - 1 s | T0 - 1 s = 2030-07-01 07:59:59 giờ VN | Khớp |
| Kỳ vọng | | HTTP 409, vẫn Pending, không thêm event hay occupancy | Khớp; backend #77 trả `409 BOOKING_INELIGIBLE` |

Kiểm tính toán: đồng hồ 2030-07-01T00:59:59Z, giờ bắt đầu 2030-07-08T01:00:00Z, cách nhau 7 ngày 1 giây, vượt giới hạn 7 ngày (BR-04). Ở T0 và T0 + 1 s cùng giờ bắt đầu thì nằm trong giới hạn (biên của TC-08).

Cách làm trong fixture: `seed TC-15 A4b` tạo đúng một yêu cầu tên P-A với giờ trên và đặt đồng hồ T0 - 1 s. Không tạo thêm P-A ở D 14:00, vì như vậy sẽ có hai điều kiện khác baseline.

Các biến thể khác của TC-15 cũng đã khớp: A2 API (P-A đã Approved), A2 Playwright (P-A Pending, A-A và A-B cùng mở S06), A3 (R02 Suspended), A4 (đồng hồ D 14:00:00), A5 (capacity 3), A6 (B-B của S-B 14:30-15:30), A7 (M-A 14:30-15:30). A8 không dùng database, chạy ở unit test.

## TC-25: bảo trì trùng lịch

| Kiểm | §3.5.5 | §4.2 / §5 TC-25 | Kết quả |
|---|---|---|---|
| C3-C5 | R02: B-A Approved (S-A) 10:00-11:00, M-B Active 12:00-13:00; ứng viên 10:00-11:30, 12:00-12:30, 10:30-12:30 | giống | Khớp |
| C5 | ứng viên chồng cả B-A và M-B | "C5 returns only the overlapping Approved bookings"; S08 chỉ hiện B-A | Khớp: trùng cả hai nhưng danh sách xung đột chỉ gồm booking |
| Booking đã bắt đầu | đồng hồ D 10:00:01, ứng viên 10:30-11:30, giữ fixture R02 | §4.2 chỉ nhắc seed B-A | Chưa rõ có M-B không |
| AC-17 | R03: B-A Approved (S-A, nhóm 3) 10:00-11:00, P-C Pending (S-A, nhóm 3) 10:00-12:00 | giống; M-C tạo bằng thao tác, S-B gửi R03 10:00 120 phút nhóm 3 | Khớp |

Cách làm trong fixture: biến thể `started` seed cả B-A và M-B (theo §3.5.5). M-B ở 12:00-13:00 không chạm khoảng 10:30-11:30 nên kết quả không đổi dù có hay không. M-C không seed, vì PA4 yêu cầu tạo nó bằng chính thao tác đang test.

## Điểm đã chốt và còn mở

1. **Schema đã chốt.** Migration 001–003 của backend #77 trên `main` dùng đúng tên cột PA3 mà fixture dùng, trạng thái `active`/`suspended` cho phòng, `active`/`removed` cho bảo trì và `Pending`/`Approved`/`Rejected`/`Cancelled` cho yêu cầu. Migration 003 thêm `room_suspensions`. F0 có bảng này trống, cả hai chế độ reset đều dọn lịch sử, và snapshot PRE/POST ghi các dòng thay đổi. `sql/00_pa3_assumed_schema.sql` dùng để chạy thử fixture khi thiếu backend và chưa có bảng này.
2. **Đồng hồ test: đã có ở #77.** Với `ROOM4U_PROFILE=test`, backend đọc giờ quyết định bằng `SELECT coalesce(fixed_at, statement_timestamp()) FROM test_support.clock WHERE singleton`, chỉ nhận database `room4u_func...`/`room4u_test...` và tiến trình không phải production. Bản release dùng giờ thật và bỏ qua móc test.
3. **Lỗi giả cho TC-30: đã có ở #77.** Trước COMMIT, backend test kiểm `test_support.fault_hook` theo tên thao tác (`submit`, `approve`, `reject`, `cancel`, `room_create`, `room_update`, `suspend`, `resume`, `maintenance`, `maintenance_remove`); có dòng thì trả `500 INTERNAL_ERROR`. TC-30 chạy hai lượt độc lập `fault approve` và `fault room_update` (xem README).
4. **Yêu cầu Cancelled được seed:** PA4 ghi "closing event" với lý do "Room unavailable" (Admin hủy). Đã chốt theo review của Phúc: Admin chỉ hủy được booking Approved, nên fixture tạo Pending -> Approved rồi Approved -> Cancelled bởi A-A (lý do ở sự kiện cuối, không còn occupancy) cho TC-11, TC-12, TC-13, TC-29. Sinh viên tự hủy thì đi thẳng Pending -> Cancelled.
5. **Thời điểm sự kiện:** PA4 ghi tạo lúc T0 - 2 h, quyết định lúc T0 - 1 h. Khi một ca có nhiều yêu cầu (TC-11, TC-13), fixture cộng thêm 1 phút cho mỗi yêu cầu để thứ tự lịch sử không bị trùng.
6. **Firebase (còn mở):** backend không nhận emulator, nên 4 tài khoản phải có trên Firebase test project thật. Người giữ quyền project tạo tài khoản (xem `TAI-KHOAN-TEST.md`).
