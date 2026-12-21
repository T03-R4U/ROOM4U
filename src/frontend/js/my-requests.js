import {
  getMyRequests,
  getRequestDetail,
  getRoomDetail,
  cancelRequest
} from "./api.js";

(() => {
  "use strict";
 
  let requests = [];
  let isLoading = false;
  let loadError = null;

    
  const statusText = status => status === "pending" ? "Đang chờ duyệt" : status === "approved" || status === "completed" ? "Đã duyệt" : status === "rejected" ? "Đã từ chối" : "Đã hủy";
  const statusClass = status => status === "pending" ? "pending" : status === "approved" || status === "completed" ? "approved" : status === "rejected" ? "rejected" : "cancelled";
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));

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

  const formatDate = value => {
    if (!value) return "—";

    return new Date(value).toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Ho_Chi_Minh"
    });
  };

  const normalizeRequest = item => {
    const startAt = new Date(item.startAt);
    const endAt = new Date(item.endAt);

    const dateLabel = startAt.toLocaleDateString("vi-VN", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Ho_Chi_Minh"
    });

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
      dateLabel,
      start: formatTime(startAt),
      end: formatTime(endAt),
      participants: item.groupSize,
      purpose: purposeLabels[item.purpose] || item.purpose,
      status: String(item.status || "").toLowerCase()
    };
  };

  async function loadRequests(render) {
    if (isLoading) return;

    isLoading = true;
    loadError = null;
    render();

    try {
      const response = await getMyRequests({
        page: 1,
        pageSize: 100
      });

      requests = (response.items || []).map(normalizeRequest);
    } catch (error) {
      loadError = error.message || "Không thể tải danh sách yêu cầu.";
      requests = [];
      console.error("[S04] Không thể tải danh sách yêu cầu:", error);
    } finally {
      isLoading = false;
      render();
    }
  }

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
    window.addEventListener("pageshow", event => {
      if (event.persisted) {
        loadRequests(render);
      }
    });

    const render = () => {
      if (isLoading || loadError) {
        tbody.innerHTML = `
          <tr>
            <td colspan="6" style="text-align: center; padding: 32px;">
              ${isLoading
                ? "Đang tải danh sách yêu cầu..."
                : escapeHTML(loadError)}
            </td>
          </tr>
        `;

        document.querySelector(".request-table-scroll").hidden = false;
        emptyState.hidden = true;

        resultCount.textContent = isLoading
          ? "Đang tải dữ liệu..."
          : "Không thể tải dữ liệu";

        document.getElementById("pageNumber").textContent = "1";
        document.getElementById("pagePrev").disabled = true;
        document.getElementById("pageNext").disabled = true;

        document.getElementById("count-all").textContent = "0";
        document.getElementById("count-pending").textContent = "0";
        document.getElementById("count-approved").textContent = "0";

        clearButton.hidden = !searchInput.value;
        return;
      }

      const keyword = searchInput.value.trim().toLocaleLowerCase("vi");
      const filtered = requests.filter(item => {
        const statusMatch = activeStatus === "all" || item.status === activeStatus;
        const text = `${item.id} ${item.roomName} ${item.roomCode} ${item.roomId} ${item.purpose} ${item.note || ""}`.toLocaleLowerCase("vi");
        return statusMatch && (!keyword || text.includes(keyword));
      });
      const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
      currentPage = Math.min(currentPage, pageCount);
      const start = (currentPage - 1) * pageSize;
      const pageItems = filtered.slice(start, start + pageSize);

      tbody.innerHTML = pageItems.map(item => `
        <tr>
          <td data-label="Mã yêu cầu"><strong class="request-id">${escapeHTML(item.id)}</strong></td>
          <td data-label="Phòng">${escapeHTML(item.roomCode || item.roomId)}</td>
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
    loadRequests(render);
  }

  async function initDetail() {
    const id = new URLSearchParams(location.search).get("id");

    if (!id) {
      alert("Không tìm thấy mã yêu cầu.");
      location.href = "my-requests.html";
      return;
    }

    const set = (selector, value) => {
      const el = document.querySelector(selector);
      if (el) el.textContent = value ?? "—";
    };

    try {
      // Lấy chi tiết yêu cầu từ Backend
      const item = await getRequestDetail(id);
      const status = String(item.status || "").toLowerCase();

      // Lấy thông tin phòng từ Backend
      let room = null;
      try {
        room = await getRoomDetail(item.roomId);
      } catch (error) {
        console.error("Không thể tải thông tin phòng:", error);
      }

      const startAt = new Date(item.startAt);
      const endAt = new Date(item.endAt);

      const formatTime = date =>
        date.toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "Asia/Ho_Chi_Minh"
        });

      const durationMinutes = Math.round(
        (endAt - startAt) / 60000
      );

      // Mã và trạng thái yêu cầu
      set("#detailRequestId", `Mã yêu cầu: ${item.id}`);

      const statusEl = document.getElementById("detailStatus");
      if (statusEl) {
        const iconName =
          status === "pending" ? "pending" :
          status === "approved" ? "approved" :
          status === "rejected" ? "rejected" : "cancelled";

        statusEl.className =
          `request-status ${statusClass(status)}`;

        statusEl.innerHTML = `
          <img
            src="../../assets/images/icons/${iconName}.png"
            alt=""
            class="s04-status-icon"
          >
          ${statusText(status)}
        `;
      }

      set("#detailSubmitted", `Gửi lúc: ${formatDateTime(item.createdAt)}`);
      set("#detailDate", formatDate(item.startAt));

      set(
        "#detailTime",
        `${formatTime(startAt)} – ${formatTime(endAt)} (${durationMinutes / 60} giờ)`
      );

      set("#detailPeople", `${item.groupSize ?? "—"} người`);

      const purpose = purposeLabels[item.purpose] || item.purpose || "—";

      set("#detailPurposeShort", purpose);
      set("#detailPurpose", purpose);
      set("#detailDescription", item.note || purpose);

      // Lý do từ chối lấy từ lịch sử xử lý
      const rejection = (item.history || []).find(
        event => String(event.newStatus || "").toLowerCase() === "rejected"
      );

      const rejectionSection = document.getElementById("rejectionReasonSection");
      const rejectionText = document.getElementById("rejectionReasonText");

      if (rejectionSection && rejectionText) {
        rejectionSection.hidden = status !== "rejected";
        rejectionText.textContent =
          status === "rejected"
            ? rejection?.reason || "Không có thông tin lý do từ chối."
            : "";
      }

      // Thông tin phòng
      set("#detailRoomName", room?.name || item.roomName || "—");
      set("#detailBuilding", "Tòa nhà: Chưa cập nhật");
      set("#detailFloor", `Tầng: ${room?.floor ?? "Chưa cập nhật"}`);
      set("#detailRoomLocation", "Vị trí: Chưa cập nhật");
      set("#detailCapacity", `Sức chứa: ${room?.capacity ?? "—"} người`);
      set("#detailAmenities", `Thiết bị: ${room?.equipmentDescription || "Chưa cập nhật"}`);

      // Thông tin người gửi
      const requester = item.requester || {};

      set("#detailRequesterName", requester.fullName || "—");
      set("#detailStudentCode", requester.studentCode || "—");
      set("#detailEmail", requester.email || "—");
      set("#detailPhone", requester.phone || "—");

      set("#detailCourse", "Không có thông tin");

      // Ảnh phòng
      const image = document.getElementById("detailRoomImage");

      if (image) {
        const roomCode = room?.code || item.roomCode || "";

        image.src = roomCode
          ? `../../assets/images/rooms/room-${roomCode.toLowerCase()}.jpg`
          : "../../assets/images/rooms/room-banner.png";

        image.onerror = () => {
          image.onerror = null;
          image.src = "../../assets/images/rooms/room-banner.png";
        };
      }

      // Hủy yêu cầu
      const cancelButton = document.getElementById("cancelRequestButton");
      const dialog = document.getElementById("cancelConfirmDialog");
      const confirmButton = document.getElementById("confirmCancelButton");

      const canCancel = status === "pending";

      if (cancelButton) {
        cancelButton.disabled = !canCancel;
        cancelButton.hidden = !canCancel;

        if (dialog && canCancel) {
          cancelButton.addEventListener("click", () => dialog.showModal());
        }
      }

      if (confirmButton && dialog && canCancel) {
        confirmButton.addEventListener("click", async event => {
          event.preventDefault();

          confirmButton.disabled = true;

          try {
            await cancelRequest(item.id);
            dialog.close();

            const source = new URLSearchParams(location.search).get("source");
            location.href = source === "history"
              ? "history.html"
              : "my-requests.html";
          } catch (error) {
            alert(error.message || "Không thể hủy yêu cầu.");
          } finally {
            confirmButton.disabled = false;
          }
        });
      }

    } catch (error) {
      console.error("Không thể tải chi tiết yêu cầu:", error);
      alert(error.message || "Không thể tải thông tin yêu cầu.");
      location.href = "my-requests.html";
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