import { watchUpdates, editing } from "./refresh.js";
import { allPages, minutesOnDay } from "./booking-utils.js";
import {
  getAdminRooms,
  getRoomUsage,
  getMaintenanceList,
  getAvailabilitySummary,
  createMaintenance,
  removeMaintenance
} from "./api.js";

// S08 - Room Availability & Maintenance
const today = parseDate(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }));
today.setHours(0, 0, 0, 0);

let currentDate = new Date(today);
let calendarView = "week";

let rooms = [];
let maintenanceSchedules = [];
let availabilitySummary = null;
let toastTimer = null;

let calendarVersion = 0;
let usageIntervals = [];

// Đọc danh sách phòng từ Backend.
function getCurrentRooms() {
  return rooms;
}

// Chuyển dữ liệu lịch bảo trì từ Backend sang định dạng S08.
function mapMaintenanceFromApi(item) {
  const start = new Date(item.startAt);
  const end = new Date(item.endAt);

  const formatLocalDate = date => date.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
  const formatLocalTime = date => date.toLocaleTimeString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false
  });

  return {
    id: item.id,
    roomId: item.roomId,
    roomCode: item.roomCode,
    roomName: item.roomName,
    startDate: formatLocalDate(start),
    endDate: formatLocalDate(end),
    startTime: formatLocalTime(start),
    endTime: formatLocalTime(end),
    reason: item.reason || "",
    status: item.state === "removed" ? "REMOVED" : "ACTIVE",
    createdAt: item.createdAt,
    removedAt: item.removedAt
  };
}

// Tải dữ liệu phòng, lịch bảo trì và thống kê từ Backend.
let dataVersion = 0;
async function loadAvailabilityData(background = false) {
  const version = ++dataVersion;
  const [roomResult, maintenanceResult, summaryResult] =
    await Promise.all([
      allPages(getAdminRooms),
      allPages(getMaintenanceList),
      getAvailabilitySummary()
    ]);

  if (version !== dataVersion || (background && editing())) return false;
  rooms = roomResult;
  maintenanceSchedules = maintenanceResult
    .map(mapMaintenanceFromApi);

  availabilitySummary = summaryResult.summary || null;
  return true;
}

function parseDate(date) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}

function formatDateLabel(date) {
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric"
  });
}
function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}
 
function isSameDay(dateA, dateB) {
  return formatDate(dateA) === formatDate(dateB);
}
 
function getActiveMaintenance() {
  return maintenanceSchedules.filter(item => item.status !== "REMOVED");
}
function escapeHTML(value="") {
  return String(value).replace(/[&<>"']/g, char => ( {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }
  [char]));
}
async function initAvailabilityPage() {
  if (!document.querySelector("#calendarGrid")) return;

  setupTabs();
  setupEvents();
  watchUpdates(async () => {
    if (!await loadAvailabilityData(true)) return;
    const filter = document.getElementById("maintenanceRoomFilter");
    const previous = filter.value;
    populateRoomOptions();
    populateMaintenanceFilters();
    filter.value = previous;
    if (!filter.value) filter.value = "all";
    renderAll(true);
  }, 15000);

  try {
    await loadAvailabilityData();

    populateRoomOptions();
    renderStatistics();
    if (calendarVisible()) renderCalendar();
    renderUpcomingMaintenance();
    populateMaintenanceFilters();
    renderMaintenanceList();
  } catch (error) {
    console.error("S08 initialization error:", error);
    showToast(error.message || "Không thể tải dữ liệu khả dụng & bảo trì.");
  }
}
function renderStatistics() {
  const summary = availabilitySummary;

  if (!summary) return;

  document.getElementById("availableCount").textContent =
    summary.available ?? 0;

  document.getElementById("inUseCount").textContent =
    summary.inUse ?? 0;

  document.getElementById("maintenanceCount").textContent =
    summary.underMaintenance ?? 0;

  document.getElementById("suspendedCount").textContent =
    summary.suspended ?? 0;
}

