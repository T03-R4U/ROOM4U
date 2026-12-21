# Room4U – Test Routes & Locators

**Mục đích:** Bàn giao đường dẫn màn hình (routes) và bộ chọn phần tử giao diện (locators) cho thành viên phụ trách viết Playwright test.

Dùng cùng [hướng dẫn chạy local](README.md), backend #77 và fixture #79.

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
http://127.0.0.1:5000
```

Không cố định port nếu Live Server của máy đang dùng port khác. Trong ví dụ bên dưới, `{BASE_URL}` đại diện cho origin thực tế.

---

## 2. Routes

| Màn hình | Đường dẫn tương đối | Ghi chú |
|---|---|---|
| S01 – Login | `/index.html` | Trang đăng nhập chung |
| S02 – Student Room Search | `/pages/student/room-search.html` | Tìm/lọc phòng |
| S02 – Room Availability | `/pages/student/room-availability.html?room=<uuid>&date=YYYY-MM-DD` | Lịch khả dụng theo phòng và ngày |
| S04 – Student My Requests | `/pages/student/my-requests.html` | Danh sách yêu cầu của Student |
| S04 – Student Request Detail | `/pages/student/request-detail.html?id=<request-id>` | Chi tiết yêu cầu; cần ID hợp lệ trong dữ liệu |
| Student History | `/pages/student/history.html` | Lịch sử yêu cầu |
| S05 – Admin Request Queue | `/pages/admin/request-management.html` | Hàng đợi yêu cầu |
| S06 – Admin Request Detail | `/pages/admin/request-detail.html?id=<request-id>` | Chi tiết yêu cầu; cần ID hợp lệ trong API |
| S07 – Admin Room Management | `/pages/admin/room-management.html` | Quản lý phòng |
| S08 – Admin Availability & Maintenance | `/pages/admin/availability-maintenance.html` | Khả dụng và bảo trì |

### Ví dụ URL đầy đủ

```text
{BASE_URL}/index.html
{BASE_URL}/pages/student/room-search.html
{BASE_URL}/pages/student/room-availability.html?room=<uuid>&date=2030-07-02
{BASE_URL}/pages/student/my-requests.html
{BASE_URL}/pages/admin/request-management.html
{BASE_URL}/pages/admin/request-detail.html?id=RQ-1024
```

**Lưu ý về query parameters:**

- Trang lịch phòng nhận `room` và `date`. Dùng UUID phòng do API trả về.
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

Trang: `pages/student/room-availability.html?room=<uuid>&date=YYYY-MM-DD`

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
| UUID yêu cầu | `#s03SuccessRequestId` |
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

#### Hủy lịch đã duyệt trước giờ bắt đầu

| Thao tác | Locator |
|---|---|
| Mở hộp thoại | `#cancelBooking` |
| Lý do bắt buộc | `#cancelBookingReason` |
| Xác nhận | `#confirmCancelBooking` |
| Lỗi | `#cancelBookingError` |
| Trạng thái sau hủy | `#requestStatus.cancelled` |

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

## 8. Kiểm tra với DS-FUNC

Đặt `baseURL` của Playwright theo origin frontend và `timezoneId` là `Asia/Ho_Chi_Minh`. Dùng phiên riêng cho S-A, A-A và A-B. Trước lần điều hướng đầu tiên của mỗi phiên, đặt đồng hồ cùng thời điểm với `test_support.clock.fixed_at`. Ví dụ cho T0 lúc 08 giờ ngày 01/07/2030 tại Việt Nam.

```js
await page.clock.setFixedTime(new Date("2030-07-01T01:00:00Z"));
```

Sau khi đăng nhập Student, dùng UUID phòng còn trống từ fixture cho `roomId`.

```js
await page.goto("/pages/student/room-search.html");
await page.fill("#peopleCount", "4");
await page.fill("#usageDate", "2030-07-02");
await page.locator("#usageDate").dispatchEvent("change");
await page.locator('.room-calendar-button[data-room-id="' + roomId + '"]').click();
await page.locator(".schedule-slot.is-free").first().click();
await page.click("#sendBookingRequest");
await page.selectOption("#s03Start", "14:00");
await page.selectOption("#s03Purpose", "GROUP_STUDY");
await page.fill("#s03Participants", "4");
await page.click("#s03Form [type=submit]");
await page.click("#s03ConfirmSubmit");
await page.waitForSelector("#s03SuccessDialog[open]");
const requestId = await page.textContent("#s03SuccessRequestId");
```

