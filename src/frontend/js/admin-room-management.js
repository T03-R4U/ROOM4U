import { mockRooms, amenityLabels } from "./mock-data.js";
import { getRoomsWithStatus, saveMockRoomStatus, saveMockRoom } from "./room-store.js";

(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const tbody = $("#roomTableBody");
  if (!tbody) return;

  const rooms = getRoomsWithStatus(mockRooms).map((room, index) => ({
    ...room,
    name: room.name || `Phòng ${room.id}`,
    status: room.status || "active",
    description: room.description || "Phòng học nhóm phục vụ làm việc nhóm, thảo luận và thuyết trình quy mô nhỏ.",
    image: room.image || `../../assets/images/rooms/room-r0${index + 1}.jpg`
  }));
  let selectedRoomId = rooms[0]?.id ?? null;
  let actionRoomId = null;
  let actionNextStatus = null;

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
    const keyword = $("#roomSearch").value.trim().toLocaleLowerCase("vi");
    const floor = $("#floorFilter").value;
    const status = $("#statusFilter").value;
    return rooms.filter(room => {
      const matchesKeyword = !keyword || `${room.id} ${room.name}`.toLocaleLowerCase("vi").includes(keyword);
      return matchesKeyword && (floor === "all" || String(room.floor) === floor) && (status === "all" || room.status === status);
    });
  }

  function renderStats() {
    $("#totalCount").textContent = rooms.length;
    $("#activeCount").textContent = rooms.filter(r => r.status === "active").length;
    $("#maintenanceCount").textContent = rooms.filter(r => r.status === "maintenance").length;
    $("#suspendedCount").textContent = rooms.filter(r => r.status === "suspended").length;
  }

  function renderTable() {
    const list = filteredRooms();
    tbody.innerHTML = list.map(room => `
      <tr class="${room.id === selectedRoomId ? "is-selected" : ""}" data-room-row="${escapeHTML(room.id)}">
        <td><strong class="room-code">${escapeHTML(room.id)}</strong></td>
        <td>${escapeHTML(room.name)}</td>
        <td>
          <span class="room-table-meta">
            ${getIcon("stairs.png")}
            Tầng ${room.floor}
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

    $("#roomResult").textContent = list.length ? `Hiển thị 1 – ${list.length} trong ${rooms.length} phòng` : "Không có phòng phù hợp";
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
              Tầng ${room.floor}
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
        <p class="room-description">${escapeHTML(room.description)}</p>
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
    $("#formRoomId").value = room?.id || "";
    $("#formRoomCode").value = room?.id || "";
    $("#formRoomCode").disabled = Boolean(room);
    $("#formRoomName").value = room?.name || "";
    $("#formFloor").value = String(room?.floor || 1);
    $("#formCapacity").value = room?.capacity || 6;
    $("#formStatus").value = room?.status || "active";
    document.querySelectorAll(".amenity-field input").forEach(input => {
      input.checked = Boolean(room?.amenities?.includes(input.value));
    });
    $("#roomFormDialog").showModal();
  }

  function saveRoom(event) {
    event.preventDefault();
    const id = $("#formRoomId").value;
    const code = $("#formRoomCode").value.trim().toUpperCase();
    const name = $("#formRoomName").value.trim();
    const capacity = Number($("#formCapacity").value);
    const amenities = [...document.querySelectorAll(".amenity-field input:checked")].map(input => input.value);
    if (!code || !name || !Number.isInteger(capacity) || capacity < 1) {
      $("#roomFormError").textContent = "Vui lòng nhập đầy đủ thông tin hợp lệ.";
      return;
    }
    if (!id && rooms.some(room => room.id.toLowerCase() === code.toLowerCase())) {
      $("#roomFormError").textContent = "Mã phòng đã tồn tại. Vui lòng chọn mã khác.";
      return;
    }
    const payload = {
      id: id || code, name, floor: Number($("#formFloor").value), capacity, amenities,
      status: $("#formStatus").value,
      image: id ? rooms.find(r => r.id === id)?.image : "../../assets/images/rooms/room-r01.jpg",
      imageAlt: `Không gian ${name}`,
      description: id ? (rooms.find(r => r.id === id)?.description || "Phòng học nhóm phục vụ làm việc nhóm, thảo luận và thuyết trình quy mô nhỏ.") : "Phòng học nhóm mới được thêm vào hệ thống."
    };
    try {
      // Lưu cả phòng mới và thông tin chỉnh sửa để Student đọc được cùng nguồn dữ liệu.
      saveMockRoom(payload);

      if (id) {
        const index = rooms.findIndex(room => room.id === id);
        rooms[index] = { ...rooms[index], ...payload };
      } else {
        rooms.push(payload);
        selectedRoomId = payload.id;
      }

      $("#roomFormDialog").close();
      renderTable();
      showRoomToast(id ? "Cập nhật thông tin phòng thành công." : "Thêm phòng mới thành công.");
    } catch (error) {
      console.error("Không thể lưu thông tin phòng:", error);
      $("#roomFormError").textContent = "Không thể lưu phòng. Vui lòng thử lại.";
    }
  }

  function openStatusConfirm(room) {
    actionRoomId = room.id;
    actionNextStatus = room.status === "suspended" ? "active" : "suspended";
    const resume = actionNextStatus === "active";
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
      : `Bạn có chắc chắn muốn tạm ngưng ${room.name}? Phòng sẽ không còn khả dụng cho yêu cầu đặt mới.`;
    $("#confirmRoomAction").textContent = resume ? "Xác nhận khôi phục" : "Xác nhận tạm ngưng";
    $("#roomActionDialog").showModal();
  }

  $("#confirmRoomAction").addEventListener("click", () => {
    const room = rooms.find(item => item.id === actionRoomId);

    if (room && actionNextStatus) {
      try {
        saveMockRoomStatus(room.id, actionNextStatus);
        room.status = actionNextStatus;
      } catch (error) {
        console.error("Không thể lưu trạng thái phòng:", error);
        alert("Không thể cập nhật trạng thái phòng. Vui lòng thử lại.");
        return;
      }
    }

    $("#roomActionDialog").close();
    renderTable();
  });
  $("#cancelRoomAction").addEventListener("click", () => $("#roomActionDialog").close());
  $("#roomForm").addEventListener("submit", saveRoom);
  document.querySelectorAll("[data-close-dialog]").forEach(button => button.addEventListener("click", () => $("#roomFormDialog").close()));
  $("#addRoomButton").addEventListener("click", () => openRoomForm());
  $("#roomSearch").addEventListener("input", renderTable);
  $("#floorFilter").addEventListener("change", renderTable);
  $("#statusFilter").addEventListener("change", renderTable);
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

  $("#logoutButton").addEventListener("click", () => $("#logoutDialog").showModal());
  $("#cancelLogout").addEventListener("click", () => $("#logoutDialog").close());
  $("#confirmLogout").addEventListener("click", () => {
    $("#logoutDialog").close();
    window.location.href = "../../index.html";
  });

  renderTable();
})();