function getCalendarDates() {
  if (calendarView === "day") return [new Date(currentDate)];
  if (calendarView === "week") {
    const start = addDays(currentDate, -((currentDate.getDay()+6)%7));
    return Array.from( {
      length: 7
    }, (_, i)=>addDays(start, i));
  }
  const first = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
  const start = addDays(first, -((first.getDay()+6)%7));
  return Array.from( {
    length: 42
  }, (_, i)=>addDays(start, i));
}
function updateDateRange(dates) {
  const el = document.getElementById("dateRange");
  if (calendarView === "day") el.textContent = formatDateLabel(dates[0]);
  else if (calendarView === "month") el.textContent = currentDate.toLocaleDateString("vi-VN", {
    month: "long", year: "numeric"
  });
  else el.textContent = `${formatDateLabel(dates[0])} – ${formatDateLabel(dates[6])}`;
}
function eventsForRoomDate(room, date) {
  const day = formatDate(date);
  const clock = minutes => String(Math.floor(minutes / 60)).padStart(2, "0") + ":" +
    String(minutes % 60).padStart(2, "0");
  const events = [];
  for (const item of usageIntervals) {
    if (item.roomId !== room.id) continue;
    const start = Math.max(0, Math.floor(minutesOnDay(item.startAt, day)));
    const end = Math.min(1440, Math.ceil(minutesOnDay(item.endAt, day)));
    if (start >= end) continue;
    const [type, title] = item.type === "suspended" ? ["suspended", "Ngưng nhận đơn"]
      : item.type === "maintenance_block" ? ["maintenance", "Bảo trì"] : ["booked", "Đã đặt"];
    events.push({ type, title, start: clock(start), end: clock(end),
      detail: title + " · " + clock(start) + "–" + clock(end) });
  }
  return events;
}

function calendarVisible() {
  return !document.getElementById("usagePanel").classList.contains("hidden");
}

