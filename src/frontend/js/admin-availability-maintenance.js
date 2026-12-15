import { mockRooms, mockRequests, mockMaintenanceSchedules } from "./mock-data.js";

// S08 - Room Availability & Maintenance
const STORAGE_KEY = "room4u_s08_maintenance_v1";
const today = new Date();
today.setHours(0, 0, 0, 0);
let currentDate = new Date(today);
let calendarView = "week";
let maintenanceSchedules = loadMaintenanceSchedules();
let toastTimer = null;

function loadMaintenanceSchedules() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : structuredClone(mockMaintenanceSchedules);
  } catch (error) {
    console.warn("Không thể đọc lịch bảo trì đã lưu:", error);
    return structuredClone(mockMaintenanceSchedules);
  }
}
function saveMaintenanceSchedules() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(maintenanceSchedules));
  } catch (error) {
    console.error("Không thể lưu lịch bảo trì:", error);
    showToast("Không thể lưu dữ liệu. Vui lòng kiểm tra bộ nhớ trình duyệt.");
  }
}
function parseDate(date) { const [y, m, d] = date.split("-").map(Number); return new Date(y, m - 1, d); }
function formatDate(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
function formatDateLabel(date) { return date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }); }
function addDays(date, amount) { const result = new Date(date); result.setDate(result.getDate() + amount); return result; }
function timeToMinutes(time) { const [h,m] = time.split(":").map(Number); return h*60+m; }
function overlaps(startA, endA, startB, endB) { return startA < endB && startB < endA; }
function dateTimeRange(item, startDateKey="date", endDateKey="date", startTimeKey="start", endTimeKey="end") {
  const startDate = item[startDateKey]; const endDate = item[endDateKey] || startDate;
  return { start: new Date(`${startDate}T${item[startTimeKey] || "00:00"}:00`), end: new Date(`${endDate}T${item[endTimeKey] || "23:59"}:00`) };
}
function isSameDay(dateA, dateB) { return formatDate(dateA) === formatDate(dateB); }
function isMaintenanceActive(item, at = new Date()) {
  const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00`);
  const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00`);
  return item.status !== "REMOVED" && start <= at && at < end;
}
function getApprovedBookings() { return mockRequests.filter(item => item.status === "approved"); }
function getActiveMaintenance() { return maintenanceSchedules.filter(item => item.status !== "REMOVED"); }
function escapeHTML(value="") { return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char])); }

function initAvailabilityPage() {
  if (!document.querySelector(".availability-page")) return;
  populateRoomOptions();
  renderStatistics();
  renderCalendar();
  renderUpcomingMaintenance();
  populateMaintenanceFilters();
  renderMaintenanceList();
  setupTabs();
  setupEvents();
}

function renderStatistics() {
  const now = new Date();
  const counts = { available: 0, inUse: 0, maintenance: 0, suspended: 0 };
  mockRooms.forEach(room => {
    if (room.status === "suspended") { counts.suspended++; return; }
    const inMaintenance = getActiveMaintenance().some(item => item.roomId === room.id && isMaintenanceActive(item, now));
    const inUse = getApprovedBookings().some(item => {
      if (item.roomId !== room.id) return false;
      const range = dateTimeRange(item); return range.start <= now && now < range.end;
    });
    if (inMaintenance) counts.maintenance++; else if (inUse) counts.inUse++; else counts.available++;
  });
  document.getElementById("availableCount").textContent = counts.available;
  document.getElementById("inUseCount").textContent = counts.inUse;
  document.getElementById("maintenanceCount").textContent = counts.maintenance;
  document.getElementById("suspendedCount").textContent = counts.suspended;
}

