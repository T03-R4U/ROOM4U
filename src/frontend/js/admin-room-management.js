import { watchUpdates, editing } from "./refresh.js";
import { mapRoom } from "./room-mapper.js";
import { floorLabel } from "./booking-utils.js";
import { amenityLabels } from "./mock-data.js";
import {
  getAdminRooms,
  createRoom,
  updateRoom,
  suspendRoom,
  resumeRoom
} from "./api.js";

(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const tbody = $("#roomTableBody");
  if (!tbody) return;

  let rooms = [];
  let currentRoomPage = 1;
  const ROOM_PAGE_SIZE = 8;

  let totalRoomCount = 0;
  let roomSummary = null;

  let roomLoadRequestId = 0;

  function normalizeRoom(room) {
    const equipmentMap = {
      WHITEBOARD: "whiteboard",
      DISPLAY_SCREEN: "screen",
      POWER_OUTLET: "power",
      AIR_CONDITIONER: "air-conditioning",
      WIFI: "wifi"
    };

    const statusMap = {
      active: "active",
      suspended: "suspended",
      under_maintenance: "maintenance"
    };

    return {
      ...room,
      id: room.code,
      backendId: room.id,
      name: room.name || `Phòng ${room.code}`,
      floor: room.floor || "",
      status: statusMap[room.displayStatus] || "active",
      amenities: (room.equipmentCodes || [])
        .map(code => equipmentMap[code])
        .filter(Boolean),
      description: room.description ?? "",
      image: mapRoom(room).image,
      imageAlt: `Không gian ${room.name || room.code}`
    };
  }

  let selectedRoomId = null;
  let roomAction;

  async function loadRooms(background = false) {
    const requestId = ++roomLoadRequestId;

    try {
      const params = {
  page: currentRoomPage,
  pageSize: ROOM_PAGE_SIZE
};

  const keyword = $("#roomSearch").value.trim();
  const floor = $("#floorFilter").value;
  const status = $("#statusFilter").value;

  if (keyword) params.q = keyword;
  if (floor !== "all") params.floor = floor;

  if (status !== "all") {
    params.status = status === "maintenance"
      ? "under_maintenance"
      : status;
  }

  const response = await getAdminRooms(params);
  if (requestId !== roomLoadRequestId) return true;

      if (!response || !Array.isArray(response.items)) {
        throw new Error("Dữ liệu danh sách phòng không hợp lệ.");
      }

      if (background && editing()) return true;
      if (background && response.total === totalRoomCount &&
          JSON.stringify(response.summary) === JSON.stringify(roomSummary) &&
          JSON.stringify(response.items.map(normalizeRoom)) === JSON.stringify(rooms)) return true;
      totalRoomCount = response.total;
      roomSummary = response.summary || null;

      const totalPages = Math.max(
        1,
        Math.ceil(totalRoomCount / ROOM_PAGE_SIZE)
      );

      if (currentRoomPage > totalPages) {
        currentRoomPage = totalPages;
        return await loadRooms();
      }

      const previousSelectedRoomId = selectedRoomId;

      rooms = response.items.map(normalizeRoom);

      const selectedRoomStillExists = rooms.some(
        room => room.id === previousSelectedRoomId
      );

      selectedRoomId = selectedRoomStillExists
        ? previousSelectedRoomId
        : rooms[0]?.id ?? null;

      renderTable();
      return true;
    } catch (error) {
      if (requestId !== roomLoadRequestId) return true;
      if (background) throw error;
      console.error("Không thể tải danh sách phòng:", error);

      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="room-detail-empty">
            Không thể tải danh sách phòng. Vui lòng thử lại.
          </td>
        </tr>
      `;

      showRoomToast("Không thể tải danh sách phòng từ hệ thống.");
      return false;
    }
  }

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));

  function showRoomToast(message) {
    let toast = document.getElementById("roomSaveToast");

    if (!toast) {
      toast = document.createElement("div");
      toast.id = "roomSaveToast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      Object.assign(toast.style, {
        position: "fixed",
        pointerEvents: "none",
        right: "24px",
        bottom: "24px",
        zIndex: "9999",
        maxWidth: "min(420px, calc(100vw - 32px))",
        padding: "14px 18px",
        border: "1px solid #bfe7d0",
        borderRadius: "12px",
        color: "#17633f",
        background: "#effaf4",
        boxShadow: "0 10px 30px rgba(25, 70, 50, .14)",
        fontSize: "13px",
        fontWeight: "700",
        opacity: "0",
        transform: "translateY(8px)",
        transition: "opacity .18s ease, transform .18s ease"
      });
      document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.style.opacity = "1";
    toast.style.transform = "translateY(0)";
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
    }, 3000);
  }

  const statusText = { active: "Hoạt động", maintenance: "Đang bảo trì", suspended: "Tạm ngưng" };

  const equipmentMap = {
    whiteboard: "WHITEBOARD",
    screen: "DISPLAY_SCREEN",
    power: "POWER_OUTLET",
    "air-conditioning": "AIR_CONDITIONER",
    wifi: "WIFI"
  };

  function toBackendEquipmentCodes(amenities) {
    return amenities
      .map(item => equipmentMap[item])
      .filter(Boolean);
  }

  const amenityIconPaths = {
    whiteboard: "whiteboard.png",
    screen: "monitor.png",
    power: "power.png",
    "air-conditioning": "ac.png",
    wifi: "wifi.png"
  };

  function getIcon(file, className = "room-ui-icon", alt = "") {
    return `
      <img
        class="${className}"
        src="../../assets/images/icons/${file}"
        alt="${alt}"
      >
    `;
  }

  function renderRoomDeviceIcons(room) {
    return (room.amenities || [])
      .map(key => {
        const file = amenityIconPaths[key];
        if (!file) return "";

        return `
          <img
            class="room-device-icon"
            src="../../assets/images/icons/${file}"
            alt="${amenityLabels[key] || key}"
            title="${amenityLabels[key] || key}"
          >
        `;
      })
      .filter(Boolean)
      .join("");
  }

  function filteredRooms() {
    return rooms;
  }

  function renderStats() {
    if (!roomSummary) return;

    $("#totalCount").textContent = roomSummary.total;
    $("#activeCount").textContent = roomSummary.active;
    $("#maintenanceCount").textContent = roomSummary.underMaintenance;
    $("#suspendedCount").textContent = roomSummary.suspended;
  }

  function renderTable() {
    const list = filteredRooms();

    const totalPages = Math.max(
      1,
      Math.ceil(totalRoomCount / ROOM_PAGE_SIZE)
    );

    const startIndex = (currentRoomPage - 1) * ROOM_PAGE_SIZE;
    const endIndex = startIndex + list.length;

    tbody.innerHTML = list.map(room => `
      <tr class="${room.id === selectedRoomId ? "is-selected" : ""}" data-room-row="${escapeHTML(room.id)}">
        <td><strong class="room-code">${escapeHTML(room.id)}</strong></td>
        <td>${escapeHTML(room.name)}</td>
        <td>
          <span class="room-table-meta">
            ${getIcon("stairs.png")}
            ${escapeHTML(floorLabel(room.floor))}
          </span>
        </td>

        <td>
          <span class="room-table-meta">
            ${getIcon("users.png")}
            ${room.capacity} người
          </span>
        </td>

        <td>
          <div class="room-device-icons">
            ${renderRoomDeviceIcons(room)}
          </div>
        </td>
        <td><span class="status-pill ${room.status}">${statusText[room.status] || "Hoạt động"}</span></td>
        <td>
          <div class="row-actions">
            <button class="detail-row-button"
                    type="button"
                    data-room-detail="${escapeHTML(room.id)}">
              ${getIcon("search.png")}
              <span>Chi tiết</span>
            </button>
            <button class="more-row-button" type="button" data-room-edit="${escapeHTML(room.id)}" aria-label="Chỉnh sửa ${escapeHTML(room.id)}">···</button>
          </div>
        </td>
      </tr>`).join("");

    $("#roomResult").textContent = totalRoomCount
      ? `Hiển thị ${startIndex + 1} – ${endIndex} trong ${totalRoomCount} phòng`
      : "Không có phòng phù hợp";

    $("#roomPage").textContent = `${currentRoomPage} / ${totalPages}`;
    $("#prevRoomPage").disabled = currentRoomPage <= 1;
    $("#nextRoomPage").disabled = currentRoomPage >= totalPages;

    renderStats();
    renderDetail();
  }

  function renderDetail() {
    const room = rooms.find(item => item.id === selectedRoomId);
    const panel = $("#roomDetailContent");
    if (!room) {
      $("#detailRoomCode").textContent = "";
      panel.innerHTML = '<div class="room-detail-empty">Chọn một phòng để xem thông tin chi tiết.</div>';
      return;
    }
    $("#detailRoomCode").textContent = room.id;
    const amenities = (room.amenities || []).map(item => {
      const imageFile = amenityIconPaths[item];
      if (!imageFile) return "";
      const label = amenityLabels[item] || item;
      return `
        <div class="amenity-card">
          <img src="../../assets/images/icons/${imageFile}" alt="${escapeHTML(label)}" loading="lazy">
          <span>${escapeHTML(label)}</span>
        </div>
      `;
    }).filter(Boolean).join("");
    const actionLabel = room.status === "suspended" ? "Khôi phục hoạt động" : "Tạm ngưng";
    const actionIcon = room.status === "suspended"
      ? `<span class="room-action-play">▶</span>`
      : getIcon("stat-suspended.png", "room-action-icon", "Tạm ngưng");
    const actionClass = room.status === "suspended" ? "toggle-room-button" : "toggle-room-button";
    const guidance = room.status === "suspended"
      ? "Phòng đang tạm ngưng. Khôi phục phòng để sinh viên có thể tìm kiếm và gửi yêu cầu đặt phòng."
      : room.status === "maintenance"
        ? "Phòng đang bảo trì. Cập nhật trạng thái tại màn hình Khả dụng & bảo trì khi công việc hoàn tất."
        : "Sinh viên có thể đặt phòng khi phòng đang hoạt động và không có lịch đặt hoặc bảo trì trùng thời gian.";
    panel.innerHTML = `
      <div class="room-detail-top">
        <img class="room-detail-image" src="${escapeHTML(room.image)}" alt="${escapeHTML(room.imageAlt || room.name)}" onerror="this.style.visibility='hidden'">
        <div>
          <p class="room-detail-name">${escapeHTML(room.name)}</p>
          <div class="room-detail-meta">
            <span>
              ${getIcon("stairs.png")}
              ${escapeHTML(floorLabel(room.floor))}
            </span>

            <span>
              ${getIcon("users.png")}
              Sức chứa: <b>${room.capacity} người</b>
            </span>

            <span>
              ${getIcon("building.png")}
              Mã phòng: <b>${escapeHTML(room.id)}</b>
            </span>

            <span>
              <b class="status-pill ${room.status}">
                ${statusText[room.status] || "Hoạt động"}
              </b>
            </span>
          </div>
        </div>
      </div>
      <section class="detail-section">
        <h3>Thiết bị</h3>
        <div class="amenity-list">
          ${amenities || '<p class="amenity-empty">Chưa có thông tin thiết bị.</p>'}
        </div>
      </section>
      <section class="detail-section description-section">
        <h3>Mô tả</h3>
        <p class="room-description">${escapeHTML(room.description || "Chưa có mô tả.")}</p>
      </section>
      <div class="room-guidance"><strong>${room.status === "suspended" ? "Khôi phục hoạt động (Resume)" : room.status === "maintenance" ? "Trạng thái bảo trì" : "Khả dụng của phòng"}</strong>${guidance}</div>
        
        <div class="room-detail-actions">
            <button class="edit-room-button"
                    type="button"
                    id="editSelectedRoom">
                <span>Chỉnh sửa</span>
            </button>

            <button class="${actionClass}"
                    type="button"
                    id="toggleSelectedRoom">
                ${actionIcon}
                <span>${actionLabel}</span>
            </button>
        </div>`; 
    $("#editSelectedRoom").addEventListener("click", () => openRoomForm(room));
    $("#toggleSelectedRoom").addEventListener("click", () => openStatusConfirm(room));
  }

  function selectRoom(id) {
    selectedRoomId = id;
    renderTable();
  }

  function openRoomForm(room = null) {
    $("#roomForm").reset();
    $("#roomFormError").textContent = "";
    $("#roomFormTitle").textContent = room ? "Chỉnh sửa phòng" : "Thêm phòng mới";
    $("#formRoomId").value = room?.backendId || "";
    $("#formRoomCode").value = room?.code || "";
    $("#formRoomCode").disabled = Boolean(room);
    $("#formRoomName").value = room?.name || "";
    $("#formFloor").value = room ? room.floor : "Tầng 1";
    $("#formDescription").value = room?.description ?? "";
    $("#formCapacity").value = room?.capacity || 6; 
    document.querySelectorAll(".amenity-field input").forEach(input => {
      input.checked = Boolean(room?.amenities?.includes(input.value));
    });
    $("#roomFormDialog").showModal();
  }

  async function saveRoom(event) {
    event.preventDefault();
    const id = $("#formRoomId").value;
    const code = $("#formRoomCode").value.trim().toUpperCase();
    const name = $("#formRoomName").value.trim();
    const capacity = Number($("#formCapacity").value);
    const amenities = [...document.querySelectorAll(".amenity-field input:checked")]
      .map(input => input.value);

    const equipmentCodes = toBackendEquipmentCodes(amenities);
    if (!code || !name || !Number.isInteger(capacity) || capacity < 1) {
      $("#roomFormError").textContent = "Vui lòng nhập đầy đủ thông tin hợp lệ.";
      return;
    }
    if (!id && rooms.some(room => room.id.toLowerCase() === code.toLowerCase())) {
      $("#roomFormError").textContent = "Mã phòng đã tồn tại. Vui lòng chọn mã khác.";
      return;
    }
    const payload = {
      code,
      name,
      floor: $("#formFloor").value || null,
      description: $("#formDescription").value.trim() || null,
      capacity,
      equipmentCodes
    };
    try {
      if (id) {
        await updateRoom(id, payload);
      } else {
        await createRoom(payload);
        currentRoomPage = 1;
      }

      const loaded = await loadRooms();

      if (!loaded) {
        $("#roomFormError").textContent =
          "Thông tin đã được lưu, nhưng không thể tải lại danh sách phòng. Vui lòng tải lại trang.";
        return;
      }

      $("#roomFormDialog").close();

      showRoomToast(
        id
          ? "Cập nhật thông tin phòng thành công."
          : "Thêm phòng mới thành công."
      );
    } catch (error) {
      console.error("Không thể lưu thông tin phòng:", error);

      $("#roomFormError").textContent =
        error.message || "Không thể lưu phòng. Vui lòng thử lại.";
    }
  }

  function openStatusConfirm(room) {
    const resume = room.status === "suspended";
    roomAction = { id: room.backendId, state: resume ? "active" : "suspended" };
    $("#roomActionStatus").textContent = "";
    $("#roomActionIcon").innerHTML = getIcon(
        resume ? "approved.png" : "stat-suspended-gray.png",
        "confirm-room-icon",
        resume ? "Khôi phục hoạt động" : "Tạm ngưng"
    );
    const confirmIconImage = $("#roomActionIcon img");
    if (confirmIconImage) {
      confirmIconImage.style.width = "24px";
      confirmIconImage.style.height = "24px";
      confirmIconImage.style.objectFit = "contain";
    }
    $("#roomActionTitle").textContent = resume ? "Khôi phục phòng?" : "Tạm ngưng phòng?";
    $("#roomActionMessage").textContent = resume
      ? `Bạn có chắc chắn muốn khôi phục ${room.name}? Phòng sẽ được hiển thị để sinh viên có thể đặt.`
      : `Bạn có chắc chắn muốn tạm ngưng ${room.name}? Phòng ngừng nhận yêu cầu mới và không thể duyệt yêu cầu đang chờ. Lịch đã duyệt và bảo trì vẫn được giữ.`;
    $("#confirmRoomAction").textContent = resume ? "Xác nhận khôi phục" : "Xác nhận tạm ngưng";
    $("#roomActionDialog").showModal();
  }

  const actionDialog = $("#roomActionDialog");
  const actionConfirm = $("#confirmRoomAction");
  const actionCancel = $("#cancelRoomAction");
  const actionStatus = $("#roomActionStatus");

  actionConfirm.addEventListener("click", async () => {
    if (!roomAction || actionConfirm.disabled) return;
    const { id, state } = roomAction;
    actionConfirm.disabled = actionCancel.disabled = true;
    actionStatus.textContent = "Đang cập nhật trạng thái phòng…";
    try {
      const result = await (state === "suspended" ? suspendRoom(id) : resumeRoom(id));
      if (result?.id !== id || result.state !== state) {
        throw new Error("Phản hồi trạng thái không hợp lệ. Hãy kiểm tra lại danh sách phòng.");
      }
      actionDialog.close();
      const loaded = await loadRooms();
      const counts = result.retained;
      const message = state === "active" ? "Đã khôi phục hoạt động." : counts
        ? "Đã tạm ngưng. Giữ nguyên " + counts.pending + " yêu cầu chờ và " + counts.approved + " lịch đã duyệt."
        : "Đã tạm ngưng phòng.";
      showRoomToast(loaded ? message : message + " Chưa tải lại được danh sách phòng.");
    } catch (error) {
      if (error.code === "STALE_STATE" || error.code === "REQUEST_TIMEOUT") {
        actionDialog.close();
        await loadRooms();
        showRoomToast(error.message + " Hãy kiểm tra trạng thái hiện tại.");
      } else {
        actionStatus.textContent = (error.message || "Không thể cập nhật trạng thái phòng.") +
          (error.requestId ? " Mã yêu cầu " + error.requestId + "." : "");
      }
    } finally {
      actionConfirm.disabled = actionCancel.disabled = false;
    }
  });
  actionDialog.addEventListener("cancel", event => {
    if (actionConfirm.disabled) event.preventDefault();
  });
  actionCancel.addEventListener("click", () => actionDialog.close());
  $("#roomForm").addEventListener("submit", saveRoom);
  document.querySelectorAll("[data-close-dialog]").forEach(button => button.addEventListener("click", () => $("#roomFormDialog").close()));
  $("#addRoomButton").addEventListener("click", () => openRoomForm());
  let roomSearchTimer;

  $("#roomSearch").addEventListener("input", () => {
    currentRoomPage = 1;

    clearTimeout(roomSearchTimer);

    roomSearchTimer = setTimeout(() => {
      loadRooms();
    }, 300);
  });

  $("#floorFilter").addEventListener("change", () => {
    currentRoomPage = 1;
    loadRooms();
  });

  $("#statusFilter").addEventListener("change", () => {
    currentRoomPage = 1;
    loadRooms();
  });

  $("#prevRoomPage").addEventListener("click", async () => {
    if (currentRoomPage > 1) {
      currentRoomPage--;
      await loadRooms();
    }
  });

  $("#nextRoomPage").addEventListener("click", async () => {
    const totalPages = Math.max(
      1,
      Math.ceil(totalRoomCount / ROOM_PAGE_SIZE)
    );

    if (currentRoomPage < totalPages) {
      currentRoomPage++;
      await loadRooms();
    }
  });
  tbody.addEventListener("click", event => {
    const detail = event.target.closest("[data-room-detail]");
    const edit = event.target.closest("[data-room-edit]");
    const row = event.target.closest("[data-room-row]");
    if (detail) selectRoom(detail.dataset.roomDetail);
    else if (edit) openRoomForm(rooms.find(room => room.id === edit.dataset.roomEdit));
    else if (row) selectRoom(row.dataset.roomRow);
  });
  $("#closeRoomDetail").addEventListener("click", () => {
    selectedRoomId = null;
    renderTable();
  });  

  loadRooms();
  watchUpdates(() => loadRooms(true), 15000);
})();