async function renderCalendar(background = false) {
  const grid = document.getElementById("calendarGrid");
  const status = document.getElementById("usageStatus");
  const retry = document.getElementById("retryUsage");
  const version = ++calendarVersion;
  const dates = getCalendarDates();
  if (!background) {
    grid.replaceChildren();
    updateDateRange(dates);
    status.textContent = "Đang tải lịch sử sử dụng phòng…";
    status.hidden = false;
    retry.hidden = true;
    grid.setAttribute("aria-busy", "true");
  }
  try {
    const data = await getRoomUsage(formatDate(dates[0]), formatDate(dates.at(-1)));
    if (version !== calendarVersion || !calendarVisible()) return;
    if (!Array.isArray(data?.intervals) || data.intervals.some(interval =>
      !interval || typeof interval.roomId !== "string" ||
      !["suspended", "approved_booking", "maintenance_block"].includes(interval.type) ||
      !Number.isFinite(Date.parse(interval.startAt)) || !(Date.parse(interval.endAt) > Date.parse(interval.startAt)))) {
      throw new Error("Dữ liệu lịch sử từ máy chủ không hợp lệ.");
    }
    usageIntervals = data.intervals;
    status.textContent = usageIntervals.length ? "" : "Không có lịch sử sử dụng trong khoảng này.";
    status.hidden = usageIntervals.length > 0;
    retry.hidden = true;
  } catch (error) {
    if (version !== calendarVersion || !calendarVisible()) return;
    status.textContent = (grid.childElementCount ? "Chưa cập nhật được lịch sử. " : "Không thể tải lịch sử. ") +
      (error.message || "Vui lòng thử lại.") + (error.requestId ? " Mã yêu cầu " + error.requestId + "." : "");
    status.hidden = false;
    retry.hidden = false;
    return;
  } finally {
    if (version === calendarVersion) grid.removeAttribute("aria-busy");
  }

  grid.className = `calendar-grid calendar-grid--${calendarView}`;

  if (calendarView === "month") {
    const weekdays = [
      "Thứ 2",
      "Thứ 3",
      "Thứ 4",
      "Thứ 5",
      "Thứ 6",
      "Thứ 7",
      "Chủ nhật"
    ];

    const weekdayHtml = weekdays
      .map((day) => `<span>${day}</span>`)
      .join("");

    const monthDaysHtml = dates
      .map((date) => {
        const inMonth = date.getMonth() === currentDate.getMonth();
        const isToday = isSameDay(date, today);

        const events = getCurrentRooms()
          .flatMap((room) => {
            return eventsForRoomDate(room, date).map((event) => ({
              room,
              event
            }));
          });

        const eventsHtml = events
          .map(({ room, event }) => {
            return `
              <div
                class="month-event ${event.type}"
                title="${escapeHTML(event.detail)}"
              >
                ${escapeHTML(room.code)} · ${escapeHTML(event.title)}
              </div>
            `;
          })
          .join("");

        const dayClasses = [
          "month-day",
          inMonth ? "" : "is-outside",
          isToday ? "is-today" : ""
        ].filter(Boolean).join(" ");

        return `
          <article class="${dayClasses}">
            <strong>${date.getDate()}</strong>
            <div>${eventsHtml}</div>
          </article>
        `;
      })
      .join("");

    grid.innerHTML = `
      <div class="month-weekdays">${weekdayHtml}</div>
      <div class="month-days">${monthDaysHtml}</div>
    `;

    return;
  }

  const headersHtml = dates
    .map((date) => {
      const weekday = date.toLocaleDateString("vi-VN", {
        weekday: calendarView === "day" ? "long" : "short"
      });
      const isToday = isSameDay(date, today);
      const dateClasses = isToday ? "calendar-date is-today" : "calendar-date";

      return `
        <div class="${dateClasses}">
          <strong>${weekday}</strong>
          <span>${date.getDate()}/${date.getMonth() + 1}</span>
        </div>
      `;
    })
    .join("");

  const rowsHtml = getCurrentRooms()
    .map((room) => {
      const roomLabelHtml = `
        <div class="room-label">
          <strong>${escapeHTML(room.code)}</strong>
          ${room.state === "suspended" ? "<span>Đang ngưng nhận đơn</span>" : ""}
          <span>${escapeHTML(room.name || "")}</span>
        </div>
      `;

      const cellsHtml = dates
        .map((date) => {
          const events = eventsForRoomDate(room, date);

          const eventsHtml = events.length
            ? events.map((event) => {
                return `
                  <div
                    class="calendar-event ${event.type}"
                    title="${escapeHTML(event.detail)}"
                  >
                    <strong>${escapeHTML(event.title)}</strong>
                    <span>${escapeHTML(event.start)}–${escapeHTML(event.end)}</span>
                  </div>
                `;
              }).join("")
            : `<span class="empty-slot">—</span>`;

          return `<div class="calendar-cell">${eventsHtml}</div>`;
        })
        .join("");

      return roomLabelHtml + cellsHtml;
    })
    .join("");

  grid.innerHTML = `
    <div class="calendar-corner">Phòng</div>
    ${headersHtml}
    ${rowsHtml}
  `;
}
function changeCalendarView(view) {
  if (!["day", "week", "month"].includes(view)) return;
  calendarView = view;
  document.getElementById("usagePanel").dataset.calendarView = view;
  for (const button of document.querySelectorAll("[data-view]")) {
    const active = button.dataset.view === view;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  renderCalendar();
}
function navigateCalendar(direction) {
  if (calendarView === "day") currentDate=addDays(currentDate, direction);
  else if (calendarView === "week") currentDate=addDays(currentDate, direction*7);
  else currentDate=new Date(currentDate.getFullYear(), currentDate.getMonth()+direction, 1);
  renderCalendar();
}
function maintenanceCard(item, compact = false) {
  const room = getCurrentRooms().find(room => room.id === item.roomId);
  const removed = item.status === "REMOVED";
  const roomCode = room?.code || item.roomCode || "—";
  const roomName = escapeHTML(room?.name || item.roomName || "Phòng");
  const dateLabel = formatDateLabel(parseDate(item.startDate));
  const endDateLabel = item.endDate !== item.startDate
  ? ` – ${formatDateLabel(parseDate(item.endDate))}`
  : "";
  const statusText = removed ? "Đã gỡ" : "Đã lên lịch";
  const statusClass = removed ? "removed" : "scheduled";
  const cardClass = removed ? "is-removed" : "";
  const startDateTime = new Date(`${item.startDate}T${item.startTime || "00:00"}:00+07:00`);
  const canRemove = !removed && startDateTime > new Date();
  let actionsHTML = "";
  if (!compact) {
    if (!removed) {
      actionsHTML = `
                <div class="maintenance-card__actions">
                    <button
                        type="button"
                        class="remove-maintenance-btn"
                        data-remove-maintenance="${escapeHTML(item.id)}"
                        ${canRemove ? "" : "disabled"}
                    >
                        Gỡ lịch
                    </button>
                </div>
            `;
    }
    else {
      actionsHTML = `
                <div class="maintenance-card__actions">
                    <span class="removed-note">Lịch sử được lưu</span>
                </div>
            `;
    }
  }
  return `
        <article class="maintenance-card ${cardClass}">
            <div class="maintenance-card__top">
                <strong>${escapeHTML(roomCode)} - ${roomName}</strong>

                <span class="status-pill ${statusClass}">
                    ${statusText}
                </span>
            </div>

            <p class="maintenance-card__date">
                ${dateLabel}${endDateLabel}
                · ${item.startTime}–${item.endTime}
            </p>

            <p class="maintenance-card__reason">
                ${escapeHTML(item.reason || "Không có mô tả")}
            </p>

            ${actionsHTML}
        </article>
    `;
}
function renderUpcomingMaintenance() {
  const container=document.getElementById("upcomingMaintenance");
  if(!container)return;
  const nowKey=formatDate(today);
  const items=getActiveMaintenance().filter(item=>(item.endDate||item.startDate)>=nowKey).sort((a, b)=>`${a.startDate}T${a.startTime}`.localeCompare(`${b.startDate}T${b.startTime}`)).slice(0, 4);
  container.innerHTML=items.length?items.map(item=>maintenanceCard(item, true)).join(""): `<div class="empty-state">Chưa có lịch bảo trì sắp tới.</div>`;
}
let maintenancePage = 1;
const maintenancePageSize = 5;
function getFilteredMaintenance() {
  const query = (document.getElementById("maintenanceSearch")?.value || "").trim().toLocaleLowerCase("vi");
  const roomFilter = document.getElementById("maintenanceRoomFilter")?.value || "all";
  const statusFilter = document.getElementById("maintenanceStatusFilter")?.value || "all";
  const now = new Date();
  return [...maintenanceSchedules]
  .filter(item => {
    const room = getCurrentRooms().find(r => r.id === item.roomId);
    const roomText = `${room?.code || item.roomCode || ""} ${room?.name || item.roomName || ""}`.toLocaleLowerCase("vi");
    if (query && !roomText.includes(query)) return false;
    if (roomFilter !== "all" && item.roomId !== roomFilter) return false;
    if (statusFilter !== "all") {
      if (statusFilter === "removed" && item.status !== "REMOVED") return false;
      if (statusFilter !== "removed" && item.status === "REMOVED") return false;
      const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00+07:00`);
      const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00+07:00`);
      if (statusFilter === "active" && !(start <= now && now < end)) return false;
      if (statusFilter === "scheduled" && !(start > now)) return false;
      if (statusFilter === "completed" && !(end <= now)) return false;
    }
    return true;
  })
  .sort((a, b) => `${b.startDate}T${b.startTime}`.localeCompare(`${a.startDate}T${a.startTime}`));
}
function renderMaintenanceList() {
  const container = document.getElementById("maintenanceList");
  if (!container) return;
  const items = getFilteredMaintenance();
  const totalPages = Math.max(1, Math.ceil(items.length / maintenancePageSize));
  maintenancePage = Math.min(maintenancePage, totalPages);
  const startIndex = (maintenancePage - 1) * maintenancePageSize;
  const visible = items.slice(startIndex, startIndex + maintenancePageSize);
  if (!items.length) {
    container.innerHTML = `<div class="maintenance-empty">Không tìm thấy lịch bảo trì phù hợp.</div>`;
  }
  else {
    const rows = visible.map((item, index) => {
      const room = getCurrentRooms().find(r => r.id === item.roomId);
      const roomName = escapeHTML(room?.name || item.roomName || "—");
      const startLabel = formatDateLabel(parseDate(item.startDate));
      const endLabel = item.endDate && item.endDate !== item.startDate ? ` – ${formatDateLabel(parseDate(item.endDate))}` : "";
      const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00+07:00`);
      const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00+07:00`);
      const removed = item.status === "REMOVED";
      const status = removed ? "Đã gỡ" : (start <= new Date() && new Date() < end ? "Đang bảo trì" : (end <= new Date() ? "Đã kết thúc" : "Sắp diễn ra"));
      const statusClass = removed ? "removed" : status === "Đang bảo trì" ? "active" : status === "Đã kết thúc" ? "completed" : "";
      const canRemove = !removed && start > new Date();
      return `<tr>
        <td>${startIndex + index + 1}</td>
        <td><div class="maintenance-room-name"><strong>${escapeHTML(room?.code || item.roomCode || "—")}</strong><span>${roomName}</span></div></td>
        <td><div class="maintenance-date"><span aria-hidden="true">▦</span><div>${startLabel}${endLabel}<span>${escapeHTML(item.startTime || "--:--")} – ${escapeHTML(item.endTime || "--:--")}</span></div></div></td>
        <td><div class="maintenance-reason">${escapeHTML(item.reason || "Không có mô tả")}</div></td>
        <td><span class="maintenance-status ${statusClass}">${status}</span></td>
        <td><div class="maintenance-row-actions">
          <button class="maintenance-icon-btn" type="button" data-view-maintenance="${escapeHTML(item.id)}" aria-label="Xem chi tiết" title="Xem chi tiết">◉</button>
          <button class="maintenance-icon-btn danger" type="button" data-remove-maintenance="${escapeHTML(item.id)}" aria-label="Gỡ lịch bảo trì" title="Gỡ lịch bảo trì" ${canRemove ? "" : "disabled"}>▤</button>
        </div></td>
      </tr>`;
    }).join("");
    container.innerHTML = `<table class="maintenance-table">
      <thead><tr><th>#</th><th>Phòng</th><th>Thời gian bảo trì</th><th>Lý do bảo trì</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }
  const pagination = document.getElementById("maintenancePagination");
  if (pagination) {
    const from = items.length ? startIndex + 1 : 0;
    const to = Math.min(startIndex + maintenancePageSize, items.length);
    pagination.innerHTML = `<span>Hiển thị ${from} – ${to} trong ${items.length} lịch bảo trì</span>
      <div class="maintenance-pagination__controls">
        <button class="maintenance-page-btn" type="button" data-maintenance-page="${maintenancePage-1}" ${maintenancePage<=1?"disabled":""} aria-label="Trang trước">‹</button>
        <button class="maintenance-page-btn active" type="button" aria-current="page">${maintenancePage}</button>
        <button class="maintenance-page-btn" type="button" data-maintenance-page="${maintenancePage+1}" ${maintenancePage>=totalPages?"disabled":""} aria-label="Trang sau">›</button>
      </div>`;
  }
}
function populateMaintenanceFilters() {
  const select = document.getElementById("maintenanceRoomFilter");
  if (!select) return;

  select.innerHTML =
    `<option value="all">Tất cả phòng</option>` +
    getCurrentRooms().map(room => `
      <option value="${escapeHTML(room.id)}">
        ${escapeHTML(room.code)} - ${escapeHTML(room.name || "")}
      </option>
    `).join("");
}
function populateRoomOptions() {
  const select = document.getElementById("maintenanceRoom");
  if (!select) return;

  select.innerHTML = getCurrentRooms()
    .filter(room => room.state === "active")
    .map(room => `
      <option value="${escapeHTML(room.id)}">
        ${escapeHTML(room.code)} - ${escapeHTML(room.name || "")}
      </option>
    `)
    .join("");
}

function validateMaintenance(data) {
  const reason = String(data.reason || "").trim();

  if (
    !data.roomId ||
    !data.startDate ||
    !data.endDate ||
    !data.startTime ||
    !data.endTime ||
    !reason
  ) {
    return "Vui lòng nhập đầy đủ thông tin lịch bảo trì.";
  }

  if (reason.length > 250) {
    return "Lý do bảo trì không được vượt quá 250 ký tự.";
  }

  if (!getCurrentRooms().some(room => room.id === data.roomId)) {
    return "Phòng được chọn không hợp lệ.";
  }

  const startAt = new Date(`${data.startDate}T${data.startTime}:00+07:00`);
  const endAt = new Date(`${data.endDate}T${data.endTime}:00+07:00`);

  if (
    Number.isNaN(startAt.getTime()) ||
    Number.isNaN(endAt.getTime()) ||
    endAt <= startAt
  ) {
    return "Khoảng thời gian bảo trì không hợp lệ.";
  }

  if (startAt <= new Date()) {
    return "Thời gian bắt đầu phải nằm trong tương lai.";
  }

  return "";
}

async function createMaintenanceSchedule(data) {
  const error = validateMaintenance(data);

  if (error) {
    return {
      ok: false,
      message: error
    };
  }

  const startAt = new Date(
    `${data.startDate}T${data.startTime}:00+07:00`
  ).toISOString();

  const endAt = new Date(
    `${data.endDate}T${data.endTime}:00+07:00`
  ).toISOString();

  try {
    const result = await createMaintenance(data.roomId, {
      startAt,
      endAt,
      reason: data.reason.trim()
    });

    const item = mapMaintenanceFromApi(result);

    await refreshAfterMutation();

    return {
      ok: true,
      message: "Đã tạo lịch bảo trì thành công.",
      item
    };
  } catch (error) {
    console.error("Create maintenance error:", error);

    return {
      ok: false,
      message: error.message || "Không thể tạo lịch bảo trì.",
      conflicts: error.conflicts
    };
  }
}

function showRemoveMaintenanceDialog(id) {
  const item = maintenanceSchedules.find(schedule => schedule.id === id);
  if (!item) {
    showToast("Không tìm thấy lịch bảo trì.");
    return;
  }

  const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00+07:00`);
  if (start <= new Date()) {
    showToast("Không thể gỡ lịch bảo trì đã bắt đầu.");
    return;
  }

  const dialog = ensureMaintenanceDialog(
    "maintenanceRemoveConfirmDialog",
    "maintenance-remove-confirm-dialog"
  );
  const room = getCurrentRooms().find(roomItem => roomItem.id === item.roomId);
  const roomCode = room?.code || item.roomCode || "—";
  const roomName = room?.name || item.roomName || "—";
  const dateRange = item.endDate && item.endDate !== item.startDate
    ? `${formatDateLabel(parseDate(item.startDate))} – ${formatDateLabel(parseDate(item.endDate))}`
    : formatDateLabel(parseDate(item.startDate));

  dialog.innerHTML = `
    <button class="s08-remove-top-close" type="button" data-remove-cancel aria-label="Đóng">×</button>
    <div class="s08-remove-image">
      <img src="../../assets/images/rooms/room-banner.png" alt="Không gian phòng học nhóm">
    </div>
    <div class="s08-remove-heading">
      <span class="s08-remove-eyebrow">XÁC NHẬN THAO TÁC</span>
      <h2>Gỡ lịch bảo trì?</h2>
      <p>Bạn có chắc chắn muốn gỡ lịch bảo trì này không?</p>
    </div>

    <div class="s08-remove-summary">
      <div class="s08-remove-row"><span>Phòng</span><strong>${escapeHTML(roomCode)} – ${escapeHTML(roomName)}</strong></div>
      <div class="s08-remove-row"><span>Ngày</span><strong>${escapeHTML(dateRange)}</strong></div>
      <div class="s08-remove-row"><span>Khung giờ</span><strong>${escapeHTML(item.startTime || "--:--")} – ${escapeHTML(item.endTime || "--:--")}</strong></div>
      <div class="s08-remove-row"><span>Lý do</span><strong>${escapeHTML(item.reason || "Không có mô tả")}</strong></div>
    </div>

    <div class="s08-remove-notice">
      Lịch bảo trì sẽ được gỡ khỏi lịch khả dụng. Bản ghi vẫn được giữ trong lịch sử và có thể xem lại.
    </div>

    <div class="s08-remove-actions">
      <button class="s08-remove-cancel" type="button" data-remove-cancel>Không, giữ lại</button>
      <button class="s08-remove-confirm" type="button" data-remove-confirm="${escapeHTML(item.id)}">Gỡ lịch bảo trì</button>
    </div>
  `;

  dialog.querySelectorAll("[data-remove-cancel]").forEach(button => {
    button.addEventListener("click", () => closeCustomDialog(dialog));
  });

  dialog.querySelector("[data-remove-confirm]")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;

    const result = await removeMaintenanceSchedule(
      button.dataset.removeConfirm
    );

    closeCustomDialog(dialog);
    showToast(result.message);
  });

  if (!dialog.open) dialog.showModal();
}

