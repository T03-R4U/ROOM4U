# Room4U – Test Routes & Locators

**Mục đích:** Bàn giao đường dẫn màn hình (routes) và bộ chọn phần tử giao diện (locators) cho thành viên phụ trách viết Playwright test.

**Nguồn đối chiếu:** `frontend(5).zip`. Các route và ID dưới đây được đối chiếu với HTML/JavaScript trong ZIP. Đây là tài liệu bàn giao frontend mock, không phải cam kết rằng các luồng nghiệp vụ đã kết nối API thật.

---

## 1. Quy ước

- **Route:** đường dẫn mở một trang trong frontend.
- **Locator:** selector để Playwright tìm một phần tử HTML, ví dụ `#email` tìm phần tử có `id="email"`.
- `#ten-id` là locator theo ID.
- `.ten-class` là locator theo class.
- `[data-attribute="value"]` là locator theo thuộc tính `data-*`.
- Các locator theo ID thường ổn định hơn selector phụ thuộc vị trí như `div:nth-child(2)`.

### Base URL

Khi chạy bằng VS Code Live Server, dùng origin đang hiển thị trên trình duyệt, ví dụ:

```text
http://127.0.0.1:5501
```

Không cố định port nếu Live Server của máy đang dùng port khác. Trong ví dụ bên dưới, `{BASE_URL}` đại diện cho origin thực tế.

---

## 2. Routes

| Màn hình | Đường dẫn tương đối | Ghi chú |
|---|---|---|
| S01 – Login | `/index.html` | Trang đăng nhập chung |
| S02 – Student Room Search | `/pages/student/room-search.html` | Tìm/lọc phòng |
| S02 – Room Availability | `/pages/student/room-availability.html?room=R01&date=YYYY-MM-DD` | Lịch khả dụng theo phòng và ngày |
| S04 – Student My Requests | `/pages/student/my-requests.html` | Danh sách yêu cầu của Student |
| S04 – Student Request Detail | `/pages/student/request-detail.html?id=<request-id>` | Chi tiết yêu cầu; cần ID hợp lệ trong dữ liệu |
| Student History | `/pages/student/history.html` | Lịch sử yêu cầu |
| S05 – Admin Request Queue | `/pages/admin/request-management.html` | Hàng đợi yêu cầu |
| S06 – Admin Request Detail | `/pages/admin/request-detail.html?id=<request-id>` | Chi tiết yêu cầu; cần ID hợp lệ trong mock data |
| S07 – Admin Room Management | `/pages/admin/room-management.html` | Quản lý phòng |
| S08 – Admin Availability & Maintenance | `/pages/admin/availability-maintenance.html` | Khả dụng và bảo trì |

### Ví dụ URL đầy đủ

```text
{BASE_URL}/index.html
{BASE_URL}/pages/student/room-search.html
{BASE_URL}/pages/student/room-availability.html?room=R01&date=2026-12-15
{BASE_URL}/pages/student/my-requests.html
{BASE_URL}/pages/admin/request-management.html
{BASE_URL}/pages/admin/request-detail.html?id=RQ-1024
```

**Lưu ý về query parameters:**

- Trang lịch phòng nhận `room` và `date`. Dùng mã phòng có trong mock data; `R01` là ví dụ.
- Trang chi tiết yêu cầu nhận `id`. Không mặc định `RQ-1024` luôn tồn tại; hãy lấy ID thực tế từ fixture/danh sách đang hiển thị.
- Nếu test bắt đầu từ trang trước và click vào một dòng/phòng, ưu tiên đi theo thao tác giao diện thay vì tự ghép URL chi tiết.

---

## 3. Locator – Login (S01)

Trang: `index.html`

| Thành phần | Locator | Mục đích |
|---|---|---|
| Form đăng nhập | `#loginForm` | Form submit đăng nhập |
| Email | `#email` | Nhập email |
| Thông báo lỗi email | `#emailError` | Hiển thị lỗi email |
| Mật khẩu | `#password` | Nhập mật khẩu |
| Nút hiện/ẩn mật khẩu | `#togglePassword` | Đổi trạng thái hiển thị mật khẩu |
| Icon hiện/ẩn mật khẩu | `#eyeIcon` | Icon bên trong nút |
| Thông báo lỗi mật khẩu | `#passwordError` | Hiển thị lỗi mật khẩu |
| Thông báo chung | `#formMessage` | Hiển thị thông báo kết quả |
| Nút Login | `.login-button` | Nút submit đăng nhập |

