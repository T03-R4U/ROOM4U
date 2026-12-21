
// Room4U - Mock room data
// Replace this data source with the backend API when available.

export const mockRooms = [
  {
    id: "R01",
    name: "Phòng R01",
    capacity: 6,
    floor: 2,
    amenities: ["whiteboard", "screen", "wifi"],
    status: "active",
    image: "../../assets/images/rooms/room-r01.jpg",
    imageAlt: "Không gian phòng học nhóm R01"
  },
  {
    id: "R02",
    name: "Phòng R02",
    capacity: 8,
    floor: 2,
    amenities: ["whiteboard", "screen"],
    status: "active",
    image: "../../assets/images/rooms/room-r02.jpg",
    imageAlt: "Không gian phòng học nhóm R02"
  },
  {
    id: "R03",
    name: "Phòng R03",
    capacity: 4,
    floor: 1,
    amenities: ["screen", "power", "wifi"],
    status: "active",
    image: "../../assets/images/rooms/room-r03.jpg",
    imageAlt: "Không gian phòng học nhóm R03"
  },
  {
    id: "R04",
    name: "Phòng R04",
    capacity: 4,
    floor: 3,
    amenities: ["whiteboard", "air-conditioning"],
    status: "active",
    image: "../../assets/images/rooms/room-r04.jpg",
    imageAlt: "Không gian phòng học nhóm R04"
  },
  {
    id: "R05",
    name: "Phòng R05",
    capacity: 12,
    floor: 3,
    amenities: ["whiteboard", "screen", "air-conditioning"],
    status: "active",
    image: "../../assets/images/rooms/room-r05.jpg",
    imageAlt: "Không gian phòng học nhóm R05"
  },
  {
    id: "R06",
    name: "Phòng R06",
    capacity: 6,
    floor: 2,
    amenities: ["screen", "power"],
    status: "active",
    image: "../../assets/images/rooms/room-r06.jpg",
    imageAlt: "Không gian phòng học nhóm R06"
  },
  {
    id: "R07",
    name: "Phòng R07",
    capacity: 8,
    floor: 1,
    amenities: ["whiteboard", "screen", "power"],
    status: "active",
    image: "../../assets/images/rooms/room-r07.jpg",
    imageAlt: "Không gian phòng học nhóm R07"
  },
  {
    id: "R08",
    name: "Phòng R08",
    capacity: 6,
    floor: 3,
    amenities: ["screen", "air-conditioning"],
    status: "suspended",
    image: "../../assets/images/rooms/room-r08.jpg",
    imageAlt: "Không gian phòng học nhóm R08"
  }
];

export const amenityLabels = {
  whiteboard: "Bảng trắng",
  screen: "Màn hình",
  power: "Ổ cắm điện",
  "air-conditioning": "Điều hòa",
  wifi: "Wi-Fi"
};

export function getRoomById(roomId) {
  return mockRooms.find(room => room.id === roomId) ?? null;
}