function getCalendarDates() {
  if (calendarView === "day") return [new Date(currentDate)];
  if (calendarView === "week") { const start = addDays(currentDate, -((currentDate.getDay()+6)%7)); return Array.from({length:7},(_,i)=>addDays(start,i)); }
  const first = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
  const start = addDays(first, -((first.getDay()+6)%7));
  return Array.from({length:42},(_,i)=>addDays(start,i));
}
function updateDateRange(dates) {
  const el = document.getElementById("dateRange");
  if (calendarView === "day") el.textContent = formatDateLabel(dates[0]);
  else if (calendarView === "month") el.textContent = currentDate.toLocaleDateString("vi-VN", {month:"long", year:"numeric"});
  else el.textContent = `${formatDateLabel(dates[0])} – ${formatDateLabel(dates[6])}`;
}
function eventsForRoomDate(room, date) {
  const key = formatDate(date); const events = [];
  getApprovedBookings().filter(item => item.roomId === room.id && item.date === key).forEach(item => events.push({type:"booked", start:item.start, end:item.end, title:item.purpose || "Đã duyệt", detail:item.id}));
  getActiveMaintenance().filter(item => item.roomId === room.id && item.startDate <= key && (item.endDate || item.startDate) >= key).forEach(item => events.push({type:"maintenance", start:item.startTime || "00:00", end:item.endTime || "23:59", title:"Bảo trì", detail:item.reason || "Lịch bảo trì"}));
  if (room.status === "suspended") events.push({type:"suspended", start:"08:00", end:"20:00", title:"Tạm ngưng", detail:"Phòng đang tạm ngưng hoạt động"});
  return events;
}
function renderCalendar() {
  const grid = document.getElementById("calendarGrid"); if (!grid) return;
  const dates = getCalendarDates(); updateDateRange(dates);
  grid.className = `calendar-grid calendar-grid--${calendarView}`;
  if (calendarView === "month") {
    const weekdays = ["Thứ 2","Thứ 3","Thứ 4","Thứ 5","Thứ 6","Thứ 7","Chủ nhật"];
    grid.innerHTML = `<div class="month-weekdays">${weekdays.map(day=>`<span>${day}</span>`).join("")}</div><div class="month-days">${dates.map(date=>{
      const inMonth = date.getMonth() === currentDate.getMonth();
      const events = mockRooms.flatMap(room=>eventsForRoomDate(room,date).map(event=>({room,event}))).slice(0,5);
      return `<article class="month-day ${inMonth?"":"is-outside"} ${isSameDay(date,today)?"is-today":""}"><strong>${date.getDate()}</strong><div>${events.map(({room,event})=>`<div class="month-event ${event.type}" title="${escapeHTML(event.detail)}">${room.id} · ${escapeHTML(event.title)}</div>`).join("")}</div></article>`;
    }).join("")}</div>`; return;
  }
  const headers = dates.map(date=>`<div class="calendar-date ${isSameDay(date,today)?"is-today":""}"><strong>${date.toLocaleDateString("vi-VN",{weekday:"short"})}</strong><span>${date.getDate()}/${date.getMonth()+1}</span></div>`).join("");
  const rows = mockRooms.map(room=>`<div class="room-label"><strong>${room.id}</strong><span>${escapeHTML(room.name || "")}</span></div>${dates.map(date=>{ const events=eventsForRoomDate(room,date); return `<div class="calendar-cell">${events.length?events.map(event=>`<div class="calendar-event ${event.type}" title="${escapeHTML(event.detail)}"><strong>${escapeHTML(event.title)}</strong><span>${event.start}–${event.end}</span></div>`).join(""):`<span class="empty-slot">—</span>`}</div>`; }).join("")}`).join("");
  grid.innerHTML = `<div class="calendar-corner">Phòng</div>${headers}${rows}`;
}
function changeCalendarView(view) { if (!["day","week","month"].includes(view)) return; calendarView=view; document.querySelectorAll("[data-view]").forEach(button=>button.classList.toggle("active",button.dataset.view===view)); renderCalendar(); }
function navigateCalendar(direction) { if (calendarView === "day") currentDate=addDays(currentDate,direction); else if (calendarView === "week") currentDate=addDays(currentDate,direction*7); else currentDate=new Date(currentDate.getFullYear(),currentDate.getMonth()+direction,1); renderCalendar(); }

