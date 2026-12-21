import { watchUpdates } from "./refresh.js";
import { allPages } from "./booking-utils.js";
import { getAdminRequests } from "./api.js";


(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const tbody = $("#requestTableBody");
  if (!tbody) return;

  let requests = [];
  let isLoading = false;
  let loadError = null;

  const purposeLabels = {
    GROUP_STUDY: "Học nhóm",
    PROJECT_DISCUSSION: "Thảo luận đồ án",
    ASSIGNMENT_WORK: "Làm bài tập",
    ACADEMIC_RESEARCH: "Nghiên cứu học tập",
    OTHER: "Hoạt động học tập khác"
  };

  const formatDateTime = value => {
    if (!value) return "—";

    return new Date(value).toLocaleString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Ho_Chi_Minh"
    });
  };

  const normalizeRequest = item => {
    const startAt = new Date(item.startAt);
    const endAt = new Date(item.endAt);

    const formatTime = date =>
      date.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Ho_Chi_Minh"
      });

    return {
      ...item,
      roomCode: item.roomCode || item.roomId,
      date: startAt.toLocaleDateString("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh"
      }),
      dateLabel: startAt.toLocaleDateString("vi-VN", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Asia/Ho_Chi_Minh"
      }),
      start: formatTime(startAt),
      end: formatTime(endAt),
      participants: item.groupSize,
      submitted: formatDateTime(item.createdAt),
      purpose: purposeLabels[item.purpose] || item.purpose,
      student: item.requester?.fullName || "—",
      email: item.requester?.email || "—",
      studentCode: item.requester?.studentCode || "—",
      phone: item.requester?.phone || "—",
      status: String(item.status || "").toLowerCase()
    };
  };

  let activeStatus = "pending";
  let currentPage = 1;
  const pageSize = 3; 

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  const statusLabels = {
    pending: "Chờ duyệt", approved: "Đã duyệt",
    rejected: "Đã từ chối", cancelled: "Đã hủy"
  };

  function updateCounts() {
    for (const status of Object.keys(statusLabels)) {
      const node = document.getElementById(`count${status[0].toUpperCase()}${status.slice(1)}`);
      if (node) node.textContent = requests.filter(item => item.status === status).length;
    }
  }

  function getFiltered() {
      const keyword = $("#requestSearch").value.trim().toLocaleLowerCase("vi");
      const dateFilter = $("#dateFilter").value;
      return requests.filter(item => {
        const matchesStatus = item.status === activeStatus;
        const matchesKeyword = !keyword ||
          `${item.id} ${item.roomId} ${item.roomCode} ${item.roomName} ${item.student} ${item.email} ${item.studentCode}`
            .toLocaleLowerCase("vi")
            .includes(keyword);
        const today = new Date().toLocaleDateString("en-CA", {
          timeZone: "Asia/Ho_Chi_Minh"
        });

        const matchesDate = dateFilter === "all" ||
          (dateFilter === "today" && item.date === today) ||
          (dateFilter === "upcoming" && item.date > today);
        return matchesStatus && matchesKeyword && matchesDate;
      });
  }

  function render() {
    if (isLoading || loadError) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center; padding:24px;">
            ${isLoading
              ? "Đang tải danh sách yêu cầu..."
              : escapeHTML(loadError)}
          </td>
        </tr>
      `;

      $(".table-scroll").hidden = false;
      $("#emptyState").hidden = true;
      $("#resultSummary").textContent = isLoading
        ? "Đang tải dữ liệu..."
        : "Không thể tải dữ liệu";

      $("#pageNumber").textContent = "1";
      $("#prevPage").disabled = true;
      $("#nextPage").disabled = true;
      updateCounts();
      return;
    }

    const filtered = getFiltered();
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    currentPage = Math.min(currentPage, pageCount);
    const start = (currentPage - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);

    tbody.innerHTML = visible.map(item => `
      <tr>
        <td><strong class="request-code">${escapeHTML(item.id)}</strong></td>
        <td><span class="room-pill">P. ${escapeHTML(item.roomCode || item.roomId)}</span></td>
        <td><img class="cell-icon" src="../../assets/images/icons/calendar.png" alt="">${escapeHTML(item.dateLabel)} · ${escapeHTML(item.start)} – ${escapeHTML(item.end)}</td>
        <td><span class="person-count"><img class="cell-icon" src="../../assets/images/icons/users.png" alt="">${item.participants}</span></td>
        <td>
          <span class="sent-time">
            <img class="cell-icon" src="../../assets/images/icons/clock.png" alt="">
            ${escapeHTML(item.submitted || item.sender || "—")}
          </span>
        </td>
        <td><button class="view-detail" type="button" data-request-id="${escapeHTML(item.id)}">Xem chi tiết <img src="../../assets/images/icons/chevron-right.png" alt=""></button></td>
      </tr>`).join("");

    $("#emptyState").hidden = filtered.length > 0;
    $(".table-scroll").hidden = filtered.length === 0;
    $("#resultSummary").textContent = filtered.length
      ? `Hiển thị ${start + 1} – ${Math.min(start + pageSize, filtered.length)} trong ${filtered.length} yêu cầu`
      : "Hiển thị 0 trong 0 yêu cầu";
    $("#pageNumber").textContent = currentPage;
    $("#prevPage").disabled = currentPage <= 1;
    $("#nextPage").disabled = currentPage >= pageCount;
    $("#clearSearch").hidden = !$("#requestSearch").value;
    updateCounts();
  }

  let fetching = false;
  async function refreshRequests(background = false) {
    if (fetching) return;
    fetching = true;
    if (!background) {
      isLoading = true;
      render();
    }
    try {
      const items = await allPages(getAdminRequests, { status: "all" });
      const next = items.map(normalizeRequest);
      if (background && !loadError && JSON.stringify(next) === JSON.stringify(requests)) return;
      requests = next;
      loadError = null;
    } catch (error) {
      if (background) throw error;
      loadError = error.message || "Không thể tải danh sách yêu cầu.";
    } finally {
      isLoading = false;
      fetching = false;
    }
    render();
  }

  watchUpdates(() => refreshRequests(true));

  function openDetails(requestId) {
    const request = requests.find(item => item.id === requestId);
    if (!request) return;

    window.location.href = `request-detail.html?id=${encodeURIComponent(requestId)}`;
  }
 

  document.querySelectorAll("[data-status-filter]").forEach(button => {
    button.addEventListener("click", () => {
      activeStatus = button.dataset.statusFilter;
      currentPage = 1;

      document.querySelectorAll("[data-status-filter]").forEach(item => {
        item.classList.toggle("selected", item === button);
      });

      render();
    });
  });

  $("#requestSearch").addEventListener("input", () => { currentPage = 1; render(); });
  $("#dateFilter").addEventListener("change", () => { currentPage = 1; render(); });
  $("#clearSearch").addEventListener("click", () => { $("#requestSearch").value = ""; currentPage = 1; render(); });
  $("#prevPage").addEventListener("click", () => { if (currentPage > 1) currentPage--; render(); });
  $("#nextPage").addEventListener("click", () => { currentPage++; render(); });
  tbody.addEventListener("click", event => {
    const button = event.target.closest("[data-request-id]");
    if (button) openDetails(button.dataset.requestId);
  }); 

  refreshRequests();
})();
