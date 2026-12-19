import {
  getMockRequests,
  updateMockRequest
} from "./mock-store.js";


(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const tbody = $("#requestTableBody");
  if (!tbody) return;

  let requests = getMockRequests();

  let activeStatus = "pending";
  let currentPage = 1;
  const pageSize = 3;
  let selectedRequest = null;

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
      const matchesKeyword = !keyword || `${item.id} ${item.roomId} ${item.roomName}`.toLocaleLowerCase("vi").includes(keyword);
      const matchesDate = dateFilter === "all" ||
        (dateFilter === "today" && item.date === "2026-10-31") ||
        (dateFilter === "upcoming" && item.date > "2026-10-31");
      return matchesStatus && matchesKeyword && matchesDate;
    });
  }

  function render() {
    const filtered = getFiltered();
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    currentPage = Math.min(currentPage, pageCount);
    const start = (currentPage - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);

    tbody.innerHTML = visible.map(item => `
      <tr>
        <td><strong class="request-code">${escapeHTML(item.id)}</strong></td>
        <td><span class="room-pill">P. ${escapeHTML(item.roomId)}</span></td>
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

  function refreshRequests() {
    requests = getMockRequests();
    render();
  }

  window.addEventListener("pageshow", refreshRequests);

  function openDetails(requestId) {
    selectedRequest = requests.find(item => item.id === requestId);
    if (!selectedRequest) return;
    window.location.href = `request-detail.html?id=${encodeURIComponent(requestId)}`;
    return;
    const item = selectedRequest;
    $("#detailTitle").textContent = item.id;
    $("#detailContent").innerHTML = `
      <div class="detail-field"><small>Phòng</small><strong>${escapeHTML(item.roomName)}</strong></div>
      <div class="detail-field"><small>Trạng thái</small><strong>${statusLabels[item.status]}</strong></div>
      <div class="detail-field"><small>Ngày sử dụng</small><strong>${escapeHTML(item.dateLabel)}</strong></div>
      <div class="detail-field"><small>Thời gian</small><strong>${escapeHTML(item.start)} – ${escapeHTML(item.end)}</strong></div>
      <div class="detail-field"><small>Người gửi</small><strong>${escapeHTML(item.student)}</strong></div>
      <div class="detail-field"><small>Email</small><strong>${escapeHTML(item.email)}</strong></div>
      <div class="detail-field"><small>Số người</small><strong>${item.participants} người</strong></div>
      <div class="detail-field"><small>Mục đích</small><strong>${escapeHTML(item.purpose)}</strong></div>
      <div class="detail-field detail-note"><small>Ghi chú / nội dung</small><strong>${escapeHTML(item.note || "Không có")}</strong></div>`;
    $("#detailActions").innerHTML = item.status === "pending"
      ? `<button class="btn-secondary" type="button" id="detailCloseBtn">Đóng</button>
         <button class="btn-danger" type="button" id="rejectRequest">Từ chối</button>
         <button class="btn-primary" type="button" id="approveRequest">Duyệt yêu cầu</button>`
      : `<button class="btn-primary" type="button" id="detailCloseBtn">Đóng</button>`;
    $("#requestDetailDialog").showModal();
  }

  function updateSelectedStatus(status) {
    if (!selectedRequest) return;

    const updated = updateMockRequest(selectedRequest.id, {
      status: status
    });

    if (!updated) {
      alert("Không tìm thấy yêu cầu cần cập nhật.");
      return;
    }

    // Đọc lại dữ liệu mới nhất từ nguồn chung.
    requests = getMockRequests();

    selectedRequest = null;

    $("#requestDetailDialog").close();

    render();
  }

  document.querySelectorAll("[data-status-filter]").forEach(button => {
    button.addEventListener("click", () => {
      activeStatus = button.dataset.statusFilter;
      currentPage = 1;
      document.querySelectorAll("[data-status-filter]").forEach(item => item.classList.toggle("selected", item === button));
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
  $("#detailActions").addEventListener("click", event => {
    if (event.target.id === "detailCloseBtn") $("#requestDetailDialog").close();
    if (event.target.id === "approveRequest") updateSelectedStatus("approved");
    if (event.target.id === "rejectRequest") updateSelectedStatus("rejected");
  });
  $("#closeDetail").addEventListener("click", () => $("#requestDetailDialog").close());

  $("#logoutDialog");
  document.querySelector("[data-logout]").addEventListener("click", () => $("#logoutDialog").showModal());
  $("#cancelLogout").addEventListener("click", () => $("#logoutDialog").close());
  $("#confirmLogout").addEventListener("click", () => {
    $("#logoutDialog").close();
    window.location.href = "../../index.html";
  });

  render();
})();