function maintenanceCard(item, compact = false) {
    const room = mockRooms.find(room => room.id === item.roomId);
    const removed = item.status === "REMOVED";

    const roomName = escapeHTML(room?.name || item.roomId);

    const dateLabel = formatDateLabel(parseDate(item.startDate));

    const endDateLabel = item.endDate !== item.startDate
        ? ` – ${formatDateLabel(parseDate(item.endDate))}`
        : "";

    const statusText = removed ? "Đã gỡ" : "Đã lên lịch";
    const statusClass = removed ? "removed" : "scheduled";
    const cardClass = removed ? "is-removed" : "";

    let actionsHTML = "";

    if (!compact) {
        if (!removed) {
            actionsHTML = `
                <div class="maintenance-card__actions">
                    <button
                        type="button"
                        class="remove-maintenance-btn"
                        data-remove-maintenance="${escapeHTML(item.id)}"
                    >
                        Gỡ lịch
                    </button>
                </div>
            `;
        } else {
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
                <strong>${roomName}</strong>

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
  const container=document.getElementById("upcomingMaintenance"); if(!container)return;
  const nowKey=formatDate(today); const items=getActiveMaintenance().filter(item=>(item.endDate||item.startDate)>=nowKey).sort((a,b)=>`${a.startDate}T${a.startTime}`.localeCompare(`${b.startDate}T${b.startTime}`)).slice(0,4);
  container.innerHTML=items.length?items.map(item=>maintenanceCard(item,true)).join(""):`<div class="empty-state">Chưa có lịch bảo trì sắp tới.</div>`;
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
      const room = mockRooms.find(r => r.id === item.roomId);
      const roomText = `${item.roomId || ""} ${room?.name || ""}`.toLocaleLowerCase("vi");
      if (query && !roomText.includes(query)) return false;
      if (roomFilter !== "all" && item.roomId !== roomFilter) return false;
      if (statusFilter !== "all") {
        if (statusFilter === "removed" && item.status !== "REMOVED") return false;
        if (statusFilter !== "removed" && item.status === "REMOVED") return false;
        const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00`);
        const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00`);
        if (statusFilter === "active" && !(start <= now && now < end)) return false;
        if (statusFilter === "scheduled" && !(start > now)) return false;
        if (statusFilter === "completed" && !(end <= now)) return false;
      }
      return true;
    })
    .sort((a,b) => `${b.startDate}T${b.startTime}`.localeCompare(`${a.startDate}T${a.startTime}`));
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
  } else {
    const rows = visible.map((item, index) => {
      const room = mockRooms.find(r => r.id === item.roomId);
      const roomName = escapeHTML(room?.name || item.roomId || "—");
      const startLabel = formatDateLabel(parseDate(item.startDate));
      const endLabel = item.endDate && item.endDate !== item.startDate ? ` – ${formatDateLabel(parseDate(item.endDate))}` : "";
      const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00`);
      const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00`);
      const removed = item.status === "REMOVED";
      const status = removed ? "Đã gỡ" : (start <= new Date() && new Date() < end ? "Đang bảo trì" : (end <= new Date() ? "Đã kết thúc" : "Sắp diễn ra"));
      const statusClass = removed ? "removed" : status === "Đang bảo trì" ? "active" : status === "Đã kết thúc" ? "completed" : "";
      const canRemove = !removed && start > new Date();
      return `<tr>
        <td>${startIndex + index + 1}</td>
        <td><div class="maintenance-room-name"><strong>${escapeHTML(item.roomId || "—")}</strong><span>${roomName}</span></div></td>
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
  select.innerHTML = `<option value="all">Tất cả phòng</option>` + mockRooms.map(room =>
    `<option value="${escapeHTML(room.id)}">${escapeHTML(room.name || room.id)}</option>`
  ).join("");
}
function populateRoomOptions() { const select=document.getElementById("maintenanceRoom"); if(!select)return; select.innerHTML=mockRooms.filter(room=>room.status!=="suspended").map(room=>`<option value="${room.id}">${escapeHTML(room.name || room.id)}</option>`).join(""); }

function validateMaintenance(data) {
  const reason = String(data.reason || "").trim();

  if (!data.roomId || !data.startDate || !data.endDate ||
      !data.startTime || !data.endTime || !reason) {
    return "Vui lòng nhập đầy đủ thông tin lịch bảo trì.";
  }

  if (reason.length > 250) {
    return "Lý do bảo trì không được vượt quá 250 ký tự.";
  }

  if (!mockRooms.some(room => room.id === data.roomId)) {
    return "Phòng được chọn không hợp lệ.";
  }

  if (data.endDate < data.startDate) {
    return "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.";
  }

  if (data.startDate === data.endDate &&
      timeToMinutes(data.endTime) <= timeToMinutes(data.startTime)) {
    return "Giờ kết thúc phải sau giờ bắt đầu.";
  }

  const newStart = new Date(`${data.startDate}T${data.startTime}:00`);
  const newEnd = new Date(`${data.endDate}T${data.endTime}:00`);

  if (Number.isNaN(newStart.getTime()) || Number.isNaN(newEnd.getTime()) || newEnd <= newStart) {
    return "Khoảng thời gian bảo trì không hợp lệ.";
  }

  const conflictBooking = getApprovedBookings().find(item => {
    if (item.roomId !== data.roomId) return false;
    const range = dateTimeRange(item);
    return overlaps(newStart, newEnd, range.start, range.end);
  });

  if (conflictBooking) {
    return `Không thể tạo lịch: trùng booking đã duyệt ${conflictBooking.id} (${conflictBooking.date}, ${conflictBooking.start}–${conflictBooking.end}).`;
  }

  const conflictMaintenance = getActiveMaintenance().find(item => {
    if (item.roomId !== data.roomId) return false;
    const start = new Date(`${item.startDate}T${item.startTime || "00:00"}:00`);
    const end = new Date(`${item.endDate || item.startDate}T${item.endTime || "23:59"}:00`);
    return overlaps(newStart, newEnd, start, end);
  });

  if (conflictMaintenance) {
    return `Không thể tạo lịch: trùng lịch bảo trì ${conflictMaintenance.id}.`;
  }

  return "";
}
function createMaintenanceSchedule(data) {
  const error=validateMaintenance(data); if(error)return {ok:false,message:error};
  const item={...data,id:`M-${Date.now()}`,status:"ACTIVE",createdAt:new Date().toISOString()};
  maintenanceSchedules.push(item); saveMaintenanceSchedules(); renderAll(); return {ok:true,message:"Đã tạo lịch bảo trì thành công."};
}
function removeMaintenanceSchedule(id) {
  const item=maintenanceSchedules.find(schedule=>schedule.id===id); if(!item)return {ok:false,message:"Không tìm thấy lịch bảo trì."};
  if(item.status==="REMOVED")return {ok:false,message:"Lịch này đã được gỡ trước đó."};
  const start=new Date(`${item.startDate}T${item.startTime || "00:00"}:00`);
  if(start<=new Date())return {ok:false,message:"Không thể gỡ lịch bảo trì đã bắt đầu."};
  if(!window.confirm(`Bạn có chắc chắn muốn gỡ lịch bảo trì ${item.id} của phòng ${item.roomId}? Lịch sử sẽ được giữ lại.`))return {ok:false,message:"Đã hủy thao tác gỡ lịch."};
  item.status="REMOVED"; item.removedAt=new Date().toISOString(); saveMaintenanceSchedules(); renderAll(); return {ok:true,message:"Đã gỡ lịch bảo trì. Lịch sử vẫn được lưu."};
}
function renderAll(){renderStatistics();renderCalendar();renderUpcomingMaintenance();renderMaintenanceList();}
function openMaintenanceModal(){const modal=document.getElementById("maintenanceModal");const form=document.getElementById("maintenanceForm");form.reset();document.getElementById("maintenanceStartDate").min=formatDate(today);document.getElementById("maintenanceEndDate").min=formatDate(today);document.getElementById("maintenanceFormError").textContent="";modal.classList.remove("hidden");document.body.classList.add("modal-open");}
function closeMaintenanceModal(){document.getElementById("maintenanceModal").classList.add("hidden");document.body.classList.remove("modal-open");}
function showToast(message){const toast=document.getElementById("availabilityToast");toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),3200);}
function setupTabs(){document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>{const target=button.dataset.tab;document.querySelectorAll("[data-tab]").forEach(tab=>{const active=tab===button;tab.classList.toggle("active",active);tab.setAttribute("aria-selected",String(active));});document.getElementById("usagePanel").classList.toggle("hidden",target!=="usage");document.getElementById("maintenancePanel").classList.toggle("hidden",target!=="maintenance");}));}
function setupEvents() {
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

  document.getElementById("maintenanceForm")?.addEventListener("submit", event => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const data = Object.fromEntries(formData.entries());
    const result = createMaintenanceSchedule(data);

    if (!result.ok) {
      document.getElementById("maintenanceFormError").textContent = result.message;
      return;
    }

    closeMaintenanceModal();
    showToast(result.message);
  });

  document.getElementById("maintenanceSearch")?.addEventListener("input", () => { maintenancePage = 1; renderMaintenanceList(); });
  document.getElementById("maintenanceRoomFilter")?.addEventListener("change", () => { maintenancePage = 1; renderMaintenanceList(); });
  document.getElementById("maintenanceStatusFilter")?.addEventListener("change", () => { maintenancePage = 1; renderMaintenanceList(); });
  document.getElementById("maintenancePagination")?.addEventListener("click", event => {
    const button = event.target.closest("[data-maintenance-page]");
    if (!button || button.disabled) return;
    maintenancePage = Number(button.dataset.maintenancePage) || 1;
    renderMaintenanceList();
  });
  document.getElementById("maintenanceList")?.addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view-maintenance]");
    if (viewButton) {
      const item = maintenanceSchedules.find(entry => entry.id === viewButton.dataset.viewMaintenance);
      if (item) {
        const room = mockRooms.find(entry => entry.id === item.roomId);
        window.alert(`Phòng: ${room?.name || item.roomId}\\nThời gian: ${formatDateLabel(parseDate(item.startDate))} ${item.startTime} – ${formatDateLabel(parseDate(item.endDate || item.startDate))} ${item.endTime}\\nLý do: ${item.reason || "Không có mô tả"}`);
      }
      return;
    }
    const button = event.target.closest("[data-remove-maintenance]");
    if (!button || button.disabled) return;
    const result = removeMaintenanceSchedule(button.dataset.removeMaintenance);
    showToast(result.message);
  });
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initAvailabilityPage);else initAvailabilityPage();


function getActiveMaintenance(at = new Date()) {
    return maintenanceSchedules.filter(item => {
        if (item.status === "REMOVED") return false;

        const start = new Date(
            `${item.startDate}T${item.startTime || "00:00"}:00`
        );

        const end = new Date(
            `${item.endDate || item.startDate}T${item.endTime || "23:59"}:00`
        );

        return start < at && at < end;
    });
}

function findMaintenanceConflict(roomId, newStart, newEnd) {
    return maintenanceSchedules.find(item => {
        if (item.roomId !== roomId) return false;
        if (item.status === "REMOVED") return false;

        const oldStart = new Date(
            `${item.startDate}T${item.startTime || "00:00"}:00`
        );

        const oldEnd = new Date(
            `${item.endDate || item.startDate}T${item.endTime || "23:59"}:00`
        );

        // Bỏ qua lịch đã kết thúc
        if (oldEnd <= new Date()) return false;

        return overlaps(newStart, newEnd, oldStart, oldEnd);
    });
}

const conflictMaintenance = getActiveMaintenance().find(item => {
    // ...
});