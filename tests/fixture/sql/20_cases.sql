-- ROOM4U PA5 #69 - Seed theo từng ca, bám PA4 §3.5.5 "Fixture Assignment by Test Case".
-- Mỗi lần seed: database phải đang ở F0 (kiểm bằng hash), sau đó chỉ thêm đúng
-- phần của ca/biến thể. Alias là nhãn tài liệu; UUID sinh mới và ghi vào manifest.

DELETE FROM fixture.catalog;
INSERT INTO fixture.catalog (case_id, variant, title, priority, automation, default_clock, other_clocks, actors, seed_summary, db_seed, notes) VALUES
('SMOKE','base','E4 smoke: sign-in S-A/A-A, search, valid Pending submission, eligible approval','Gate','Yes','T0','{}','S-A, A-A','F0, không seed thêm',true,'Chạy trên DB sạch rồi reset về F0. Bản release dùng giờ thật.'),
('TC-01','base','Verify sign-in routes pre-created users to their role home','High','Yes','T0','{}','S-A, A-A','Không seed. Phiên trình duyệt mới cho mỗi biến thể',true,'Biến thể C dùng mật khẩu sai cố định của PA4 §3.5.1.'),
('TC-02','base','Verify protected routes reject invalid, wrong-role and wrong-owner sessions','High','Yes','T0','{}','S-A, S-B, A-A','REQ-B (S-B, R02, D 14:00-15:00, group 4, Pending)',true,'Token: không có, invalid-test-token, token hết hạn (> 61 phút).'),
('TC-03','base','Verify sign-out clears private views on back navigation and refresh','High','Yes','T0','{}','S-A','P-A của S-A, mở ở S04 trước khi đăng xuất',true,NULL),
('TC-04','base','Verify room search applies date, capacity and equipment filters','High','Yes','T0','{}','S-A','R02 thêm WIFI; M-A Active R02 D+1 10:00-11:00; thêm R05 (6 chỗ, chỉ WHITEBOARD)',true,'Lượt tìm độc lập: ngày D, không lọc thiết bị, group size 1.5 -> lỗi tại ô group size, không hiện kết quả.'),
('TC-05','base','Verify the shared schedule marks occupied periods without revealing owners','High','Yes','T0','{}','S-A (xem), S-B (chủ)','R02: B-A Approved 09:00-10:00 (S-B), REQ-B-1000 Pending (S-B) 10:00-11:00, M-A 11:00-12:00; R04 Suspended',true,NULL),
('TC-06','base','Verify overlapping valid submissions remain Pending without reserving a slot','High','Yes','T0','{}','S-A, S-B','Không seed; R02 trống lúc 14:00',true,'API dùng KEY-1 (S-A) = 11111111-1111-4111-8111-111111111111 và KEY-2 (S-B) = 22222222-2222-4222-8222-222222222222.'),
('TC-07','base','Verify submission replay returns the existing request for the same payload','High','Yes','T0','{"D 14:00:01"}','S-A, S-B','Không seed. KEY-1 cho mọi lần chạy',true,'Phát lại muộn: đặt đồng hồ D 14:00:01. Harness bỏ response đầu tiên sau commit.'),
('TC-08','base','Verify booking time validation at opening, closing and lead-time boundaries','High','Mixed','T0','{"D 13:59:59","D 14:00:00","D 14:00:01","T0-1s","T0+1s"}','S-A','Không seed. Group 4, GROUP_STUDY, key mới mỗi lần',true,'Biến thể 7 ngày bắt đầu 2030-07-08 08:00.'),
('TC-09','base','Verify booking duration and group size at admissible and invalid values','High','Mixed','T0','{}','S-A','Không seed. R02 (6 chỗ) trống, bắt đầu D 14:00',true,'Mỗi giá trị duration/group size là một biến thể riêng, reset giữa các lần.'),
('TC-10','base','Verify purpose and note use the agreed booking form contract','High','Mixed','T0','{}','S-A','Không seed. Một giá trị purpose/note mỗi biến thể',true,NULL),
('TC-11','base','Verify own requests show lifecycle states and authorized history','High','Manual','T0','{}','S-A, S-B','S-A ở R02: Pending 09-10, Approved 10-11, Rejected 11-12, Cancelled bởi A-A 12-13; S-B: Pending 14-15',true,'Event có thời điểm khác nhau (lệch 1 phút mỗi yêu cầu).'),
('TC-12','pending','Verify owner cancellation before the start and refusal at the boundary','High','Yes','D 13:59:59','{"D 14:00:00","D 14:00:01"}','S-A, S-B','Q Pending của S-A (R02, D 14:00-15:00, group 4)',true,NULL),
('TC-12','approved','Verify owner cancellation before the start and refusal at the boundary','High','Yes','D 13:59:59','{"D 14:00:00","D 14:00:01"}','S-A, S-B','Q Approved của S-A (có occupancy)',true,NULL),
('TC-12','rejected','Verify owner cancellation before the start and refusal at the boundary','High','Yes','D 13:59:59','{"D 14:00:00","D 14:00:01"}','S-A, S-B','Q Rejected của S-A',true,NULL),
('TC-12','cancelled','Verify owner cancellation before the start and refusal at the boundary','High','Yes','D 13:59:59','{"D 14:00:00","D 14:00:01"}','S-A, S-B','Q Cancelled của S-A',true,NULL),
('TC-13','base','Verify the Administrator queue defaults to Pending and supports status filters','High','Mixed','T0','{}','A-A, S-A','Seed của TC-11 (bốn trạng thái, hai chủ)',true,NULL),
('TC-14','base','Verify an eligible Pending request becomes Approved and occupies its slot','High','Yes','T0','{}','A-A','P-A',true,'Playwright UC-08.'),
('TC-15','A2-api','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','A-A','P-A đã Approved (có occupancy); A-A duyệt lại',true,'Kỳ vọng 409, không thêm event/occupancy.'),
('TC-15','A2-pw','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','A-A, A-B','P-A Pending; A-A và A-B cùng mở S06',true,'Playwright UC-08: chụp snapshot sau khi A-A duyệt, so với sau khi A-B bị từ chối.'),
('TC-15','A3','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','A-A','P-A; R02 Suspended',true,NULL),
('TC-15','A4','Verify approval refuses current ineligibility and stale state','High','Mixed','D 14:00:00','{}','A-A','P-A; đồng hồ bằng giờ bắt đầu',true,NULL),
('TC-15','A4b','Verify approval refuses current ineligibility and stale state','High','Mixed','T0-1s','{}','A-A','P-A Pending R02 bắt đầu 2030-07-08 08:00, 60 phút, group 4',true,'Đồng hồ 2030-07-01 07:59:59: giờ bắt đầu cách 7 ngày 1 giây, vượt BR-04 -> 409.'),
('TC-15','A5','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','A-A','P-A (group 4); R02 capacity 3',true,NULL),
('TC-15','A6','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','A-A','P-A; B-B Approved (S-B) R02 14:30-15:30',true,NULL),
('TC-15','A7','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','A-A','P-A; M-A Active R02 14:30-15:30',true,NULL),
('TC-15','A8','Verify approval refuses current ineligibility and stale state','High','Mixed','T0','{}','-','Không dùng database: gọi policy với duration 45',false,'Chạy ở unit test (cùng bộ với TC-41).'),
('TC-16','base','Verify concurrent overlapping approvals commit exactly one booking','Critical','Yes','T0','{}','A-A, A-B','P-A (S-A, group 4) và P-B (S-B, group 5), cùng R02 D 14:00-15:00',true,'Reset trước mỗi lượt trong 100 lượt (dùng reset tại chỗ cho nhanh).'),
('TC-17','base','Verify approval and maintenance creation cannot both occupy the same interval','Critical','Yes','T0','{}','A-A, A-B','P-A. Khối bảo trì R02 14:30-15:30 là thao tác, không seed',true,NULL),
('TC-18','pending','Verify rejection requires a valid reason and can process late Pending requests','High','Mixed','D 13:59:59','{"D 14:00:01"}','A-A, S-A','Q Pending của S-A',true,'D 14:00:01 cho biến thể Pending trễ. Lý do: 3 dấu cách, "A", A x 249, 250, 251.'),
('TC-18','approved','Verify rejection requires a valid reason and can process late Pending requests','High','Mixed','D 13:59:59','{}','A-A, S-A','Q Approved của S-A (bản riêng)',true,NULL),
('TC-19','base','Verify admin cancellation releases only an eligible Approved slot','High','Yes','D 13:59:59','{"D 14:00:00","D 14:00:01"}','A-A, S-A','B-A Approved (S-A) R02 14:00-15:00; B-B Approved (S-B) R02 15:00-16:00',true,'Lý do: "Room unavailable", 3 dấu cách, "A", A x 250, 251.'),
('TC-20','base','Verify room creation validates normalized codes and editable field boundaries','High','Mixed','T0','{}','A-A','Không seed (R02, R03 có sẵn). Mã mới R09; trùng " r02 "',true,NULL),
('TC-21','base','Verify room editing preserves room identity and rejects unsafe capacity','High','Mixed','T0','{}','A-A, S-A','R02: B-A Approved (S-A, group 4) 14:00-15:00; R03 có sẵn',true,NULL),
('TC-22','base','Verify concurrent capacity reduction and approval preserve the capacity rule','Critical','Yes','T0','{}','A-A, A-B','P-A. A-A sửa capacity 3 trong khi A-B duyệt',true,NULL),
('TC-23','base','Verify suspending and resuming a room preserves existing commitments','High','Yes','T0','{}','A-A, S-A','R02: B-A Approved 09-10, M-A Active 10-11, P-A của S-B 14-15',true,'Yêu cầu mới sau Resume: S-A, 15:00, 60 phút, group 4, key mới.'),
('TC-24','base','Verify maintenance accepts valid cross-day intervals and rejects invalid input','High','Mixed','T0','{}','A-A','R02 không có occupancy',true,'Khối D 21:30 đến D+1 07:00; mốc bằng nhau, đảo ngược; lý do 0, 1, 249, 250, 251 ký tự.'),
('TC-25','C3','Verify maintenance creation identifies conflicting records and supports explicit resolution','High','Yes','T0','{}','A-A, S-B','R02: B-A Approved (S-A) 10-11; M-B Active 12-13',true,'Ứng viên D 10:00-11:30.'),
('TC-25','C4','Verify maintenance creation identifies conflicting records and supports explicit resolution','High','Yes','T0','{}','A-A','R02: B-A Approved (S-A) 10-11; M-B Active 12-13',true,'Ứng viên D 12:00-12:30.'),
('TC-25','C5','Verify maintenance creation identifies conflicting records and supports explicit resolution','High','Yes','T0','{}','A-A','R02: B-A Approved (S-A) 10-11; M-B Active 12-13',true,'Ứng viên D 10:30-12:30; conflicts chỉ chứa B-A.'),
('TC-25','started','Verify maintenance creation identifies conflicting records and supports explicit resolution','High','Yes','D 10:00:01','{}','A-A','R02: B-A Approved (S-A) 10-11; M-B Active 12-13',true,'Ứng viên D 10:30-11:30, B-A đã bắt đầu nên không hủy được.'),
('TC-25','AC17','Verify maintenance creation identifies conflicting records and supports explicit resolution','High','Yes','T0','{}','A-A, S-B','R03: B-A Approved (S-A, group 3) 10-11; P-C Pending (S-A, group 3) 10-12',true,'Bảo trì R03 D 10:00-12:00; sau khi hủy B-A tạo được M-C; S-B gửi R03 10:00 120 phút group 3.'),
('TC-26','M1','Verify future maintenance removal retains history and releases its own interval','High','Yes','D 09:59:59','{}','A-A','R02: M-A Active 10-11; M-B Active 11-12; B-A Approved 12-13',true,NULL),
('TC-26','M2','Verify future maintenance removal retains history and releases its own interval','High','Yes','D 09:59:59','{}','A-A','Như M1; hủy hộp xác nhận',true,NULL),
('TC-26','M3','Verify future maintenance removal retains history and releases its own interval','High','Yes','D 09:59:59','{}','A-A','Như M1 nhưng M-A đã Removed',true,NULL),
('TC-26','M4','Verify future maintenance removal retains history and releases its own interval','High','Yes','D 10:00:00','{"D 10:00:01"}','A-A','Như M1',true,NULL),
('TC-27','capacity','Verify later operations read committed room and maintenance changes','High','Mixed','T0','{}','A-A, S-A','P-A (group 4); form/chi tiết mở trước khi đổi capacity 3',true,NULL),
('TC-27','maintenance','Verify later operations read committed room and maintenance changes','High','Mixed','T0','{}','A-A, S-A','P-A (group 4); tạo rồi gỡ bảo trì trên khoảng trống',true,NULL),
('TC-28','base','Verify room management derives mutually exclusive statuses and summary counts','High','Mixed','D 09:59:59','{"D 10:00:00","D 11:00:00"}','A-A','R02 Active + M-A 10-11; R03 Suspended + khối Active 10-11; R04 Active không khối',true,'Đúng ba phòng trong DS-FUNC.'),
('TC-29','approved','Verify forbidden booking actions and repeated terminal transitions are refused','High','Mixed','T0','{}','A-A, S-A','Q Approved của S-A',true,'Admin thử POST /requests.'),
('TC-29','rejected','Verify forbidden booking actions and repeated terminal transitions are refused','High','Mixed','T0','{}','A-A, S-A','Q Rejected của S-A',true,NULL),
('TC-29','cancelled','Verify forbidden booking actions and repeated terminal transitions are refused','High','Mixed','T0','{}','A-A, S-A','Q Cancelled của S-A',true,NULL),
('TC-30','base','Verify failed persistence rolls back status, occupancy and history together','Critical','Yes','T0','{}','A-A','R02 như F0; P-A (1 event, không occupancy). Bật fault hook bằng lệnh fault',true,'Hai lượt độc lập, mỗi lượt seed lại: fault approve rồi duyệt P-A; fault room_update rồi sửa R02. Kỳ vọng 500 INTERNAL_ERROR và PRE = POST.'),
('TC-31','base','Verify booking history remains ordered and unchanged after later edits','High','Mixed','T0','{}','S-A, A-A','Không seed. Bước đồng hồ 1 phút mỗi thao tác',true,'Dùng lệnh clock +1m giữa các thao tác.'),
('TC-32','base','Verify room search and own-request read P95 under the PA2 workload','High','Yes','real','{}','50 tài khoản tải','DS-PERF trên reference profile (không thuộc DS-FUNC)',false,'Chưa có trong bộ fixture này: cần 496 tài khoản tải.'),
('TC-33','base','Verify key journeys are keyboard operable and meet contrast criteria','High','Manual','T0','{}','S-A, A-A','P-A để duyệt; Pending của S-A R02 16:00-17:00 để tự hủy',true,NULL),
('TC-34','base','Verify students find and request a room in the timed acceptance task','High','Manual','real','{}','S-A, người đánh giá','F0, không request hay khối bảo trì. Giờ thật',true,'Ngày hôm sau 14:00 theo giờ thật: R02, R04 đủ cho nhóm 4, R03 không. Reset sau mỗi người.'),
('TC-35','base','Verify release uses HTTPS and protected credentials stay out of source and logs','High','Manual','real','{}','-','Không seed database',false,NULL),
('TC-36','base','Verify Must-have workflows in supported browsers and viewport sizes','High','Mixed','T0','{}','S-A, A-A','P-A để duyệt',true,'Reset cho mỗi tổ hợp trình duyệt/kích thước.'),
('TC-37','base','Verify restoration from the pre-demo backup within 30 minutes','High','Mixed','real','{}','-','DS-REST trên reference profile (không thuộc DS-FUNC)',false,NULL),
('TC-38','base','Verify Vietnamese labels and local date-time on booking and admin screens','High','Mixed','T0','{"2030-07-02T17:00:00Z"}','A-A, S-A','R02: M-A Active D 21:30 đến D+1 07:00; P-A',true,'Mốc kiểm hiển thị: 2030-07-02T17:00:00Z = 2030-07-03 00:00 giờ VN.'),
('TC-39','base','Verify invalid inputs preserve safe fields and identify corrections','High','Mixed','T0','{}','S-A, A-A','F0; mỗi biến thể âm của §4.1-4.3 dùng seed của ca gốc',true,'Seed ca gốc tương ứng (ví dụ TC-08, TC-09, TC-24), mỗi lần một biến thể.'),
('TC-40','base','Verify approval races with owner cancellation and room suspension','Critical','Yes','D 13:00:00','{}','A-A, A-B, S-A','P-A (S-A, group 4) 14:00-15:00; R02 Active, capacity 6',true,'Mỗi lần reset một cuộc đua; thứ tự ép buộc chạy ở các lần reset riêng.'),
('TC-41','base','Verify unit tests exercise success and refusal decisions in the booking policies','High','Yes','T0','{}','-','Không dùng database: fake trong bộ nhớ',false,NULL),
('TC-42','base','Verify touching intervals remain bookable while a true overlap is refused','High','Yes','T0','{}','A-A, S-A','R02: B-A Approved (S-B, group 4) 09:00-10:00; R03 trống',true,'Ứng viên: R02 08:30-09:00, R02 10:00-10:30, R02 09:30-10:30 (chồng thật), R03 09:30-10:30 group 3.');