Ví dụ Playwright:

```js
await page.locator("#email").fill("student@example.com");
await page.locator("#password").fill("your-test-password");
await page.locator(".login-button").click();
```

Dùng tài khoản test được nhóm cấp. Không ghi mật khẩu thật vào file test hoặc commit.

---

## 4. Locator – Student

### 4.1. S02 – Room Search

Trang: `pages/student/room-search.html`

| Thành phần | Locator |
|---|---|
| Form tìm phòng | `#roomSearchForm` |
| Ngày sử dụng | `#usageDate` |
| Số người | `#peopleCount` |
| Tiêu đề lịch | `#calendar-title` |
| Nhãn tháng | `#calendarMonthLabel` |
| Các ngày trên lịch | `#calendarDays` |
| Tiêu đề danh sách phòng | `#room-list-title` |
| Số lượng kết quả | `#roomResultCount` |
| Danh sách/thẻ phòng | `#roomGrid` |
| Thông báo không có phòng | `#emptyRoomMessage` |
| Dialog thông tin phòng | `#availabilityDialog` |
| Tiêu đề dialog | `#availabilityTitle` |
| Nội dung dialog | `#availabilityContent` |
| Nút tạo booking/mở lịch | `#createBookingButton` |

Các ID `#R01`, `#R02`, ... có xuất hiện trong HTML cho các phòng demo. Tuy nhiên một số ID lặp lại trong markup (mã phòng được dùng ở nhiều phần tử), vì vậy **không nên dùng `#R01` làm locator duy nhất** nếu chưa xác định đúng phần tử. Nên ưu tiên locator theo role/name hoặc bổ sung `data-testid` duy nhất cho từng card/nút.

### 4.2. S02/S03 – Room Availability và Booking Request

Trang: `pages/student/room-availability.html?room=R01&date=YYYY-MM-DD`

| Thành phần | Locator |
|---|---|
| Tiêu đề phòng | `#availabilityRoomHeading` |
| Ảnh phòng | `#availabilityRoomImage` |
| Trạng thái phòng | `#availabilityRoomStatus` |
| Tên phòng | `#availabilityRoomName` |
| Sức chứa | `#availabilityCapacity` |
| Tiện ích | `#availabilityAmenities` |
| Tầng | `#availabilityFloor` |
| Mô tả | `#availabilityDescription` |
| Ngày xem lịch | `#availabilityDate` |
| Ngày trước | `#previousDay` |
| Nhãn ngày lịch | `#scheduleDateLabel` |
| Ngày tiếp theo | `#nextDay` |
| Tiêu đề lịch | `#scheduleTitle` |
| Timeline lịch | `#scheduleTimeline` |
| Khu vực khung giờ chọn | `#scheduleSelection` |
| Nhãn giờ đã chọn | `#selectedTimeLabel` |
| Nút gửi yêu cầu | `#sendBookingRequest` |
| Feedback lịch | `#scheduleFeedback` |

Các slot giờ được tạo động. JavaScript có dùng class `.schedule-slot.is-selected` cho slot được chọn. Ví dụ:

```js
page.locator(".schedule-slot")
page.locator(".schedule-slot.is-selected")
```

Nếu cần chọn một slot cụ thể, nên dùng accessible name/text hiển thị của slot hoặc bổ sung `data-testid`/`data-start-time` ổn định; tránh chọn theo thứ tự phần tử.

#### Form S03

| Thành phần | Locator |
|---|---|
| Dialog booking | `#s03BookingDialog` |
| Tiêu đề dialog | `#s03Title` |
| Nút đóng | `#s03Close` |
| Ảnh phòng | `#s03RoomImage` |
| Tên phòng | `#s03RoomName` |
| Sức chứa | `#s03RoomCapacity` |
| Tiện ích | `#s03RoomAmenities` |
| Tầng | `#s03RoomFloor` |
| Trạng thái | `#s03RoomStatus` |
| Nút đổi phòng | `#s03ChangeRoom` |
| Form | `#s03Form` |
| Ngày đặt | `#s03Date` |
| Số người tham gia | `#s03Participants` |
| Giờ bắt đầu | `#s03Start` |
| Thời lượng | `#s03Duration` |
| Giờ kết thúc tự tính | `#s03EndTime` |
| Mục đích | `#s03Purpose` |
| Ghi chú | `#s03Note` |
| Bộ đếm ghi chú | `#s03NoteCount` |
| Nút hủy form | `#s03Cancel` |
| Dialog xác nhận | `#s03ConfirmDialog` |
| Nút quay lại chỉnh sửa | `#s03ReviewAgain` |
| Nút xác nhận gửi | `#s03ConfirmSubmit` |
| Dialog thành công | `#s03SuccessDialog` |
| Mã yêu cầu demo | `#s03SuccessRequestId` |
| Nút đến My Requests | `#s03GoToRequests` |
| Nút đóng thông báo thành công | `#s03SuccessClose` |

