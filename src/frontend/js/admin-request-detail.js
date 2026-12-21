import { floorLabel, canCancel, minutesOnDay } from "./booking-utils.js";
import {
  getRequestDetail,
  getRoomDetail,
  getRoomSchedule,
  approveRequest,
  cancelRequest,
  rejectRequest
} from "./api.js";

(async () => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(window.location.search);
  const requestId = params.get("id"); 

  let request = null;
  let room = null;
  let history = [];

  if (!requestId) {
    alert("Không tìm thấy mã yêu cầu.");
    window.location.href = "request-management.html";
    return;
  }

  try {
    request = await getRequestDetail(requestId);
    room = await getRoomDetail(request.roomId);
    history = request.history || [];

    request = normalizeRequest(request);
  } catch (error) {
    console.error("Không thể tải chi tiết yêu cầu:", error);
    alert(error.message || "Không thể tải thông tin yêu cầu.");
    window.location.href = "request-management.html";
    return;
  } 

    function normalizeRequest(data) {
      const startAt = new Date(data.startAt);
      const endAt = new Date(data.endAt);

      const purposeLabels = {
        GROUP_STUDY: "Học nhóm",
        PROJECT_DISCUSSION: "Thảo luận đồ án",
        ASSIGNMENT_WORK: "Làm bài tập",
        ACADEMIC_RESEARCH: "Nghiên cứu học tập",
        OTHER: "Hoạt động học tập khác"
      };

      const formatTime = date =>
        date.toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "Asia/Ho_Chi_Minh"
        });

      return {
        ...data,
        status: String(data.status || "").toLowerCase(),
        date: startAt.toLocaleDateString("en-CA", {
          timeZone: "Asia/Ho_Chi_Minh"
        }),
        dateLabel: startAt.toLocaleDateString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          timeZone: "Asia/Ho_Chi_Minh"
        }),
        start: formatTime(startAt),
        end: formatTime(endAt),
        participants: data.groupSize,
        sender: new Date(data.createdAt).toLocaleString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Ho_Chi_Minh"
        }),
        student: data.requester?.fullName || "—",
        email: data.requester?.email || "—",
        studentCode: data.requester?.studentCode || "—",
        phone: data.requester?.phone || "—",
        purpose: purposeLabels[data.purpose] || data.purpose,
      };
    }

  const safe = value => String(value ?? "—").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));
  const set = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  };
  const statusText = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Đã từ chối", cancelled: "Đã hủy" };
   
  const weekday = new Date(`${request.date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long" });
  const usageTime = `${request.dateLabel} (${weekday}) ${request.start} – ${request.end}`;
  const duration = Math.round((toMinutes(request.end) - toMinutes(request.start)));
  const readableTime = `${request.dateLabel}, ${request.start} – ${request.end} (${duration} phút)`;

  function toMinutes(time) {
    const [hour, minute] = String(time).split(":").map(Number);
    return hour * 60 + minute;
  }

   

  set("requestCode", request.id);
  set("submittedAt", request.sender);
  set("usageTime", usageTime);
  set("participants", `${request.participants} người`);
  set("purpose", request.purpose);
  set("requestNote", request.note || "Không có");
  set("studentName", request.student);
  set("studentId", request.studentCode || "—");
  set("studentPhone", request.phone || "—");
  set("studentEmail", request.email); 
  set("roomName", room.name || request.roomName);
  set("roomFloor", floorLabel(room.floor));
  set("roomCapacity", `Sức chứa: ${room.capacity ?? "—"} người`);
  set("roomAmenities", `Trang bị: ${room.equipmentDescription || "Chưa cập nhật"}`);
  set("scheduleDate", request.dateLabel);

  const photo = $("#roomPhoto");

  if (photo) {
    const roomCode = room.code || request.roomCode || "";

    photo.src = roomCode
      ? `../../assets/images/rooms/room-${roomCode.toLowerCase()}.jpg`
      : "../../assets/images/rooms/room-banner.png";

    photo.onerror = () => {
      photo.onerror = null;
      photo.src = "../../assets/images/rooms/room-banner.png";
    };
  }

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

    const statusLabels = {
      pending: "Chờ duyệt",
      approved: "Đã duyệt",
      rejected: "Đã từ chối",
      cancelled: "Đã hủy"
    };

    const events = [...history].sort(
      (a, b) => new Date(a.occurredAt) - new Date(b.occurredAt)
    );

    if (!events.length) {
      timeline.innerHTML = `
        <li>
          <strong>Đã gửi yêu cầu</strong>
          <p>Chưa có thông tin lịch sử xử lý.</p>
        </li>
      `;
      return;
    }

    timeline.innerHTML = events.map(event => {
      const status = String(event.newStatus || "").toLowerCase();
      const label = statusLabels[status] || status;
      const time = event.occurredAt
        ? new Date(event.occurredAt).toLocaleString("vi-VN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Ho_Chi_Minh"
          })
        : "—";

      const reason = event.reason
        ? `<p>Lý do: ${safe(event.reason)}</p>`
        : "";

      return `
        <li class="timeline-${status}">
          <strong>${safe(label)} <time>${safe(time)}</time></strong>
          ${reason}
        </li>
      `;
    }).join("");
  }

  function renderProcessPanel() {
    const panel = $("#processPanel");
    panel.hidden = false;
    if (request.status === "pending") return;
    const message = document.createElement("p");
    message.className = "process-feedback";
    message.textContent = statusText[request.status];
    panel.replaceChildren(message);
    if (canCancel(request.status, request.startAt, "Administrator")) {
      const button = document.createElement("button");
      button.id = "cancelBooking";
      button.type = "button";
      button.className = "btn-danger";
      button.textContent = "Hủy lịch đặt phòng";
      button.addEventListener("click", () => {
        $("#cancelBookingForm").reset();
        set("cancelBookingError", "");
        set("cancelBookingInfo", room.name + " · " + readableTime);
        $("#cancelBookingDialog").showModal();
      });
      panel.append(button);
    }
  }

  async function refreshRequest() {
    const updated = await getRequestDetail(request.id);
    history = updated.history || [];
    request = normalizeRequest(updated);
    renderStatus();
    renderTimeline();
    renderProcessPanel();
    await renderRoomSchedule();
  }

  async function refreshIfStale(error) {
    if (error.code !== "STALE_STATE") return false;
    $("#rejectDialog").close();
    $("#cancelBookingDialog").close();
    try {
      await refreshRequest();
      alert("Yêu cầu đã thay đổi. Trạng thái hiện tại: " + statusText[request.status]);
    } catch {
      location.reload();
    }
    return true;
  }

  $("#keepBooking").addEventListener("click", () => $("#cancelBookingDialog").close());
  $("#cancelBookingReason").addEventListener("input", () => set("cancelBookingError", ""));

  $("#cancelBookingForm").addEventListener("submit", async event => {
    event.preventDefault();
    const reason = $("#cancelBookingReason").value.trim();
    if (!reason || reason.length > 250) {
      set("cancelBookingError", "Nhập lý do hủy từ 1 đến 250 ký tự.");
      return;
    }
    const confirm = $("#confirmCancelBooking");
    confirm.disabled = true;
    try {
      await cancelRequest(request.id, reason);
      $("#cancelBookingDialog").close();
      await refreshRequest();
    } catch (error) {
      if (await refreshIfStale(error)) return;
      if ($("#cancelBookingDialog").open) set("cancelBookingError", error.message);
      else location.reload();
    } finally {
      confirm.disabled = false;
    }
  });

  renderStatus();
  renderTimeline();

    async function renderRoomSchedule() {
      const track = $("#scheduleTrack");
      const labels = $("#bookingLabel");

      if (!track || !labels) return;

      const DAY_START = 8 * 60;
      const DAY_END = 20 * 60;
      const TOTAL_MINUTES = DAY_END - DAY_START;

      track.replaceChildren();
      labels.replaceChildren();

      try {
        const response = await getRoomSchedule(request.roomId, request.date);

        if (!response || !Array.isArray(response.intervals)) {
          throw new Error("Dữ liệu lịch phòng không hợp lệ.");
        }

        const getMinutes = value =>
          Math.max(DAY_START, Math.min(DAY_END, minutesOnDay(value, request.date)));

        const formatTime = value => {
          const minutes = getMinutes(value);
          return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
        };

        
        const events = response.intervals.map(item => {
          const isMaintenance = item.type === "maintenance_block";

          return {
            id: isMaintenance ? "Bảo trì" : "Đã duyệt",
            start: formatTime(item.startAt),
            end: formatTime(item.endAt),
            status: isMaintenance ? "maintenance" : "approved"
          };
        });


        // Hiển thị thêm yêu cầu hiện tại nếu đang chờ duyệt.
        if (request.status === "pending") {
          events.push({
            id: request.id,
            start: request.start,
            end: request.end,
            status: "current"
          });
        }

        events.sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

        events.forEach(item => {
          const start = toMinutes(item.start);
          const end = toMinutes(item.end);

          const left = Math.max(
            0,
            Math.min(100, ((start - DAY_START) / TOTAL_MINUTES) * 100)
          );

          const width = Math.max(
            0,
            Math.min(100 - left, ((end - start) / TOTAL_MINUTES) * 100)
          );

          if (width <= 0) return;

          const className = {
            approved: "is-approved",
            maintenance: "is-maintenance",
            current: "is-current"
          }[item.status];

          const bar = document.createElement("div");
          bar.className = `schedule-booking ${className}`;
          bar.style.left = `${left}%`;
          bar.style.width = `${width}%`;
          track.appendChild(bar);

          const label = document.createElement("div");
          label.className = `schedule-booking-label ${className}`;
          label.style.marginLeft = `${left}%`;

          const strong = document.createElement("strong");
          strong.textContent = `${item.start} – ${item.end}`;

          const small = document.createElement("span");
          const statusLabels = {
            approved: "Đã đặt",
            maintenance: "Bảo trì",
            current: "Yêu cầu hiện tại"
          };

          small.textContent = `${statusLabels[item.status]} (${item.id})`;

          label.append(strong, small);
          labels.appendChild(label);
        });

      } catch (error) {
        console.error("Không thể tải lịch phòng:", error);
        labels.textContent = "Không thể tải lịch phòng từ hệ thống.";
      }

      if ($("#scheduleHours")) {
        $("#scheduleHours").innerHTML = Array.from(
          { length: 12 },
          (_, i) => `<span>${String(i + 8).padStart(2, "0")}:00</span>`
        ).join("");
      }
    }

  renderProcessPanel();
  renderRoomSchedule();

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

  function formatConflictTime(value) {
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
  }

  function showConflictDialog(error) {
    const conflicts = Array.isArray(error.conflicts)
      ? error.conflicts
      : [];

    const conflict = conflicts[0];

    set("conflictRequestedTime", readableTime);

    if (!conflict) {
      const description = conflictDialog?.querySelector(".result-description");
      const sectionTitle = conflictDialog?.querySelector(".conflict-section-title");
      const purposeLabel = conflictDialog?.querySelector("#conflictPurpose")
        ?.previousElementSibling;

      if (description) {
        description.textContent = error.message || "Lịch phòng bị xung đột.";
      }

      if (sectionTitle) {
        sectionTitle.textContent = "Thông tin xung đột";
      }

      if (purposeLabel) {
        purposeLabel.textContent = "Thông tin:";
      }

      set("conflictBookingCode", "Chưa có thông tin");
      set("conflictParticipants", "—");
      set("conflictBookingTime", "—");
      set("conflictPurpose", error.message || "Không có thông tin chi tiết.");

      const conflictSummary = conflictDialog?.querySelector(".conflict-summary");
      conflictSummary?.querySelectorAll(".conflict-extra-notice")
        .forEach(notice => notice.remove());

      conflictDialog?.showModal();
      return;
    }

    const isMaintenance = conflict.kind === "maintenance_block";

    const sectionTitle = conflictDialog?.querySelector(
      ".conflict-section-title"
    );

    const description = conflictDialog?.querySelector(
      ".result-description"
    );

    if (description) {
      description.innerHTML = isMaintenance
        ? `Khoảng thời gian <strong id="conflictRequestedTime">${safe(readableTime)}</strong> bị trùng với lịch bảo trì của phòng.`
        : `Khoảng thời gian <strong id="conflictRequestedTime">${safe(readableTime)}</strong> đã có booking khác được duyệt cho phòng này.`;
    }

    if (sectionTitle) {
      sectionTitle.textContent = isMaintenance
        ? "Thông tin lịch bảo trì gây xung đột"
        : "Thông tin booking gây xung đột";
    }

    set("conflictBookingCode", conflict.bookingRequestId || conflict.maintenanceBlockId);
    set(
      "conflictParticipants",
      isMaintenance ? "Không áp dụng" : `${conflict.groupSize ?? "—"} người`
    );
    set(
      "conflictBookingTime",
      `${formatConflictTime(conflict.startAt)} – ${formatConflictTime(conflict.endAt)}`
    );
    set(
      "conflictPurpose",
      isMaintenance
        ? conflict.reason || "Không có lý do"
        : conflict.purpose || "Không có mục đích"
    );

    const purposeLabel = conflictDialog?.querySelector(
      "#conflictPurpose"
    )?.previousElementSibling;

    if (purposeLabel) {
      purposeLabel.textContent = isMaintenance
        ? "Lý do bảo trì:"
        : "Mục đích:";
    }

    const conflictSummary = conflictDialog?.querySelector(".conflict-summary");

    conflictSummary?.querySelectorAll(".conflict-extra-notice")
      .forEach(notice => notice.remove());

    if (conflicts.length > 1) {
      const notice = document.createElement("p");
      notice.className = "conflict-extra-notice";
      notice.textContent = `Còn ${conflicts.length - 1} lịch khác cũng bị xung đột.`;
      conflictSummary?.appendChild(notice);
    }

    conflictDialog?.showModal();
  }

    $("#confirmApproval")?.addEventListener("click", async () => {
      if (request.status !== "pending") return;

      const button = $("#confirmApproval");
      if (button) button.disabled = true;

      try {
        closeApprovalDialog();

        await approveRequest(request.id);

        await refreshRequest();
        set("approvedRequestCode", request.id);
        fillCommonSummary("successApproval");
        $("#approvalSuccessDialog")?.showModal();

      } catch (error) {
        if (await refreshIfStale(error)) return;

        if (error.status === 409) await renderRoomSchedule();
        if (error.code === "SCHEDULE_CONFLICT") {
          showConflictDialog(error);
        } else {
          alert(error.message || "Không thể duyệt yêu cầu. Vui lòng thử lại.");
        }
      } finally {
        if (button) button.disabled = false;
      }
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
  $("#confirmReject")?.addEventListener("click", async () => {
    const rejectionReason = reason?.value.trim() || "";

    if (!rejectionReason) {
      reasonError.textContent = "Vui lòng nhập lý do từ chối.";
      reason?.focus();
      return;
    }

    if (rejectionReason.length > 250) {
      reasonError.textContent = "Lý do không được vượt quá 250 ký tự.";
      reason?.focus();
      return;
    }

    if (request.status !== "pending") return;

    const button = $("#confirmReject");
    if (button) button.disabled = true;

    try {
      await rejectRequest(request.id, rejectionReason);

      closeRejectDialog();
      await refreshRequest();
      set("rejectedRequestCode", request.id);
      fillCommonSummary("successReject");
      set("successRejectReason", rejectionReason);
      $("#rejectionSuccessDialog")?.showModal();

    } catch (error) {
      if (await refreshIfStale(error)) return;
      alert(error.message || "Không thể từ chối yêu cầu. Vui lòng thử lại.");
    } finally {
      if (button) button.disabled = false;
    }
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
 
})();
