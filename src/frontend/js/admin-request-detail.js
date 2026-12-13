import { mockAdminRequests, mockRooms } from "./mock-data.js";

(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(window.location.search);
  const requestId = params.get("id") || mockAdminRequests[0]?.id;
  const request = mockAdminRequests.find(item => item.id === requestId) || mockAdminRequests[0];
  if (!request) return;

  const safe = value => String(value ?? "—").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const set = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  };
  const statusText = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã từ chối", cancelled: "Đã hủy" };
  const room = mockRooms.find(item => item.id === request.roomId || item.id === `R${String(request.roomId).slice(-2)}`) || mockRooms[1];
  const weekday = new Date(`${request.date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long" });
  const usageTime = `${request.dateLabel} (${weekday}) ${request.start} – ${request.end}`;
  const duration = Math.round((toMinutes(request.end) - toMinutes(request.start)));
  const readableTime = `${request.dateLabel}, ${request.start} – ${request.end} (${duration} phút)`;

  function toMinutes(time) {
    const [hour, minute] = String(time).split(":").map(Number);
    return hour * 60 + minute;
  }
  function sameRoom(a, b) {
    return String(a.roomId) === String(b.roomId);
  }
  function findConflict() {
    return mockAdminRequests.find(item =>
      item.id !== request.id &&
      item.status === "approved" &&
      item.date === request.date &&
      sameRoom(item, request) &&
      toMinutes(item.start) < toMinutes(request.end) &&
      toMinutes(item.end) > toMinutes(request.start)
    );
  }

  set("requestCode", request.id);
  set("submittedAt", request.sender);
  set("usageTime", usageTime);
  set("participants", `${request.participants} người`);
  set("purpose", request.purpose);
  set("requestNote", request.note || "Không có");
  set("studentName", request.student);
  set("studentId", "Chưa có dữ liệu");
  set("studentEmail", request.email);
  set("studentPhone", "Chưa có dữ liệu");
  set("roomName", request.roomName);
  set("roomFloor", `Tầng ${room.floor}`);
  set("roomCapacity", `Sức chứa: ${room.capacity} người`);
  const amenityNames = { whiteboard: "Bảng trắng", screen: "Màn hình", power: "Ổ cắm điện", "air-conditioning": "Điều hòa" };
  set("roomAmenities", `Trang bị: ${room.amenities.map(key => amenityNames[key] || key).join(", ")}`);
  set("scheduleDate", request.dateLabel);
  const photo = $("#roomPhoto");
  if (photo) { photo.src = room.image; photo.alt = room.imageAlt; }

  function renderStatus() {
    const status = $("#requestStatus");
    if (!status) return;
    const iconName = { pending: "pending", approved: "approved", rejected: "rejected", cancelled: "icon-cancelled" }[request.status];
    status.className = `detail-status ${request.status}`;
    status.innerHTML = `<img src="../../assets/images/icons/${iconName}.png" alt=""> ${statusText[request.status]}`;
  }

  function renderTimeline() {
    const timeline = $("#requestTimeline");
    if (!timeline) return;
    const items = [`<li><strong>Đã gửi yêu cầu <time>${safe(request.sender)}</time></strong><p>Sinh viên đã gửi yêu cầu đặt phòng.</p></li>`];
    if (request.status === "pending") {
      items.push("<li><strong>Chờ duyệt</strong><p>Yêu cầu đang chờ quản trị viên xem xét và xử lý.</p></li>");
    } else if (request.status === "approved") {
      items.push(`<li class="timeline-approved"><strong>Đã duyệt <time>Vừa xong</time></strong><p>Quản trị viên đã xác nhận duyệt yêu cầu đặt phòng.</p></li>`);
    } else if (request.status === "rejected") {
      items.push(`<li class="timeline-rejected"><strong>Đã từ chối <time>Vừa xong</time></strong><p>Lý do: ${safe(request.rejectionReason || "Không có")}</p></li>`);
    } else {
      items.push(`<li><strong>${statusText[request.status]}</strong><p>Yêu cầu đã được cập nhật trạng thái.</p></li>`);
    }
    timeline.innerHTML = items.join("");
  }

  function renderProcessPanel() {
    const panel = $("#processPanel");
    if (!panel || request.status === "pending") return;
    const rejected = request.status === "rejected";
    panel.innerHTML = `<h2><img src="../../assets/images/icons/${rejected ? "rejected" : "approved"}.png" alt="">Thông tin xử lý</h2>
      <div class="process-feedback ${rejected ? "error" : ""}"><strong>Yêu cầu đã được ${rejected ? "từ chối" : "duyệt"}.</strong>
      ${rejected ? `Lý do: ${safe(request.rejectionReason || "Không có")}` : "Không thể thay đổi trạng thái này tại màn hình chi tiết."}</div>`;
  }

  renderStatus();
  renderTimeline();

  const startHour = toMinutes(request.start) / 60;
  const endHour = toMinutes(request.end) / 60;
  const startPercent = Math.max(0, Math.min(100, (startHour - 7) / 11 * 100));
  const widthPercent = Math.max(1, Math.min(100 - startPercent, (endHour - startHour) / 11 * 100));
  if ($("#currentBooking")) {
    $("#currentBooking").style.left = `${startPercent}%`;
    $("#currentBooking").style.width = `${widthPercent}%`;
  }
  if ($("#bookingLabel")) {
    $("#bookingLabel").style.marginLeft = `${Math.min(startPercent, 80)}%`;
    $("#bookingLabel").innerHTML = `<strong>${safe(request.start)} – ${safe(request.end)}</strong>Yêu cầu hiện tại (${safe(request.id)})`;
  }
  if ($("#scheduleHours")) $("#scheduleHours").innerHTML = Array.from({ length: 12 }, (_, i) => `<span>${String(i + 7).padStart(2, "0")}:00</span>`).join("");
  renderProcessPanel();

  // Approval confirmation and result flow.
  const approvalDialog = $("#approvalDialog");
  const fillCommonSummary = prefix => {
    set(`${prefix}Room`, request.roomName);
    set(`${prefix}Time`, readableTime);
    set(`${prefix}Participants`, `${request.participants} người`);
  };
  $("#approveRequest")?.addEventListener("click", () => {
    if (request.status !== "pending" || !approvalDialog) return;
    set("approvalRequestCode", request.id);
    fillCommonSummary("approval");
    set("approvalPurpose", request.purpose);
    approvalDialog.showModal();
  });
  const closeApprovalDialog = () => { if (approvalDialog?.open) approvalDialog.close(); };
  $("#closeApprovalDialog")?.addEventListener("click", closeApprovalDialog);
  $("#cancelApproval")?.addEventListener("click", closeApprovalDialog);
  approvalDialog?.addEventListener("click", event => {
    if (event.target === approvalDialog) closeApprovalDialog();
  });

  const conflictDialog = $("#conflictDialog");
  $("#confirmApproval")?.addEventListener("click", () => {
    if (request.status !== "pending") return;
    const conflict = findConflict();
    closeApprovalDialog();
    if (conflict) {
      set("conflictRequestedTime", `${request.start} – ${request.end} ngày ${request.dateLabel}`);
      set("conflictBookingCode", conflict.id);
      set("conflictParticipants", `${conflict.participants} người`);
      set("conflictBookingTime", `${conflict.start} – ${conflict.end}, ${conflict.dateLabel}`);
      set("conflictPurpose", conflict.purpose);
      conflictDialog?.showModal();
      return;
    }
    request.status = "approved";
    renderStatus();
    renderTimeline();
    renderProcessPanel();
    set("approvedRequestCode", request.id);
    fillCommonSummary("successApproval");
    $("#approvalSuccessDialog")?.showModal();
  });

  // Rejection modal with mandatory reason and 250-character limit.
  const rejectDialog = $("#rejectDialog");
  const reason = $("#rejectReason");
  const reasonError = $("#reasonError");
  const reasonCount = $("#reasonCount");
  $("#toggleReject")?.addEventListener("click", () => {
    if (request.status !== "pending" || !rejectDialog) return;
    set("rejectRequestCode", request.id);
    fillCommonSummary("reject");
    reason.value = "";
    reasonCount.textContent = "0";
    reasonError.textContent = "";
    rejectDialog.showModal();
    reason.focus();
  });
  const closeRejectDialog = () => { if (rejectDialog?.open) rejectDialog.close(); };
  $("#closeRejectDialog")?.addEventListener("click", closeRejectDialog);
  $("#cancelReject")?.addEventListener("click", closeRejectDialog);
  rejectDialog?.addEventListener("click", event => {
    if (event.target === rejectDialog) closeRejectDialog();
  });
  reason?.addEventListener("input", () => {
    reasonCount.textContent = reason.value.length;
    reasonError.textContent = "";
  });
  $("#confirmReject")?.addEventListener("click", () => {
    const rejectionReason = reason?.value.trim() || "";
    if (!rejectionReason) {
      reasonError.textContent = "Vui lòng nhập lý do từ chối.";
      reason?.focus();
      return;
    }
    if (request.status !== "pending") return;
    request.status = "rejected";
    request.rejectionReason = rejectionReason;
    closeRejectDialog();
    renderStatus();
    renderTimeline();
    renderProcessPanel();
    set("rejectedRequestCode", request.id);
    fillCommonSummary("successReject");
    set("successRejectReason", rejectionReason);
    $("#rejectionSuccessDialog")?.showModal();
  });

  $("#closeConflict")?.addEventListener("click", () => conflictDialog?.close());
  $("#viewRoomSchedule")?.addEventListener("click", () => {
    conflictDialog?.close();
    $("#scheduleTrack")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  document.querySelectorAll("[data-close-result]").forEach(button => {
    button.addEventListener("click", () => document.getElementById(button.dataset.closeResult)?.close());
  });
  document.querySelectorAll("[data-return-list]").forEach(button => {
    button.addEventListener("click", () => { window.location.href = "request-management.html"; });
  });
  [$("#approvalSuccessDialog"), $("#rejectionSuccessDialog"), conflictDialog].forEach(dialog => {
    dialog?.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  });

  $("[data-logout]")?.addEventListener("click", () => $("#logoutDialog")?.showModal());
  $("#cancelLogout")?.addEventListener("click", () => $("#logoutDialog")?.close());
  $("#confirmLogout")?.addEventListener("click", () => { window.location.href = "../../index.html"; });
})();