---

## 5. Locator – Student My Requests / History

### 5.1. S04 – My Requests

Trang: `pages/student/my-requests.html`

| Thành phần | Locator |
|---|---|
| Tiêu đề trang | `#page-title` |
| Tổng số yêu cầu | `#count-all` |
| Số Pending | `#count-pending` |
| Số Approved | `#count-approved` |
| Ô tìm kiếm | `#requestSearch` |
| Xóa từ khóa | `#clearSearch` |
| Nút tìm kiếm | `#searchButton` |
| Body bảng yêu cầu | `#requestTableBody` |
| Empty state | `#requestEmpty` |
| Reset bộ lọc | `#resetRequestFilters` |
| Số kết quả | `#requestResultCount` |
| Trang trước | `#pagePrev` |
| Số trang | `#pageNumber` |
| Trang tiếp | `#pageNext` |
| Tab trạng thái | `.request-tab` |
| Nút hủy yêu cầu trong chi tiết | `#cancelRequestButton` |
| Dialog xác nhận hủy | `#cancelConfirmDialog` |
| Nút xác nhận hủy | `#confirmCancelButton` |

Các tab trạng thái được nhận diện bằng class `.request-tab`. Có thể dùng `data-status` nếu phần tử HTML thực tế có thuộc tính đó; cần xác nhận DOM trước khi dựa vào selector cụ thể.

### 5.2. S04 – Request Detail

Trang: `pages/student/request-detail.html?id=<request-id>`

| Thành phần | Locator |
|---|---|
| Mã yêu cầu | `#detailRequestId` |
| Trạng thái | `#detailStatus` |
| Ảnh phòng | `#detailRoomImage` |
| Tên phòng | `#detailRoomName` |
| Tòa nhà | `#detailBuilding` |
| Tiện ích | `#detailAmenities` |
| Tầng | `#detailFloor` |
| Vị trí phòng | `#detailRoomLocation` |
| Sức chứa | `#detailCapacity` |
| Ngày | `#detailDate` |
| Thời gian | `#detailTime` |
| Số người | `#detailPeople` |
| Mục đích rút gọn | `#detailPurposeShort` |
| Môn học | `#detailCourse` |
| Mô tả | `#detailDescription` |
| Người yêu cầu | `#detailRequesterName` |
| Mã sinh viên | `#detailStudentCode` |
| Email | `#detailEmail` |
| Điện thoại | `#detailPhone` |
| Nút hủy | `#cancelRequestButton` |
| Thời điểm gửi | `#detailSubmitted` |
| Dialog xác nhận hủy | `#cancelConfirmDialog` |
| Nút xác nhận hủy | `#confirmCancelButton` |

### 5.3. History

Trang: `pages/student/history.html`

| Thành phần | Locator |
|---|---|
| Ô tìm kiếm | `#historySearch` |
| Xóa tìm kiếm | `#historyClear` |
| Nút tìm kiếm | `#historySearchButton` |
| Body bảng | `#historyTableBody` |
| Empty state | `#historyEmpty` |
| Reset | `#historyReset` |
| Số kết quả | `#historyResultCount` |
| Trang trước | `#historyPrev` |
| Số trang | `#historyPageNumber` |
| Trang tiếp | `#historyNext` |

---

## 6. Locator – Admin

### 6.1. S05 – Request Queue

Trang: `pages/admin/request-management.html`

| Thành phần | Locator |
|---|---|
| Số Pending | `#countPending` |
| Số Approved | `#countApproved` |
| Số Rejected | `#countRejected` |
| Số Cancelled | `#countCancelled` |
| Ô tìm kiếm | `#requestSearch` |
| Xóa tìm kiếm | `#clearSearch` |
| Bộ lọc ngày | `#dateFilter` |
| Body bảng yêu cầu | `#requestTableBody` |
| Empty state | `#emptyState` |
| Tóm tắt kết quả | `#resultSummary` |
| Trang trước | `#prevPage` |
| Số trang | `#pageNumber` |
| Trang tiếp | `#nextPage` |
| Dialog chi tiết | `#requestDetailDialog` |
| Tiêu đề chi tiết | `#detailTitle` |
| Đóng chi tiết | `#closeDetail` |
| Nội dung chi tiết | `#detailContent` |
| Khu vực thao tác | `#detailActions` |
| Đăng xuất – dialog | `#logoutDialog` |
| Hủy đăng xuất | `#cancelLogout` |
| Xác nhận đăng xuất | `#confirmLogout` |