// Demo request data for S04 - Student's requests
export const mockRequests = [
  {
    id: "REQ-20261028-001",
    roomId: "R01",
    roomName: "Phòng R01",
    date: "2026-10-28",
    dateLabel: "28/10/2026",
    start: "13:00",
    end: "15:00",
    purpose: "Học nhóm",
    purposeDetail: "Họp nhóm làm bài tập môn CSDL",
    status: "pending",
    participants: 4,
    submitted: "28/10/2026 14:25",
    floor: "Tầng 2",
    capacity: 6,
    amenities: "Bảng trắng, Màn hình",
    note: "",
    course: "Cơ sở dữ liệu",
    description: "Họp nhóm môn Cơ sở dữ liệu để trao đổi bài tập."
  },
  {
    id: "REQ-20261026-003",
    roomId: "R02",
    roomName: "Phòng R02",
    date: "2026-10-30",
    dateLabel: "30/10/2026",
    start: "09:00",
    end: "11:00",
    purpose: "Thảo luận đồ án",
    purposeDetail: "Thảo luận đồ án môn học",
    status: "approved",
    participants: 5,
    submitted: "25/10/2026 10:15",
    floor: "Tầng 2",
    capacity: 8,
    amenities: "Bảng trắng, Màn hình",
    note: "Chuẩn bị máy tính.",
    course: "Phát triển phần mềm",
    description: "Thảo luận và phân chia công việc đồ án."
  },
  {
    id: "REQ-20261024-002",
    roomId: "R03",
    roomName: "Phòng R03",
    date: "2026-11-02",
    dateLabel: "02/11/2026",
    start: "14:00",
    end: "16:00",
    purpose: "Nghiên cứu",
    purposeDetail: "Nghiên cứu tài liệu nhóm",
    status: "approved",
    participants: 3,
    submitted: "24/10/2026 09:40",
    floor: "Tầng 1",
    capacity: 4,
    amenities: "Màn hình, Ổ cắm điện",
    note: "",
    course: "Cơ sở dữ liệu",
    description: "Nghiên cứu tài liệu và tổng hợp kết quả."
  },
  {
    id: "REQ-20261020-004",
    roomId: "R04",
    roomName: "Phòng R04",
    date: "2026-10-28",
    dateLabel: "28/10/2026",
    start: "08:00",
    end: "10:00",
    purpose: "Làm bài tập",
    purposeDetail: "Làm bài tập nhóm",
    status: "approved",
    participants: 4,
    submitted: "20/10/2026 16:05",
    floor: "Tầng 3",
    capacity: 4,
    amenities: "Bảng trắng, Điều hòa",
    note: "Không có.",
    course: "Lập trình hướng đối tượng",
    description: "Thực hiện bài tập nhóm."
  },

  // 3 yêu cầu mới đang chờ duyệt
  {
    id: "REQ-20261215-005",
    roomId: "R05",
    roomName: "Phòng R05",
    date: "2026-12-15",
    dateLabel: "15/12/2026",
    start: "09:00",
    end: "10:30",
    purpose: "Học nhóm",
    purposeDetail: "Ôn tập và chuẩn bị bài thuyết trình nhóm",
    status: "pending",
    participants: 6,
    submitted: "13/12/2026 08:35",
    floor: "Tầng 3",
    capacity: 12,
    amenities: "Bảng trắng, Màn hình, Điều hòa",
    note: "Cần sử dụng màn hình trình chiếu.",
    course: "Kỹ nghệ phần mềm",
    description: "Ôn tập nội dung môn học và hoàn thiện slide thuyết trình."
  },
  {
    id: "REQ-20261216-006",
    roomId: "R02",
    roomName: "Phòng R02",
    date: "2026-12-16",
    dateLabel: "16/12/2026",
    start: "13:30",
    end: "15:00",
    purpose: "Thảo luận đồ án",
    purposeDetail: "Trao đổi phân chia công việc và rà soát tiến độ đồ án",
    status: "pending",
    participants: 5,
    submitted: "13/12/2026 09:10",
    floor: "Tầng 2",
    capacity: 8,
    amenities: "Bảng trắng, Màn hình",
    note: "Không có.",
    course: "Phát triển phần mềm",
    description: "Nhóm họp để thống nhất các đầu việc và kiểm tra tiến độ đồ án."
  },
  {
    id: "REQ-20261218-007",
    roomId: "R06",
    roomName: "Phòng R06",
    date: "2026-12-18",
    dateLabel: "18/12/2026",
    start: "08:00",
    end: "09:30",
    purpose: "Nghiên cứu",
    purposeDetail: "Nghiên cứu tài liệu và trao đổi kết quả",
    status: "pending",
    participants: 4,
    submitted: "13/12/2026 10:05",
    floor: "Tầng 2",
    capacity: 6,
    amenities: "Màn hình, Ổ cắm điện",
    note: "Mang theo laptop cá nhân.",
    course: "Cơ sở dữ liệu",
    description: "Đọc tài liệu, tổng hợp kết quả nghiên cứu và chuẩn bị nội dung báo cáo."
  },

  {
    id: "REQ-TEST-APPROVED-001",
    roomId: "R02",
    roomName: "Phòng R02",
    date: "2026-12-21",
    dateLabel: "21/12/2026",
    start: "10:00",
    end: "12:00",
    purpose: "Học nhóm",
    purposeDetail: "Kiểm tra lịch đặt đã duyệt",
    status: "approved",
    participants: 5,
    submitted: "19/12/2026 09:00",
    floor: "Tầng 2",
    capacity: 8,
    amenities: "Bảng trắng, Màn hình",
    note: ""
},
];