async function removeMaintenanceSchedule(id) {
  const item = maintenanceSchedules.find(
    schedule => schedule.id === id
  );

  if (!item) {
    return {
      ok: false,
      message: "Không tìm thấy lịch bảo trì."
    };
  }

  if (item.status === "REMOVED") {
    return {
      ok: false,
      message: "Lịch này đã được gỡ trước đó."
    };
  }

  const start = new Date(
    `${item.startDate}T${item.startTime || "00:00"}:00+07:00`
  );

  if (start <= new Date()) {
    return {
      ok: false,
      message: "Không thể gỡ lịch bảo trì đã bắt đầu."
    };
  }

  try {
    await removeMaintenance(id);

    await refreshAfterMutation();

    return {
      ok: true,
      message: "Đã gỡ lịch bảo trì. Lịch sử vẫn được lưu."
    };
  } catch (error) {
    console.error("Remove maintenance error:", error);

    return {
      ok: false,
      message: error.message || "Không thể gỡ lịch bảo trì."
    };
  }
}

async function refreshAfterMutation() {
  // The write has already committed. A failed read should not prompt duplicate submissions.
  try {
    if (await loadAvailabilityData()) renderAll();
  } catch {
    showToast("Đã lưu thay đổi. Danh sách sẽ tự cập nhật khi kết nối trở lại.");
  }
}