Các nút lọc trạng thái được JavaScript truy vấn bằng:

```js
page.locator('[data-status-filter]')
```

Nếu cần lọc cụ thể, có thể dùng dạng sau sau khi xác nhận giá trị `data-status-filter` trong HTML:

```js
page.locator('[data-status-filter="pending"]')
```

### 6.2. S06 – Request Detail & Processing

Trang: `pages/admin/request-detail.html?id=<request-id>`

| Thành phần | Locator |
|---|---|
| Mã yêu cầu | `#requestCode` |
| Thời điểm gửi | `#submittedAt` |
| Trạng thái | `#requestStatus` |
| Thời gian sử dụng | `#usageTime` |
| Số người | `#participants` |
| Mục đích | `#purpose` |
| Ghi chú | `#requestNote` |
| Tên sinh viên | `#studentName` |
| Mã sinh viên | `#studentId` |
| Email sinh viên | `#studentEmail` |
| Điện thoại sinh viên | `#studentPhone` |
| Timeline | `#requestTimeline` |
| Ảnh phòng | `#roomPhoto` |
| Tên phòng | `#roomName` |
| Tầng | `#roomFloor` |
| Sức chứa | `#roomCapacity` |
| Tiện ích | `#roomAmenities` |
| Ngày lịch | `#scheduleDate` |
| Giờ lịch | `#scheduleHours` |
| Track lịch | `#scheduleTrack` |
| Booking hiện tại | `#currentBooking` |
| Nhãn booking | `#bookingLabel` |
| Panel xử lý | `#processPanel` |
| Nút duyệt | `#approveRequest` |
| Nút mở từ chối | `#toggleReject` |
| Feedback xử lý | `#processFeedback` |

#### Dialog duyệt

| Thành phần | Locator |
|---|---|
| Dialog duyệt | `#approvalDialog` |
| Tiêu đề | `#approvalDialogTitle` |
| Đóng | `#closeApprovalDialog` |
| Mã yêu cầu | `#approvalRequestCode` |
| Phòng | `#approvalRoom` |
| Thời gian | `#approvalTime` |
| Số người | `#approvalParticipants` |
| Mục đích | `#approvalPurpose` |
| Hủy thao tác | `#cancelApproval` |
| Xác nhận duyệt | `#confirmApproval` |

#### Dialog từ chối

| Thành phần | Locator |
|---|---|
| Dialog từ chối | `#rejectDialog` |
| Tiêu đề | `#rejectDialogTitle` |
| Đóng | `#closeRejectDialog` |
| Mã yêu cầu | `#rejectRequestCode` |
| Phòng | `#rejectRoom` |
| Thời gian | `#rejectTime` |
| Số người | `#rejectParticipants` |
| Lý do từ chối | `#rejectReason` |
| Lỗi lý do | `#reasonError` |
| Bộ đếm ký tự | `#reasonCount` |
| Hủy thao tác | `#cancelReject` |
| Xác nhận từ chối | `#confirmReject` |

#### Kết quả và xung đột

| Thành phần | Locator |
|---|---|
| Dialog duyệt thành công | `#approvalSuccessDialog` |
| Mã yêu cầu đã duyệt | `#approvedRequestCode` |
| Dialog từ chối thành công | `#rejectionSuccessDialog` |
| Mã yêu cầu đã từ chối | `#rejectedRequestCode` |
| Lý do từ chối thành công | `#successRejectReason` |
| Dialog xung đột | `#conflictDialog` |
| Tiêu đề xung đột | `#conflictTitle` |
| Thời gian bị xung đột | `#conflictRequestedTime` |
| Mã booking xung đột | `#conflictBookingCode` |
| Thời gian booking xung đột | `#conflictBookingTime` |
| Đóng dialog xung đột | `#closeConflict` |
| Xem lịch phòng | `#viewRoomSchedule` |

Một số nút đóng kết quả dùng selector `[data-close-result]`; nút quay lại danh sách dùng `[data-return-list]`.

