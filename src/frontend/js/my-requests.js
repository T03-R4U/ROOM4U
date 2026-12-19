import { mockHistoryRequests } from "./mock-data.js";

import {
  getMockRequests,
  updateMockRequest
} from "./mock-store.js";

(() => {
  "use strict";
 
  let requests = getMockRequests(); 

    
  const statusText = status => status === "pending" ? "Đang chờ duyệt" : status === "approved" || status === "completed" ? "Đã duyệt" : status === "rejected" ? "Đã từ chối" : "Đã hủy";
  const statusClass = status => status === "pending" ? "pending" : status === "approved" || status === "completed" ? "approved" : status === "rejected" ? "rejected" : "cancelled";
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

  function initList() {
    const tbody = document.getElementById("requestTableBody");
    if (!tbody) return;
    const searchInput = document.getElementById("requestSearch");
    const clearButton = document.getElementById("clearSearch");
    const emptyState = document.getElementById("requestEmpty");
    const resultCount = document.getElementById("requestResultCount");
    const pageSize = 6;
    let activeStatus = "all";
    let currentPage = 1;

    // giúp danh sách được đọc lại khi người dùng quay lại trang từ màn hình khác.
    window.addEventListener("pageshow", () => {
      requests = getMockRequests();
      render();
    });

    const render = () => {
      const keyword = searchInput.value.trim().toLocaleLowerCase("vi");
      const filtered = requests.filter(item => {
        const statusMatch = activeStatus === "all" || item.status === activeStatus;
        const text = `${item.id} ${item.roomName} ${item.roomId} ${item.purpose} ${item.purposeDetail}`.toLocaleLowerCase("vi");
        return statusMatch && (!keyword || text.includes(keyword));
      });
      const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
      currentPage = Math.min(currentPage, pageCount);
      const start = (currentPage - 1) * pageSize;
      const pageItems = filtered.slice(start, start + pageSize);

      tbody.innerHTML = pageItems.map(item => `
        <tr>
          <td data-label="Mã yêu cầu"><strong class="request-id">${escapeHTML(item.id)}</strong></td>
          <td data-label="Phòng">${escapeHTML(item.roomId)}</td>
          <td data-label="Ngày sử dụng">${escapeHTML(item.dateLabel || item.date)}</td>
          <td data-label="Mục đích">${escapeHTML(item.purpose)}</td>
          <td data-label="Trạng thái"><span class="request-status ${statusClass(item.status)}"><img src="../../assets/images/icons/${item.status === "pending" ? "pending" : item.status === "approved" ? "approved" : "rejected"}.png" alt="" class="s04-status-icon"> ${statusText(item.status)}</span></td>
          <td data-label="Thao tác"><a class="view-request-button" href="request-detail.html?id=${encodeURIComponent(item.id)}">Xem chi tiết <img src="../../assets/images/icons/chevron-right.png" alt=""></a></td>
        </tr>`).join("");

      emptyState.hidden = filtered.length > 0;
      document.querySelector(".request-table-scroll").hidden = filtered.length === 0;
      resultCount.textContent = filtered.length
        ? `Hiển thị ${start + 1}–${Math.min(start + pageSize, filtered.length)} trong ${filtered.length} kết quả`
        : "Hiển thị 0 trong 0 kết quả";
      document.getElementById("pageNumber").textContent = String(currentPage);
      document.getElementById("pagePrev").disabled = currentPage <= 1;
      document.getElementById("pageNext").disabled = currentPage >= pageCount;
      
      // Cập nhật số lượng yêu cầu theo trạng thái
      document.getElementById("count-all").textContent = requests.length;

      document.getElementById("count-pending").textContent =
        requests.filter(x => x.status === "pending").length;

      document.getElementById("count-approved").textContent =
        requests.filter(x => x.status === "approved").length;

            clearButton.hidden = !searchInput.value;
    };

    document.querySelectorAll(".request-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        activeStatus = tab.dataset.status;
        currentPage = 1;
        document.querySelectorAll(".request-tab").forEach(item => item.classList.toggle("is-active", item === tab));
        render();
      });
    });
    
    searchInput.addEventListener("input", () => { currentPage = 1; render(); });
    document.getElementById("searchButton").addEventListener("click", render);
    clearButton.addEventListener("click", () => { searchInput.value = ""; currentPage = 1; render(); searchInput.focus(); });
    document.getElementById("resetRequestFilters").addEventListener("click", () => {
      activeStatus = "all"; searchInput.value = ""; currentPage = 1;
      document.querySelectorAll(".request-tab").forEach((item, index) => item.classList.toggle("is-active", index === 0));
      render();
    });
    document.getElementById("pagePrev").addEventListener("click", () => { currentPage--; render(); });
    document.getElementById("pageNext").addEventListener("click", () => { currentPage++; render(); });
    render();
  }

  function initDetail() {
    const id = new URLSearchParams(location.search).get("id");
    const item = requests.find(request => request.id === id) || mockHistoryRequests.find(request => request.id === id) || requests[0];
    if (!item) return;
    const set = (selector, value) => {
      const el = document.querySelector(selector);
      if (el) el.textContent = value ?? "—";
    };

    set("#detailRequestId", `Mã yêu cầu: ${item.id}`);
    const statusEl = document.getElementById("detailStatus");
    if (statusEl) {
      const iconName = item.status === "pending" ? "pending" : item.status === "approved" ? "approved" : "rejected";
      statusEl.className = `request-status ${statusClass(item.status)}`;
      statusEl.innerHTML = `<img src="../../assets/images/icons/${iconName}.png" alt="" class="s04-status-icon">${statusText(item.status)}`;
    }

    set("#detailSubmitted", `Gửi lúc: ${item.submitted || "—"}`);
    set("#detailDate", item.dateLabel || item.date);
    const durationMinutes = (() => {
      const [sh, sm] = (item.start || "00:00").split(":").map(Number);
      const [eh, em] = (item.end || "00:00").split(":").map(Number);
      return Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
    })();
    const durationLabel = durationMinutes ? ` (${durationMinutes / 60} giờ)` : "";
    set("#detailTime", `${item.start || "—"} – ${item.end || "—"}${durationLabel}`);
    set("#detailPeople", `${item.participants ?? "—"} người`);
    set("#detailPurposeShort", item.purpose || "—");
    set("#detailPurpose", item.purposeDetail || item.purpose);
    set("#detailDescription", item.purposeDetail || item.note || item.purpose || "Không có mô tả.");
    // Hiển thị lý do từ chối nếu yêu cầu đã bị từ chối
    const rejectionSection = document.getElementById("rejectionReasonSection");
    const rejectionText = document.getElementById("rejectionReasonText");

    if (rejectionSection && rejectionText) {
      const reason = item.rejectionReason?.trim();

      rejectionSection.hidden = item.status !== "rejected";

      rejectionText.textContent =
        item.status === "rejected"
          ? (reason || "Không có thông tin lý do từ chối.")
          : "";
    }
    
    set("#detailCourse", item.course || "Cơ sở dữ liệu");
    set("#detailRoomName", item.roomName || `Phòng ${item.roomId}`);
    set("#detailBuilding", `Tòa nhà: ${item.building || "Thư viện"}`);
    set("#detailFloor", `Tầng: ${(item.floor || "Tầng 2").replace("Tầng ", "")}`);
    set("#detailRoomLocation", `Vị trí: ${item.location || `${item.floor || "Tầng 2"}, khu A`}`);
    set("#detailCapacity", `Sức chứa: ${item.capacity ?? "—"} người`);
    set("#detailAmenities", `Thiết bị: ${item.amenities || "Đang cập nhật"}`);
    set("#detailRequesterName", item.requesterName || "Nguyễn Văn A");
    set("#detailStudentCode", item.studentCode || "22123456");
    set("#detailEmail", item.email || "nguyenvana@fit.hcmus.edu.vn");
    set("#detailPhone", item.phone || "0123 456 789");

    const image = document.getElementById("detailRoomImage");
    if (image) {
      image.src = `../../assets/images/rooms/room-${String(item.roomId || "R01").toLowerCase()}.jpg`;
      image.onerror = () => { image.onerror = null; image.src = "../../assets/images/rooms/room-banner.png"; };
    }

    const cancelButton = document.getElementById("cancelRequestButton");
    const canCancel = item.status === "pending";
    if (cancelButton) {
      cancelButton.disabled = !canCancel;
      cancelButton.hidden = !canCancel;
    }
    const dialog = document.getElementById("cancelConfirmDialog");
    if (cancelButton && dialog) cancelButton.addEventListener("click", () => dialog.showModal());
    const confirmButton = document.getElementById("confirmCancelButton");
    if (confirmButton && dialog) {
      confirmButton.addEventListener("click", event => {
        event.preventDefault();
        if (item.status !== "pending") return;
        updateMockRequest(item.id, {
          status: "cancelled"
        });

        requests = getMockRequests();
        dialog.close();
        location.href = "my-requests.html";
      });
    }
  }

  
  function initMyRequestsPage() {
    const page = document.body.dataset.page;

    if (page === "my-requests" || page === "list") {
      initList();
      return;
    }

    if (page === "request-detail" || page === "detail") {
      initDetail();
    }
  }

  // Hỗ trợ cả trường hợp module được tải trước và sau DOMContentLoaded.
  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initMyRequestsPage,
      { once: true }
    );
  } else {
    initMyRequestsPage();
  }

})();