function renderAll(background = false) {
  renderStatistics();
  if (calendarVisible()) renderCalendar(background);
  renderUpcomingMaintenance();
  renderMaintenanceList();
}
function openMaintenanceModal() {
  const modal=document.getElementById("maintenanceModal");
  const form=document.getElementById("maintenanceForm");
  form.reset();
  document.getElementById("maintenanceStartDate").min=formatDate(today);
  document.getElementById("maintenanceEndDate").min=formatDate(today);
  document.getElementById("maintenanceFormError").textContent="";
  modal.classList.remove("hidden");
  document.body.classList.add("modal-open");
}
function closeMaintenanceModal() {
  document.getElementById("maintenanceModal").classList.add("hidden");
  document.body.classList.remove("modal-open");
}
function showToast(message) {
  const toast = document.getElementById("availabilityToast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function getMaintenanceStatus(item) {
  const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00+07:00`);
  const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00+07:00`);
  const now = new Date();

  if (item.status === "REMOVED") return { label: "Đã gỡ", className: "removed" };
  if (end <= now) return { label: "Đã kết thúc", className: "completed" };
  if (start <= now && now < end) return { label: "Đang bảo trì", className: "active" };
  return { label: "Sắp diễn ra", className: "scheduled" };
}

function ensureMaintenanceDialog(id, className) {
  let dialog = document.getElementById(id);
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = id;
    dialog.className = `s08-custom-dialog ${className}`;
    document.body.append(dialog);
  }
  return dialog;
}