---

## 7. Locator – Admin Room Management và Availability/Maintenance

### 7.1. S07 – Room Management

Trang: `pages/admin/room-management.html`

| Thành phần | Locator |
|---|---|
| Đăng xuất | `#logoutButton` |
| Tổng số phòng | `#totalCount` |
| Số phòng Active | `#activeCount` |
| Số phòng Maintenance | `#maintenanceCount` |
| Số phòng Suspended | `#suspendedCount` |
| Tìm phòng | `#roomSearch` |
| Lọc tầng | `#floorFilter` |
| Lọc trạng thái | `#statusFilter` |
| Nút thêm phòng | `#addRoomButton` |
| Body bảng phòng | `#roomTableBody` |
| Tóm tắt kết quả | `#roomResult` |
| Trang trước | `#prevRoomPage` |
| Số trang | `#roomPage` |
| Trang tiếp | `#nextRoomPage` |
| Panel chi tiết | `#roomDetailPanel` |
| Mã phòng chi tiết | `#detailRoomCode` |
| Đóng chi tiết | `#closeRoomDetail` |
| Nội dung chi tiết | `#roomDetailContent` |
| Dialog form phòng | `#roomFormDialog` |
| Form phòng | `#roomForm` |
| Mã phòng trong form | `#formRoomCode` |
| Tên phòng | `#formRoomName` |
| Tầng | `#formFloor` |
| Sức chứa | `#formCapacity` |
| Trạng thái | `#formStatus` |
| Lỗi form | `#roomFormError` |
| Dialog thao tác phòng | `#roomActionDialog` |
| Hủy thao tác | `#cancelRoomAction` |
| Xác nhận thao tác | `#confirmRoomAction` |

### 7.2. S08 – Availability & Maintenance

Trang: `pages/admin/availability-maintenance.html`

| Thành phần | Locator |
|---|---|
| Tiêu đề | `#pageTitle` |
| Số phòng khả dụng | `#availableCount` |
| Số phòng đang sử dụng | `#inUseCount` |
| Số phòng bảo trì | `#maintenanceCount` |
| Số phòng tạm ngưng | `#suspendedCount` |
| Panel sử dụng | `#usagePanel` |
| Ngày trước | `#prevDate` |
| Khoảng ngày | `#dateRange` |
| Ngày tiếp | `#nextDate` |
| Hôm nay | `#todayDate` |
| Lưới lịch | `#calendarGrid` |
| Tạo bảo trì | `#createMaintenance` |
| Danh sách bảo trì sắp tới | `#upcomingMaintenance` |
| Panel bảo trì | `#maintenancePanel` |
| Tạo bảo trì từ danh sách | `#createMaintenanceFromList` |
| Tìm bảo trì | `#maintenanceSearch` |
| Lọc phòng | `#maintenanceRoomFilter` |
| Lọc trạng thái | `#maintenanceStatusFilter` |
| Danh sách bảo trì | `#maintenanceList` |
| Phân trang | `#maintenancePagination` |
| Dialog bảo trì | `#maintenanceModal` |
| Tiêu đề dialog | `#maintenanceModalTitle` |
| Form bảo trì | `#maintenanceForm` |
| Phòng | `#maintenanceRoom` |
| Ngày bắt đầu | `#maintenanceStartDate` |
| Ngày kết thúc | `#maintenanceEndDate` |
| Giờ bắt đầu | `#maintenanceStartTime` |
| Giờ kết thúc | `#maintenanceEndTime` |
| Lý do | `#maintenanceReason` |
| Lỗi form | `#maintenanceFormError` |
| Toast | `#availabilityToast` |

---

## 8. Ví dụ Playwright

### 8.1. Mở trang Student Room Search

```js
await page.goto(`${BASE_URL}/pages/student/room-search.html`);
await expect(page.locator("#roomSearchForm")).toBeVisible();
await expect(page.locator("#roomGrid")).toBeVisible();
```

### 8.2. Điền form booking

```js
await page.goto(
  `${BASE_URL}/pages/student/room-availability.html?room=R01&date=2026-12-15`
);

await page.locator("#sendBookingRequest").click();
await expect(page.locator("#s03BookingDialog")).toBeVisible();

await page.locator("#s03Participants").fill("2");
await page.locator("#s03Start").fill("10:00");
await page.locator("#s03Duration").selectOption("60");
await page.locator("#s03Purpose").fill("Group study");
```