## 9. Đối chiếu giữa các phiên

1. Nhập 1.5 vào `#peopleCount` và kiểm tra `#groupSizeError` trước khi thử số nguyên hợp lệ.
2. Hai Admin cùng mở yêu cầu qua `.view-detail[data-request-id="<uuid>"]`. Cả hai bấm `#approveRequest`. A-A xác nhận ở `#confirmApproval`, sau đó A-B xác nhận. Kiểm tra HTTP 409 ở phiên sau và trạng thái đã duyệt sau khi đóng thông báo.
3. Tạo bảo trì trùng lịch đã duyệt. Kiểm tra liên kết `#maintenanceFormError a` mở đúng yêu cầu.
4. Admin hủy lịch và nhập lý do. Student tải lại lịch, kiểm tra khung giờ trống, lịch sử và lý do tại `#rejectionReasonText`.
5. Tạo rồi gỡ bảo trì trong cùng khoảng giờ. Sau mỗi thao tác tải lại lịch Student để đối chiếu `.schedule-slot.is-maintenance`.
6. Ghi lại UUID yêu cầu, thời điểm fixture, kết quả API và ảnh trạng thái UI. Che thông tin đăng nhập và token khi chia sẻ bằng chứng.

## 10. Xung đột lịch và quản lý phòng

- Tạo hai yêu cầu Pending cho cùng phòng, cùng giờ bằng hai tài khoản Student. Duyệt yêu cầu đầu rồi duyệt yêu cầu còn lại. Kiểm tra HTTP 409 `SCHEDULE_CONFLICT`, `#conflictDialog[open]`, `#conflictBookingCode`, `#conflictBookingTime`, `#conflictParticipants` và `#conflictPurpose`. Yêu cầu thứ hai vẫn Pending.
- Hủy lịch đã duyệt rồi tạo bảo trì trùng giờ. Khi duyệt lại yêu cầu thứ hai, kiểm tra mã bảo trì và lý do trong cùng hộp thoại. Nếu nhiều khoảng trùng nhau, xem thêm `.conflict-extra-notice`.
- Student mở form trước khi phòng bị chiếm rồi gửi sau khi Admin duyệt. Kiểm tra `[data-error="start"]` hiện khung giờ xung đột, giữ nguyên thông tin form và cho phép chọn giờ khác.
- Tạo phòng tại S07. Ngay khi `#roomSaveToast` xuất hiện, chọn phòng rồi bấm `#toggleSelectedRoom` và `#confirmRoomAction`. Kiểm tra tạm ngưng và khôi phục liên tiếp mà không tải lại trang.

## 11. Đồng bộ hai vai trò và tạm ngưng

1. Mở riêng hàng đợi Admin và My Requests Student. Gửi ba yêu cầu gần nhau ở một phiên khác. Chờ `#countPending` và `#count-pending` cập nhật, kiểm tra từng UUID qua `.view-detail[data-request-id]`. Dùng timeout 25 giây cho cập nhật nền.
2. Duyệt một yêu cầu, từ chối một yêu cầu và để Student hủy yêu cầu còn lại. Kiểm tra `#requestTableBody` ở cả hai vai trò và `.schedule-slot.is-booked` tại lịch Student. Giữ nguyên bộ lọc, trang hiện tại và nội dung form đang mở.
3. Nhập, sửa và xóa `#formDescription`. Đối chiếu `.room-description`. Khi tạm ngưng, Student vẫn xem được lịch đã duyệt nhưng không chọn được khung mới. S06 hiện `#intakeWarning`.
4. S08 dùng `[data-tab="usage"]`, `[data-view]`, `#prevDate` và `#nextDate`. Dịch đồng hồ fixture từ 08h đến 10h sau khi tạm ngưng. Đối chiếu `.calendar-event.suspended` và `.calendar-event.booked`. Sau khôi phục, lịch sử giữ nguyên khoảng ngưng nhận đơn đã qua.
5. Xác nhận đăng xuất bằng `[data-logout-confirm]` trên từng trang. Kiểm tra `#loginForm` ở đúng thư mục frontend, cả khi chạy tại đường dẫn con.