function closeCustomDialog(dialog) {
  if (dialog?.open) dialog.close();
}

function showMaintenanceDetail(item) {
  const dialog = ensureMaintenanceDialog(
    "maintenanceDetailDialog",
    "maintenance-detail-dialog"
  );
  const room = getCurrentRooms().find(roomItem => roomItem.id === item.roomId);
  const status = getMaintenanceStatus(item);
  const roomCode = room?.code || item.roomCode || "—";
  const roomName = room?.name || item.roomName || "—";
  const image = room?.image || "";
  const imageAlt = room?.imageAlt || roomName;
  const dateRange = item.endDate && item.endDate !== item.startDate
    ? `${formatDateLabel(parseDate(item.startDate))} – ${formatDateLabel(parseDate(item.endDate))}`
    : formatDateLabel(parseDate(item.startDate));
  const timeRange = `${item.startTime || "00:00"} – ${item.endTime || "23:59"}`;
  const note = item.note || item.description || "Không có ghi chú.";

  dialog.innerHTML = `
    <div class="s08-dialog-heading">
      <div class="s08-dialog-title">
        <span class="s08-dialog-title-icon" aria-hidden="true">◉</span>
        <h2>Chi tiết lịch bảo trì</h2>
      </div>
      <button class="s08-dialog-close" type="button" data-dialog-close aria-label="Đóng">×</button>
    </div>

    <div class="s08-detail-content">
      <div class="s08-detail-room-image">
        ${image
          ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(imageAlt)}">`
          : `<div class="s08-detail-image-fallback">Room4U</div>`}
      </div>

      <div class="s08-detail-information">
        <div class="s08-detail-room-heading">
          <h3>${escapeHTML(roomCode)} – ${escapeHTML(roomName)}</h3>
          <span class="s08-detail-status ${status.className}">${status.label}</span>
        </div>
        <div class="s08-detail-row">
          <span class="s08-detail-icon" aria-hidden="true">▦</span>
          <strong>Thời gian bảo trì:</strong>
          <span>${escapeHTML(dateRange)}</span>
        </div>
        <div class="s08-detail-row">
          <span class="s08-detail-icon" aria-hidden="true">◷</span>
          <strong>Khung giờ:</strong>
          <span>${escapeHTML(timeRange)}</span>
        </div>
        <div class="s08-detail-row">
          <span class="s08-detail-icon" aria-hidden="true">⚒</span>
          <strong>Lý do bảo trì:</strong>
          <span>${escapeHTML(item.reason || "Không có mô tả.")}</span>
        </div>
        <div class="s08-detail-row s08-detail-row--note">
          <span class="s08-detail-icon" aria-hidden="true">▤</span>
          <strong>Ghi chú:</strong>
          <span>${escapeHTML(note)}</span>
        </div>
      </div>
    </div>

    <div class="s08-dialog-footer">
      <button class="s08-detail-close-button" type="button" data-dialog-close>Đóng</button>
    </div>
  `;

  dialog.querySelectorAll("[data-dialog-close]").forEach(button => {
    button.addEventListener("click", () => closeCustomDialog(dialog));
  });
  if (!dialog.open) dialog.showModal();
}

function showMaintenanceSuccess(item) {
  const dialog = ensureMaintenanceDialog(
    "maintenanceSuccessDialog",
    "s08-success-dialog"
  );
  const room = getCurrentRooms().find(roomItem => roomItem.id === item.roomId);
  const roomCode = room?.code || item.roomCode || "—";
  const roomName = room?.name || item.roomName || "—";
  const dateRange = item.endDate && item.endDate !== item.startDate
    ? `${formatDateLabel(parseDate(item.startDate))} – ${formatDateLabel(parseDate(item.endDate))}`
    : formatDateLabel(parseDate(item.startDate));
  const durationMinutes = Math.max(
    0,
    (new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00+07:00`) -
      new Date(`${item.startDate}T${item.startTime || "00:00"}:00+07:00`)) / 60000
  );

  dialog.innerHTML = `
    <button class="s08-success-top-close" type="button" data-dialog-close aria-label="Đóng">×</button>
    <div class="s08-success-icon-wrap">
      <img class="s08-success-icon-image" src="../../assets/images/success-check-icon.png" alt="Thành công">
    </div>
    <h2 class="s08-success-title">Tạo lịch bảo trì thành công</h2>
    <p class="s08-success-description">Lịch bảo trì đã được tạo và cập nhật vào danh sách.</p>

    <div class="s08-success-summary">
      <div class="s08-success-row">
        <img class="s08-success-row-image" src="../../assets/images/icons/building.png" alt="">
        <strong>Phòng:</strong>
        <span>${escapeHTML(roomCode)} – ${escapeHTML(roomName)}</span>
      </div>
      <div class="s08-success-row">
        <img class="s08-success-row-image" src="../../assets/images/icons/calendar.png" alt="">
        <strong>Thời gian:</strong>
        <span>${escapeHTML(dateRange)}, ${escapeHTML(item.startTime)} – ${escapeHTML(item.endTime)}${durationMinutes ? ` (${Math.round(durationMinutes)} phút)` : ""}</span>
      </div>
      <div class="s08-success-row">
        <img class="s08-success-row-image" src="../../assets/images/icons/purpose.png" alt="">
        <strong>Lý do:</strong>
        <span>${escapeHTML(item.reason || "Không có mô tả.")}</span>
      </div>
    </div>

    <button class="s08-success-close-button" type="button" data-dialog-close>
      Đóng
    </button>
  `;

  dialog.querySelectorAll("[data-dialog-close]").forEach(button => {
    button.addEventListener("click", () => closeCustomDialog(dialog));
  });
  if (!dialog.open) dialog.showModal();
}