-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fixture.seed(p_case text, p_variant text DEFAULT 'base', p_clock text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  c fixture.catalog%ROWTYPE;
  v text := coalesce(nullif(btrim(p_variant), ''), 'base');
  k text := upper(btrim(p_case));
BEGIN
  SELECT * INTO c FROM fixture.catalog WHERE case_id = k AND variant = v;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không có ca % biến thể %. %', k, v,
      coalesce('Biến thể có: ' || (SELECT string_agg(variant, ', ' ORDER BY variant) FROM fixture.catalog WHERE case_id = k),
               'Ca này không có trong danh mục (xem lệnh list).');
  END IF;
  IF NOT c.db_seed THEN
    RAISE EXCEPTION '% % không dùng DS-FUNC: %', k, v, c.seed_summary;
  END IF;

  PERFORM fixture.check_f0();                      -- chỉ seed trên F0 sạch
  DELETE FROM fixture.alias_map;
  DELETE FROM fixture.snapshots;
  UPDATE fixture.run_info SET case_id = k, variant = v,
         clock_spec = coalesce(p_clock, c.default_clock), seeded_at = now();
  PERFORM fixture.set_clock(coalesce(p_clock, c.default_clock));

  CASE k
  WHEN 'SMOKE', 'TC-01', 'TC-06', 'TC-07', 'TC-08', 'TC-09', 'TC-10', 'TC-20', 'TC-24', 'TC-31', 'TC-34', 'TC-39' THEN
    NULL;                                           -- chỉ F0

  WHEN 'TC-02' THEN
    PERFORM fixture.add_request('REQ-B', 'S-B', 'R02', 'D 14:00', 60, 'Pending');

  WHEN 'TC-03', 'TC-14', 'TC-17', 'TC-22', 'TC-30', 'TC-36', 'TC-40' THEN
    PERFORM fixture.add_request('P-A', 'S-A', 'R02', 'D 14:00', 60, 'Pending');

  WHEN 'TC-04' THEN
    PERFORM fixture.set_equipment('R02', ARRAY['WHITEBOARD', 'WIFI']);
    PERFORM fixture.add_block('M-A', 'R02', 'D+1 10:00', 'D+1 11:00');
    PERFORM fixture.add_room('R05', 'Phòng học nhóm R05', 'Tầng 5', 6, ARRAY['WHITEBOARD']);

  WHEN 'TC-05' THEN
    PERFORM fixture.add_request('B-A', 'S-B', 'R02', 'D 09:00', 60, 'Approved', p_seq => 0);
    PERFORM fixture.add_request('REQ-B-1000', 'S-B', 'R02', 'D 10:00', 60, 'Pending', p_seq => 1);
    PERFORM fixture.add_block('M-A', 'R02', 'D 11:00', 'D 12:00');
    PERFORM fixture.set_room('R04', p_state => 'suspended');

  WHEN 'TC-11', 'TC-13' THEN
    PERFORM fixture.add_request('S-A-PENDING',   'S-A', 'R02', 'D 09:00', 60, 'Pending',   p_seq => 0);
    PERFORM fixture.add_request('S-A-APPROVED',  'S-A', 'R02', 'D 10:00', 60, 'Approved',  p_seq => 1);
    PERFORM fixture.add_request('S-A-REJECTED',  'S-A', 'R02', 'D 11:00', 60, 'Rejected',  p_seq => 2);
    PERFORM fixture.add_request('S-A-CANCELLED', 'S-A', 'R02', 'D 12:00', 60, 'Cancelled', p_seq => 3);
    PERFORM fixture.add_request('S-B-PENDING',   'S-B', 'R02', 'D 14:00', 60, 'Pending',   p_seq => 4);

  WHEN 'TC-12', 'TC-18', 'TC-29' THEN
    PERFORM fixture.add_request('Q', 'S-A', 'R02', 'D 14:00', 60, initcap(v));

  WHEN 'TC-15' THEN
    IF v = 'A4b' THEN
      PERFORM fixture.add_request('P-A', 'S-A', 'R02', '2030-07-08 08:00', 60, 'Pending');
    ELSE
      PERFORM fixture.add_request('P-A', 'S-A', 'R02', 'D 14:00', 60,
                                  CASE WHEN v = 'A2-api' THEN 'Approved' ELSE 'Pending' END);
    END IF;
    IF v = 'A3' THEN PERFORM fixture.set_room('R02', p_state => 'suspended'); END IF;
    IF v = 'A5' THEN PERFORM fixture.set_room('R02', p_capacity => 3); END IF;
    IF v = 'A6' THEN PERFORM fixture.add_request('B-B', 'S-B', 'R02', 'D 14:30', 60, 'Approved', p_seq => 1); END IF;
    IF v = 'A7' THEN PERFORM fixture.add_block('M-A', 'R02', 'D 14:30', 'D 15:30', p_seq => 1); END IF;

  WHEN 'TC-16' THEN
    PERFORM fixture.add_request('P-A', 'S-A', 'R02', 'D 14:00', 60, 'Pending', p_group => 4, p_seq => 0);
    PERFORM fixture.add_request('P-B', 'S-B', 'R02', 'D 14:00', 60, 'Pending', p_group => 5, p_seq => 1);

  WHEN 'TC-19' THEN
    PERFORM fixture.add_request('B-A', 'S-A', 'R02', 'D 14:00', 60, 'Approved', p_seq => 0);
    PERFORM fixture.add_request('B-B', 'S-B', 'R02', 'D 15:00', 60, 'Approved', p_seq => 1);

  WHEN 'TC-21' THEN
    PERFORM fixture.add_request('B-A', 'S-A', 'R02', 'D 14:00', 60, 'Approved');

  WHEN 'TC-23' THEN
    PERFORM fixture.add_request('B-A', 'S-A', 'R02', 'D 09:00', 60, 'Approved', p_seq => 0);
    PERFORM fixture.add_block('M-A', 'R02', 'D 10:00', 'D 11:00', p_seq => 1);
    PERFORM fixture.add_request('P-A', 'S-B', 'R02', 'D 14:00', 60, 'Pending', p_seq => 2);  -- PA4: P-A thuộc S-B

  WHEN 'TC-25' THEN
    IF v = 'AC17' THEN
      PERFORM fixture.add_request('B-A', 'S-A', 'R03', 'D 10:00', 60, 'Approved', p_group => 3, p_seq => 0);
      PERFORM fixture.add_request('P-C', 'S-A', 'R03', 'D 10:00', 120, 'Pending', p_group => 3, p_seq => 1);
    ELSE
      PERFORM fixture.add_request('B-A', 'S-A', 'R02', 'D 10:00', 60, 'Approved', p_seq => 0);
      PERFORM fixture.add_block('M-B', 'R02', 'D 12:00', 'D 13:00', p_seq => 1);
    END IF;

  WHEN 'TC-26' THEN
    PERFORM fixture.add_block('M-A', 'R02', 'D 10:00', 'D 11:00',
                              CASE WHEN v = 'M3' THEN 'removed' ELSE 'active' END, p_seq => 0);
    PERFORM fixture.add_block('M-B', 'R02', 'D 11:00', 'D 12:00', p_seq => 1);
    PERFORM fixture.add_request('B-A', 'S-A', 'R02', 'D 12:00', 60, 'Approved', p_seq => 2);

  WHEN 'TC-27' THEN
    PERFORM fixture.add_request('P-A', 'S-A', 'R02', 'D 14:00', 60, 'Pending');

  WHEN 'TC-28' THEN
    PERFORM fixture.add_block('M-A', 'R02', 'D 10:00', 'D 11:00', p_seq => 0);
    PERFORM fixture.set_room('R03', p_state => 'suspended');
    PERFORM fixture.add_block('M-R03', 'R03', 'D 10:00', 'D 11:00', p_seq => 1);

  WHEN 'TC-33' THEN
    PERFORM fixture.add_request('P-A', 'S-A', 'R02', 'D 14:00', 60, 'Pending', p_seq => 0);
    PERFORM fixture.add_request('P-OWN', 'S-A', 'R02', 'D 16:00', 60, 'Pending', p_seq => 1);

  WHEN 'TC-38' THEN
    PERFORM fixture.add_block('M-A', 'R02', 'D 21:30', 'D+1 07:00', p_seq => 0);
    PERFORM fixture.add_request('P-A', 'S-A', 'R02', 'D 14:00', 60, 'Pending', p_seq => 1);

  WHEN 'TC-42' THEN
    PERFORM fixture.add_request('B-A', 'S-B', 'R02', 'D 09:00', 60, 'Approved');

  ELSE
    RAISE EXCEPTION 'Ca % có trong danh mục nhưng chưa có seed', k;
  END CASE;

  PERFORM fixture.take_snapshot('PRE');
  RETURN fixture.manifest();
END $$;