// Demo history data for S05 - completed, rejected and cancelled requests.
// Keep all S05 fixtures in this shared data source.
export const mockHistoryRequests = [
  {
    id: "REQ-20261018-005", roomId: "R05", date: "2026-10-18", dateLabel: "18/10/2026",
    start: "08:00", end: "10:00", purpose: "Học nhóm", status: "rejected",
    participants: 6, course: "Cơ sở dữ liệu", submitted: "16/10/2026 09:20",
    description: "Ôn tập nội dung môn Cơ sở dữ liệu.", decisionNote: "Phòng đã có lịch đặt được duyệt."
  },
  {
    id: "REQ-20261012-006", roomId: "R02", date: "2026-10-12", dateLabel: "12/10/2026",
    start: "13:00", end: "15:00", purpose: "Thảo luận đồ án", status: "cancelled",
    participants: 5, course: "Phát triển phần mềm", submitted: "10/10/2026 14:10",
    description: "Trao đổi tiến độ đồ án.", decisionNote: "Sinh viên đã chủ động hủy yêu cầu."
  },
  {
    id: "REQ-20261010-004", roomId: "R03", date: "2026-10-10", dateLabel: "10/10/2026",
    start: "09:00", end: "11:00", purpose: "Nghiên cứu", status: "completed",
    participants: 3, course: "Cơ sở dữ liệu", submitted: "08/10/2026 08:45",
    description: "Nghiên cứu tài liệu và tổng hợp kết quả.", decisionNote: "Đã sử dụng phòng."
  },
  {
    id: "REQ-20261005-007", roomId: "R01", date: "2026-10-05", dateLabel: "05/10/2026",
    start: "14:00", end: "16:00", purpose: "Làm bài tập", status: "completed",
    participants: 4, course: "Lập trình hướng đối tượng", submitted: "03/10/2026 16:30",
    description: "Hoàn thành bài tập nhóm.", decisionNote: "Đã sử dụng phòng."
  },
  {
    id: "REQ-20260928-003", roomId: "R04", date: "2026-09-28", dateLabel: "28/09/2026",
    start: "10:00", end: "12:00", purpose: "Thảo luận đồ án", status: "rejected",
    participants: 4, course: "Kỹ nghệ phần mềm", submitted: "25/09/2026 11:05",
    description: "Thảo luận phân chia công việc.", decisionNote: "Thông tin yêu cầu chưa phù hợp."
  },
  {
    id: "REQ-20260920-008", roomId: "R06", date: "2026-09-20", dateLabel: "20/09/2026",
    start: "08:00", end: "09:30", purpose: "Học nhóm", status: "completed",
    participants: 4, course: "Toán rời rạc", submitted: "18/09/2026 13:15",
    description: "Ôn tập trước kỳ kiểm tra.", decisionNote: "Đã sử dụng phòng."
  },
  {
    id: "REQ-20260915-002", roomId: "R02", date: "2026-09-15", dateLabel: "15/09/2026",
    start: "15:00", end: "17:00", purpose: "Nghiên cứu", status: "cancelled",
    participants: 5, course: "Cấu trúc dữ liệu", submitted: "13/09/2026 10:00",
    description: "Tra cứu tài liệu học tập.", decisionNote: "Sinh viên đã chủ động hủy yêu cầu."
  },
  {
    id: "REQ-20260908-009", roomId: "R07", date: "2026-09-08", dateLabel: "08/09/2026",
    start: "13:30", end: "15:00", purpose: "Làm bài tập", status: "completed",
    participants: 6, course: "Lập trình hướng đối tượng", submitted: "06/09/2026 09:00",
    description: "Làm bài tập thực hành theo nhóm.", decisionNote: "Đã sử dụng phòng."
  },
  {
    id: "REQ-20260901-010", roomId: "R05", date: "2026-09-01", dateLabel: "01/09/2026",
    start: "09:00", end: "11:00", purpose: "Thảo luận đồ án", status: "rejected",
    participants: 7, course: "Phát triển phần mềm", submitted: "29/08/2026 15:40",
    description: "Trao đổi kế hoạch thực hiện đồ án.", decisionNote: "Phòng không đáp ứng lịch yêu cầu."
  },
  {
    id: "REQ-20260825-011", roomId: "R01", date: "2026-08-25", dateLabel: "25/08/2026",
    start: "08:00", end: "10:00", purpose: "Học nhóm", status: "completed",
    participants: 4, course: "Cơ sở dữ liệu", submitted: "23/08/2026 08:30",
    description: "Chuẩn bị nội dung thuyết trình.", decisionNote: "Đã sử dụng phòng."
  },
  {
    id: "REQ-20260818-012", roomId: "R08", date: "2026-08-18", dateLabel: "18/08/2026",
    start: "14:00", end: "16:00", purpose: "Nghiên cứu", status: "cancelled",
    participants: 3, course: "Toán rời rạc", submitted: "16/08/2026 12:10",
    description: "Nghiên cứu tài liệu môn học.", decisionNote: "Sinh viên đã chủ động hủy yêu cầu."
  },
  {
    id: "REQ-20260810-013", roomId: "R03", date: "2026-08-10", dateLabel: "10/08/2026",
    start: "10:00", end: "12:00", purpose: "Làm bài tập", status: "completed",
    participants: 4, course: "Lập trình C++", submitted: "08/08/2026 16:20",
    description: "Thực hiện bài tập lập trình theo nhóm.", decisionNote: "Đã sử dụng phòng."
  }
];