function setupTabs() {
  document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click", ()=> {
    const target=button.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach(tab=> {
      const active=tab===button;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.getElementById("usagePanel").classList.toggle("hidden", target!=="usage");
    document.getElementById("maintenancePanel").classList.toggle("hidden", target!=="maintenance");
    if (target === "usage") renderCalendar();
  }));
}



function setupEvents() {
  document.getElementById("retryUsage").addEventListener("click", () => renderCalendar());
  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => changeCalendarView(button.dataset.view));
  });
  document.getElementById("prevDate")?.addEventListener("click", () => navigateCalendar(-1));
  document.getElementById("nextDate")?.addEventListener("click", () => navigateCalendar(1));
  // Nút Hôm nay không có trong mockup HTML hiện tại, nên chỉ gắn sự kiện nếu tồn tại.
  document.getElementById("todayDate")?.addEventListener("click", () => {
    currentDate = new Date(today);
    renderCalendar();
  });
  document.getElementById("createMaintenance")?.addEventListener("click", openMaintenanceModal);
  document.getElementById("createMaintenanceFromList")?.addEventListener("click", openMaintenanceModal);
  document.querySelectorAll("[data-close-modal]").forEach(button => {
    button.addEventListener("click", closeMaintenanceModal);
  });
  document.getElementById("maintenanceStartDate")?.addEventListener("change", event => {
    const endDate = document.getElementById("maintenanceEndDate");
    if (!endDate) return;
    endDate.min = event.target.value;
    if (endDate.value < event.target.value) endDate.value = event.target.value;
  });
  document.getElementById("maintenanceForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const data = Object.fromEntries(formData.entries());
    const submit = event.currentTarget.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    const result = await createMaintenanceSchedule(data).finally(() => { submit.disabled = false; });
    if (!result.ok) {
      const feedback = document.getElementById("maintenanceFormError");
      feedback.textContent = result.message;
      for (const conflict of result.conflicts || []) {
        const line = document.createElement("div");
        const format = value => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
        line.textContent = format(conflict.startAt) + " – " + format(conflict.endAt) + " ";
        if (conflict.bookingRequestId) {
          const link = document.createElement("a");
          link.href = "request-detail.html?id=" + encodeURIComponent(conflict.bookingRequestId);
          link.textContent = "Xem yêu cầu đã duyệt";
          line.append(link);
        } else {
          const blockCode = conflict.maintenanceBlockId ? ` (mã ${conflict.maintenanceBlockId})` : "";
          line.append(`Lịch bảo trì${blockCode}. Vui lòng chọn khoảng thời gian khác.`);
        }
        feedback.append(line);
      }
      return;
    }
    closeMaintenanceModal();
    showMaintenanceSuccess(result.item);
  });
  document.getElementById("maintenanceSearch")?.addEventListener("input", () => {
    maintenancePage = 1;
    renderMaintenanceList();
  });
  document.getElementById("maintenanceRoomFilter")?.addEventListener("change", () => {
    maintenancePage = 1;
    renderMaintenanceList();
  });
  document.getElementById("maintenanceStatusFilter")?.addEventListener("change", () => {
    maintenancePage = 1;
    renderMaintenanceList();
  });
  document.getElementById("maintenancePagination")?.addEventListener("click", event => {
    const button = event.target.closest("[data-maintenance-page]");
    if (!button || button.disabled) return;
    maintenancePage = Number(button.dataset.maintenancePage) || 1;
    renderMaintenanceList();
  });
  document.getElementById("maintenanceList")?.addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view-maintenance]");
    if (viewButton) {
      const item = maintenanceSchedules.find(
        entry => entry.id === viewButton.dataset.viewMaintenance
      );

      if (item) {
        showMaintenanceDetail(item);
      }

      return;
    }
  });

  // Dùng chung popup xác nhận cho nút gỡ lịch ở lịch khả dụng, thẻ lịch và bảng bảo trì.
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-remove-maintenance]");
    if (!button || button.disabled) return;
    event.preventDefault();
    showRemoveMaintenanceDialog(button.dataset.removeMaintenance);
  });
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAvailabilityPage);
} else {
  initAvailabilityPage();
}