Lưu ý: Giá trị option thực tế của `#s03Duration` phải được xác nhận trong HTML; ví dụ `"60"` chỉ dùng nếu option có `value="60"`.

### 8.3. Mở Admin Request Queue

```js
await page.goto(`${BASE_URL}/pages/admin/request-management.html`);
await expect(page.locator("#requestTableBody")).toBeVisible();
```

### 8.4. Mở trang chi tiết Admin

```js
await page.goto(
  `${BASE_URL}/pages/admin/request-detail.html?id=${encodeURIComponent(requestId)}`
);
await expect(page.locator("#requestStatus")).toBeVisible();
```

`requestId` phải là ID thực tế có trong mock data.

---

## 9. Luồng mock đề xuất để kiểm thử

### Student

1. Mở S01 Login.
2. Đăng nhập bằng tài khoản test theo cấu hình môi trường.
3. Mở S02 Room Search.
4. Tìm phòng theo ngày/số người.
5. Chọn phòng và mở S02 Room Availability.
6. Chọn khung giờ còn trống.
7. Điền form S03.
8. Kiểm tra xác nhận và kết quả gửi yêu cầu demo.

### Admin

1. Mở S05 Admin Request Queue.
2. Chọn một yêu cầu Pending trong mock data.
3. Mở S06 Request Detail.
4. Kiểm tra thông tin yêu cầu và lịch phòng.
5. Thử approve với yêu cầu không xung đột.
6. Thử trường hợp xung đột nếu fixture có dữ liệu tương ứng.
7. Thử reject và kiểm tra validation lý do.

**Quan trọng:** Trong source ZIP được kiểm tra, các thao tác booking và xử lý yêu cầu Student/Admin đang dựa trên mock data ở frontend. Không được diễn giải kết quả mock thành dữ liệu đã lưu trong PostgreSQL hoặc API backend.

---

## 10. Locator cần xác nhận/bổ sung trước khi viết test ổn định

1. **Nút Login:** source có class `.login-button`; nếu có thể, thêm ID ổn định như `#loginButton` hoặc `data-testid="login-submit"`.
2. **Room cards và nút mở lịch:** một số ID phòng như `R01` xuất hiện lặp. Nên thêm `data-testid="room-card-R01"` và `data-testid="room-availability-R01"` cho phần tử tương ứng.
3. **Các slot lịch:** bổ sung `data-testid="time-slot"` và `data-start-time="10:00"` (hoặc một quy ước thống nhất) để chọn slot chính xác.
4. **Nút thao tác trong từng dòng Admin:** bổ sung `data-testid` gắn với request ID, ví dụ `data-testid="open-request-RQ-1024"`.
5. **Thông báo trạng thái:** cân nhắc thêm `role="status"` cho thông báo thành công và `role="alert"` cho lỗi để Playwright có thể kiểm tra theo accessibility role.
6. **Tab trạng thái:** xác nhận giá trị `data-status-filter` trong HTML trước khi dùng selector theo trạng thái cụ thể.

Không thay đổi ID/class chỉ để khớp tài liệu nếu điều đó làm ảnh hưởng code hiện tại; cập nhật tài liệu sau khi selector thực tế thay đổi.

---

## 11. Quy tắc bàn giao cho người viết Playwright

- Dùng đúng branch/commit frontend mới nhất.
- Dùng base URL của môi trường test, không hard-code port Live Server nếu có thể cấu hình bằng biến môi trường.
- Dùng ID, `data-testid`, accessible role/name; tránh selector theo vị trí CSS.
- Dùng request ID/room ID có thật trong mock fixture.
- Không phụ thuộc thứ tự dòng trong bảng nếu có thể định danh theo mã yêu cầu.
- Không ghi mật khẩu, Firebase ID token hoặc thông tin xác thực vào test source/PR.
- Khi đổi HTML làm thay đổi ID/class/data attribute, cập nhật file này và báo cho người phụ trách test.
- Đính kèm ảnh/video luồng mock vào PR theo tiêu chí bàn giao.

---

## 12. Trạng thái và giới hạn

- Routes và các ID được liệt kê dựa trên source HTML trong `frontend`.
- Một số selector động/class/data attribute cần được xác nhận trên DOM khi chạy thật.
- File này là tài liệu hỗ trợ bàn giao và viết test; không thay thế việc chạy Playwright để xác nhận locator hoạt động.
- Các luồng mock không chứng minh API nghiệp vụ đã tích hợp. 