// Demo schedule fixtures for the S02.2 frontend preview.
// Pending requests are intentionally excluded; only approved bookings and maintenance block availability.
// Demo schedule fixtures for the S02.2 frontend preview.
// Pending requests are intentionally excluded.
// Only approved bookings and maintenance blocks affect availability.

export function getDemoSchedule(roomId, date) {
  const schedules = {
    // R01: Có lịch đặt chỗ và bảo trì
    R01: [
      { start: "08:00", end: "10:00", status: "free", label: "Trống" },
      { start: "10:00", end: "12:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "12:00", end: "13:00", status: "maintenance", label: "Đang bảo trì" },
      { start: "13:00", end: "15:00", status: "free", label: "Trống" },
      { start: "15:00", end: "17:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "17:00", end: "20:00", status: "free", label: "Trống" }
    ],

    // R02: Có hai khoảng thời gian đã được đặt
    R02: [
      { start: "08:00", end: "09:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "09:00", end: "11:00", status: "free", label: "Trống" },
      { start: "11:00", end: "13:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "13:00", end: "16:00", status: "free", label: "Trống" },
      { start: "16:00", end: "18:00", status: "maintenance", label: "Đang bảo trì" },
      { start: "18:00", end: "20:00", status: "free", label: "Trống" }
    ],

    // R03: Phần lớn thời gian còn trống
    R03: [
      { start: "08:00", end: "10:00", status: "free", label: "Trống" },
      { start: "10:00", end: "11:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "11:00", end: "14:00", status: "free", label: "Trống" },
      { start: "14:00", end: "15:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "15:00", end: "20:00", status: "free", label: "Trống" }
    ],

    // R04: Có nhiều khung giờ đã được đặt
    R04: [
      { start: "08:00", end: "09:00", status: "free", label: "Trống" },
      { start: "09:00", end: "12:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "12:00", end: "14:00", status: "free", label: "Trống" },
      { start: "14:00", end: "17:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "17:00", end: "20:00", status: "free", label: "Trống" }
    ],

    // R05: Có một khoảng thời gian bảo trì
    R05: [
      { start: "08:00", end: "10:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "10:00", end: "12:00", status: "free", label: "Trống" },
      { start: "12:00", end: "14:00", status: "maintenance", label: "Đang bảo trì" },
      { start: "14:00", end: "16:00", status: "free", label: "Trống" },
      { start: "16:00", end: "18:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "18:00", end: "20:00", status: "free", label: "Trống" }
    ],

    // R06: Có các khung giờ đặt chỗ xen kẽ
    R06: [
      { start: "08:00", end: "11:00", status: "free", label: "Trống" },
      { start: "11:00", end: "13:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "13:00", end: "14:00", status: "free", label: "Trống" },
      { start: "14:00", end: "16:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "16:00", end: "20:00", status: "free", label: "Trống" }
    ],

    // R07: Có một khoảng bảo trì và một lịch đặt chỗ
    R07: [
      { start: "08:00", end: "10:00", status: "maintenance", label: "Đang bảo trì" },
      { start: "10:00", end: "12:00", status: "free", label: "Trống" },
      { start: "12:00", end: "15:00", status: "booked", label: "Đã có đặt chỗ" },
      { start: "15:00", end: "17:00", status: "free", label: "Trống" },
      { start: "17:00", end: "20:00", status: "booked", label: "Đã có đặt chỗ" }
    ],

    // R08: Phòng đang tạm ngưng hoạt động
    R08: [
      { start: "08:00", end: "20:00", status: "maintenance", label: "Phòng tạm ngưng" }
    ]
  };

  return schedules[roomId] ?? [
    { start: "08:00", end: "20:00", status: "free", label: "Trống" }
  ];
}


// Room4U - Demo data for Admin request management screen
// Keep this dataset in the shared mock-data.js file.
export const mockAdminRequests = [
  { id: "RQ-1024", roomId: "A-02", roomName: "Phòng nhóm A-02", date: "2026-10-31", dateLabel: "31/10/2026", start: "09:00", end: "10:30", participants: 4, purpose: "Học nhóm", sender: "Hôm nay, 08:42", student: "Nguyễn Minh Anh", email: "nguyenminhanh@fit.hcmus.edu.vn", status: "pending", note: "Ôn tập nội dung môn học và chuẩn bị bài thuyết trình." },
  { id: "RQ-1023", roomId: "B-01", roomName: "Phòng nhóm B-01", date: "2026-10-31", dateLabel: "31/10/2026", start: "10:00", end: "11:00", participants: 6, purpose: "Thảo luận đồ án", sender: "Hôm nay, 08:15", student: "Trần Quốc Bảo", email: "tranquocbao@fit.hcmus.edu.vn", status: "pending", note: "Trao đổi tiến độ và phân chia công việc đồ án." },
  { id: "RQ-1022", roomId: "A-01", roomName: "Phòng nhóm A-01", date: "2026-10-31", dateLabel: "31/10/2026", start: "14:00", end: "16:00", participants: 3, purpose: "Nghiên cứu", sender: "Hôm nay, 07:58", student: "Lê Hoàng Yến", email: "lehoangyen@fit.hcmus.edu.vn", status: "pending", note: "Nghiên cứu tài liệu và tổng hợp kết quả." },
  { id: "RQ-1021", roomId: "C-02", roomName: "Phòng nhóm C-02", date: "2026-11-01", dateLabel: "01/11/2026", start: "08:00", end: "09:30", participants: 5, purpose: "Học nhóm", sender: "Hôm qua, 16:35", student: "Phạm Gia Huy", email: "phamgiahuy@fit.hcmus.edu.vn", status: "approved", note: "Ôn tập trước kỳ kiểm tra." },
  { id: "RQ-1020", roomId: "A-03", roomName: "Phòng nhóm A-03", date: "2026-11-01", dateLabel: "01/11/2026", start: "13:00", end: "15:00", participants: 8, purpose: "Thảo luận đồ án", sender: "Hôm qua, 15:20", student: "Võ Thanh Tùng", email: "vothanhtung@fit.hcmus.edu.vn", status: "approved", note: "Họp nhóm để rà soát tiến độ." },
  { id: "RQ-1019", roomId: "B-02", roomName: "Phòng nhóm B-02", date: "2026-11-02", dateLabel: "02/11/2026", start: "09:00", end: "11:00", participants: 4, purpose: "Làm bài tập", sender: "Hôm qua, 14:10", student: "Đặng Thu Hà", email: "dangthuha@fit.hcmus.edu.vn", status: "approved", note: "Hoàn thành bài tập thực hành." },
  { id: "RQ-1018", roomId: "A-01", roomName: "Phòng nhóm A-01", date: "2026-11-02", dateLabel: "02/11/2026", start: "14:00", end: "16:00", participants: 5, purpose: "Nghiên cứu", sender: "12/12/2026, 10:12", student: "Nguyễn Nhật Nam", email: "nguyennhatnam@fit.hcmus.edu.vn", status: "approved", note: "Đọc tài liệu và chuẩn bị báo cáo." },
  { id: "RQ-1017", roomId: "C-01", roomName: "Phòng nhóm C-01", date: "2026-11-03", dateLabel: "03/11/2026", start: "08:30", end: "10:00", participants: 6, purpose: "Học nhóm", sender: "12/12/2026, 09:40", student: "Bùi Khánh Linh", email: "buikhanhlinh@fit.hcmus.edu.vn", status: "approved", note: "Chuẩn bị bài thuyết trình." },
  { id: "RQ-1016", roomId: "B-03", roomName: "Phòng nhóm B-03", date: "2026-11-03", dateLabel: "03/11/2026", start: "13:30", end: "15:00", participants: 4, purpose: "Làm bài tập", sender: "12/12/2026, 08:55", student: "Hồ Đức Anh", email: "hoducanh@fit.hcmus.edu.vn", status: "rejected", note: "Khung giờ bị trùng với lịch đã được duyệt." },
  { id: "RQ-1015", roomId: "A-02", roomName: "Phòng nhóm A-02", date: "2026-11-04", dateLabel: "04/11/2026", start: "10:00", end: "12:00", participants: 7, purpose: "Thảo luận đồ án", sender: "11/12/2026, 16:20", student: "Mai Phương Thảo", email: "maiphuongthao@fit.hcmus.edu.vn", status: "rejected", note: "Số người tham gia vượt quá sức chứa phòng." },
  { id: "RQ-1014", roomId: "C-02", roomName: "Phòng nhóm C-02", date: "2026-11-05", dateLabel: "05/11/2026", start: "15:00", end: "16:30", participants: 3, purpose: "Nghiên cứu", sender: "11/12/2026, 14:05", student: "Đỗ Minh Khang", email: "domin hkhang@fit.hcmus.edu.vn".replace(" ", ""), status: "cancelled", note: "Sinh viên đã chủ động hủy yêu cầu." }
];
 

// S08 - Room Availability & Maintenance
// Lịch bảo trì demo dùng cùng mã phòng R01-R08 với mockRooms.
export const mockMaintenanceSchedules = [
  { id: "M-001", roomId: "R01", startDate: "2026-12-15", endDate: "2026-12-15", startTime: "12:00", endTime: "13:00", reason: "Kiểm tra thiết bị trình chiếu", status: "ACTIVE", createdAt: "2026-12-10T09:00:00" },
  { id: "M-002", roomId: "R05", startDate: "2026-12-17", endDate: "2026-12-17", startTime: "13:00", endTime: "15:00", reason: "Bảo trì hệ thống điều hòa", status: "ACTIVE", createdAt: "2026-12-11T10:30:00" },
  { id: "M-003", roomId: "R07", startDate: "2026-12-20", endDate: "2026-12-20", startTime: "08:00", endTime: "10:00", reason: "Kiểm tra ổ cắm điện", status: "ACTIVE", createdAt: "2026-12-12T08:00:00" }
];

// Dữ liệu booking được S08 sử dụng: chỉ yêu cầu đã duyệt mới chiếm lịch.
export const mockRoomSchedules = mockRequests.filter(request => request.status === "approved").map(request => ({
  id: request.id, roomId: request.roomId, date: request.date,
  startTime: request.start, endTime: request.end, status: "APPROVED",
  label: request.purpose || "Đã duyệt"
}));

