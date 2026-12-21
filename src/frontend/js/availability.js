 
// Room4U S02.2 – Room Availability
import {
    getRoomById,
    amenityLabels
} from "./mock-data.js";
 
import { getRoomsForSearch } from "./room-repository.js"; 

import {
  createRequest,
  getRoomSchedule
} from "./api.js";
 

(async () => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get("room");

  const today = new Date();
  const fallbackDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");

  let room = null;

  try {
    const rooms = await getRoomsForSearch({
      date: params.get("date") || fallbackDate
    });

    room = rooms.find(item => item.id === roomId) || null;
  } catch (error) {
    console.error("[S02.2] Không thể tải danh sách phòng:", error);
  }

  const dateInput = $("#availabilityDate");
  const dateLabel = $("#scheduleDateLabel");
  const timeline = $("#scheduleTimeline");
  const prevButton = $("#previousDay");
  const nextButton = $("#nextDay");
  const selectionPanel = $("#scheduleSelection");
  const selectionLabel = $("#selectedTimeLabel");
  const bookingButton = $("#sendBookingRequest");
  const feedback = $("#scheduleFeedback");

  if (!room || !timeline) {
    if (timeline) timeline.innerHTML = '<div class="schedule-error">Không tìm thấy thông tin phòng. <a href="./room-search.html">Quay lại danh sách phòng</a>.</div>';
    return;
  }

  const pad = n => String(n).padStart(2, "0");
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const parseISO = value => {
    const [y,m,d] = value.split("-").map(Number);
    return new Date(y,m-1,d);
  };
  const startOfToday = new Date();
  startOfToday.setHours(0,0,0,0);
  const latestDate = new Date(startOfToday);
  latestDate.setDate(latestDate.getDate()+7);
  const minDate = toISO(startOfToday);
  const maxDate = toISO(latestDate);

  let selectedDate = params.get("date") || minDate;
  if (selectedDate < minDate || selectedDate > maxDate) selectedDate = minDate;
  let selectedSlot = null;

  const roomImage = $("#availabilityRoomImage");
  roomImage.src = room.image;
  roomImage.alt = room.imageAlt;
  $("#availabilityRoomHeading").textContent = room.code || room.id;
  $("#availabilityRoomName").textContent = room.name;
  $("#availabilityCapacity").textContent = `${room.capacity} người`;
  $("#availabilityAmenities").textContent = room.amenities.map(x => amenityLabels[x] || x).join(", ");
  $("#availabilityFloor").textContent = `Tầng ${room.floor}`;
  const roomStatusConfig = {
      active: {
          label: "Hoạt động",
          className: "status-active"
      },
      suspended: {
          label: "Tạm ngưng",
          className: "status-suspended"
      },
      under_maintenance: {
          label: "Đang bảo trì",
          className: "status-maintenance"
      },
      maintenance: {
          label: "Đang bảo trì",
          className: "status-maintenance"
      }
  };

  const roomStatus = roomStatusConfig[room.status] ?? {
      label: "Không xác định",
      className: ""
  };

  $("#availabilityRoomStatus").textContent = roomStatus.label;
  $("#availabilityRoomStatus").className =
      `room-status ${roomStatus.className}`; 
  $("#availabilityDescription").textContent = room.status === "active"
    ? "Phòng phù hợp cho các nhóm học tập, có trang bị tiện ích phục vụ trao đổi và làm việc nhóm."
    : "Phòng hiện đang tạm ngưng hoạt động và chưa thể gửi yêu cầu đặt phòng.";

  dateInput.min = minDate;
  dateInput.max = maxDate;
  dateInput.value = selectedDate;

  const weekday = ["Chủ Nhật","Thứ Hai","Thứ Ba","Thứ Tư","Thứ Năm","Thứ Sáu","Thứ Bảy"];
  function formatDate(value) {
    const d = parseISO(value);
    return `${weekday[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`;
  }
 
  
  
  
  async function loadSchedule(date) {
    const DAY_START = 8 * 60;
    const DAY_END = 20 * 60;

    const response = await getRoomSchedule(room.id, date);

    if (response.state) {
      room.status = response.state;
      refreshRoomStatus();
    }

    if (!response || !Array.isArray(response.intervals)) {
      throw new Error("Dữ liệu lịch phòng từ Backend không hợp lệ.");
    }

    // Phòng bị tạm ngưng trong toàn bộ ngày.
    if (response.state === "suspended") {
      return [{
        start: "08:00",
        end: "20:00",
        status: "maintenance",
        label: "Phòng tạm ngưng"
      }];
    }

    // Chuyển timestamp ISO thành số phút trong ngày theo giờ địa phương.
    const events = response.intervals.map(item => {
      const startDate = new Date(item.startAt);
      const endDate = new Date(item.endAt);

      return {
        start: startDate.getHours() * 60 + startDate.getMinutes(),
        end: endDate.getHours() * 60 + endDate.getMinutes(),
        status: item.type === "maintenance_block"
          ? "maintenance"
          : "booked",
        label: item.type === "maintenance_block"
          ? "Đang bảo trì"
          : "Đã được duyệt"
      };
    }).filter(event =>
      event.start < DAY_END && event.end > DAY_START
    ).map(event => ({
      ...event,
      start: Math.max(event.start, DAY_START),
      end: Math.min(event.end, DAY_END)
    }));

    // Chia lịch thành các khoảng thời gian liên tục.
    const boundaries = new Set([DAY_START, DAY_END]);

    events.forEach(event => {
      boundaries.add(event.start);
      boundaries.add(event.end);
    });

    const points = [...boundaries].sort((a, b) => a - b);

    const formatTime = value =>
      `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

    const result = [];

    for (let i = 0; i < points.length - 1; i++) {
      const start = points[i];
      const end = points[i + 1];

      if (start >= end) continue;

      const matchedEvents = events.filter(event =>
        event.start < end && event.end > start
      );

      let status = "free";
      let label = "Trống";

      if (matchedEvents.some(event => event.status === "maintenance")) {
        status = "maintenance";
        label = "Đang bảo trì";
      } else if (matchedEvents.some(event => event.status === "booked")) {
        status = "booked";
        label = "Đã được duyệt";
      }

      result.push({
        start: formatTime(start),
        end: formatTime(end),
        status,
        label
      });
    }

    return result;
  }




  function minutes(time) {
    const [h,m] = time.split(":").map(Number);
    return h*60+m;
  }
  function clearSelection() {
    selectedSlot = null;
    selectionPanel.hidden = true;
    [...document.querySelectorAll(".schedule-slot.is-selected")].forEach(el => el.classList.remove("is-selected"));
  }
  function renderRows(slots) {
    timeline.replaceChildren();
    if (!slots.length) {
      timeline.innerHTML = '<div class="schedule-empty">Chưa có dữ liệu lịch cho ngày này.</div>';
      return;
    }
    slots.forEach(slot => {
      const row = document.createElement("div");
      row.className = "schedule-row";
      const time = document.createElement("div");
      time.className = "schedule-time";
      time.textContent = slot.start;
      const button = document.createElement("button");
      button.type = "button";
      button.className = `schedule-slot is-${slot.status}`;
      button.disabled = slot.status !== "free" || room.status !== "active";
      button.dataset.start = slot.start;
      button.dataset.end = slot.end;
      const copy = document.createElement("span");
      copy.className = "schedule-slot-copy";
      const strong = document.createElement("strong");
      strong.textContent = `${slot.start} – ${slot.end}`;
      const small = document.createElement("small");
      small.textContent = slot.label;
      copy.append(strong, small);
      button.append(copy);
      if (slot.status === "free" && room.status === "active") {
        const mark = document.createElement("span");
        mark.textContent = "Chọn";
        mark.setAttribute("aria-hidden","true");
        button.append(mark);
        button.addEventListener("click", () => {
          clearSelection();
          selectedSlot = slot;
          button.classList.add("is-selected");
          selectionLabel.textContent = `${slot.start} – ${slot.end}`;
          selectionPanel.hidden = false;
          if (feedback) feedback.hidden = true;
        });
      }
      row.append(time, button);
      timeline.append(row);
    });
    if (room.status !== "active") {
      const msg = document.createElement("p");
      msg.className = "schedule-feedback";
      msg.textContent = "Phòng đang tạm ngưng nên không thể chọn khung giờ.";
      timeline.append(msg);
    }
  }
  
  
  function refreshRoomStatus() {
    const status = roomStatusConfig[room.status] ?? {
      label: "Không xác định",
      className: ""
    };

    $("#availabilityRoomStatus").textContent = status.label;
    $("#availabilityRoomStatus").className =
      `room-status ${status.className}`;

    $("#availabilityDescription").textContent =
      room.status === "active"
        ? "Phòng phù hợp cho các nhóm học tập, có trang bị tiện ích phục vụ trao đổi và làm việc nhóm."
        : "Phòng hiện đang tạm ngưng hoạt động và chưa thể gửi yêu cầu đặt phòng.";
  }

  async function refreshSchedule() {
    refreshRoomStatus();
    clearSelection();

    const date = dateInput.value;
    dateLabel.textContent = formatDate(date);

    prevButton.disabled = date <= minDate;
    nextButton.disabled = date >= maxDate;

    timeline.innerHTML =
      '<div class="schedule-loading">Đang tải lịch phòng...</div>';

    try {
      const slots = await loadSchedule(date);
      renderRows(slots);
    } catch (error) {
      console.error("[S02.2] Không thể tải lịch phòng:", error);

      timeline.innerHTML = `
        <div class="schedule-error">
          Không thể tải lịch phòng. Vui lòng thử lại.
          <br>
          <button class="schedule-retry" type="button" id="retrySchedule">
            Thử lại
          </button>
        </div>
      `;

      $("#retrySchedule")?.addEventListener("click", refreshSchedule);
    }
  }


  function changeDate(offset) {
    const date = parseISO(dateInput.value);
    date.setDate(date.getDate()+offset);
    const value = toISO(date);
    if (value < minDate || value > maxDate) return;
    dateInput.value = value;
    refreshSchedule();
  }
  prevButton.addEventListener("click", () => changeDate(-1));
  nextButton.addEventListener("click", () => changeDate(1));
  dateInput.addEventListener("change", () => {
    if (dateInput.value < minDate || dateInput.value > maxDate) {
      dateInput.value = selectedDate;
      if (feedback) {
        feedback.textContent = "Ngày sử dụng phải nằm trong 7 ngày kể từ hôm nay (BR-04).";
        feedback.hidden = false;
      }
      return;
    }
    selectedDate = dateInput.value;
    refreshSchedule();
  });
  // S03 modal: preserve the S02.2 context and prefill selected room/date/time.
  const bookingDialog = $("#s03BookingDialog");
  const confirmDialog = $("#s03ConfirmDialog");
  const s03Form = $("#s03Form");
  const s03Start = $("#s03Start");
  const s03Duration = $("#s03Duration");
  const s03Date = $("#s03Date");
  const s03End = $("#s03EndTime");
  const successDialog = $("#s03SuccessDialog");
  let submissionKey = null;
  let lastSubmissionFingerprint = null;

  const purposeLabels = {
    GROUP_STUDY: "Học nhóm",
    PROJECT_DISCUSSION: "Thảo luận đồ án",
    ASSIGNMENT_WORK: "Làm bài tập",
    ACADEMIC_RESEARCH: "Nghiên cứu học tập",
    OTHER: "Hoạt động học tập khác"
  };
  const toMinutes = value => {
    const [h,m] = value.split(":").map(Number);
    return h * 60 + m;
  };
  const toTime = value => `${String(Math.floor(value/60)).padStart(2,"0")}:${String(value%60).padStart(2,"0")}`;
  const todayISO = toISO(startOfToday);
  const latestISO = maxDate;

  function populateStartTimes(preferred) {
    s03Start.replaceChildren();
    for (let mins = 8*60; mins < 20*60; mins += 30) {
      const opt = document.createElement("option");
      opt.value = toTime(mins);
      opt.textContent = toTime(mins);
      s03Start.append(opt);
    }
    if (preferred && [...s03Start.options].some(o => o.value === preferred)) s03Start.value = preferred;
  }
  function updateEndTime() {
    if (!s03Start.value) return;
    const end = toMinutes(s03Start.value) + Number(s03Duration.value);
    s03End.textContent = toTime(end);
    const endError = $('[data-error="end"]');
    if (end > 20*60) endError.textContent = "Thời gian kết thúc không được vượt quá 20:00.";
    else endError.textContent = "";
  }
  function fillRoomSummary() {
    $("#s03RoomImage").src = room.image;
    $("#s03RoomImage").alt = room.imageAlt;
    $("#s03RoomName").textContent = room.name;
    $("#s03RoomCapacity").textContent = `${room.capacity} người`;
    $("#s03RoomAmenities").textContent = room.amenities.map(x => amenityLabels[x] || x).join(", ");
    $("#s03RoomFloor").textContent = `Tầng ${room.floor}`;
    $("#s03RoomStatus").textContent = room.status === "active" ? "Hoạt động" : "Tạm ngưng";
    $("#s03RoomStatus").style.display = room.status === "active" ? "" : "none";
    $("#s03Participants").max = String(room.capacity);
  }
  function openBookingForm() {
    if (!selectedSlot || room.status !== "active") return;
    fillRoomSummary();
    s03Date.min = todayISO;
    s03Date.max = latestISO;
    s03Date.value = dateInput.value;
    populateStartTimes(selectedSlot.start);
    s03Duration.value = "60";
    $("#s03Participants").value = "2";
    $("#s03Purpose").value = "";
    $("#s03Note").value = "";
    $("#s03NoteCount").textContent = "0/250";
    s03Form.querySelectorAll(".s03-error").forEach(el => el.textContent = "");
    updateEndTime();
    if (typeof bookingDialog.showModal === "function") bookingDialog.showModal();
    else bookingDialog.setAttribute("open","");
  }
  function closeBookingForm() {
    bookingDialog.close();
  }
  $("#s03Close").addEventListener("click", closeBookingForm);
  $("#s03Cancel").addEventListener("click", closeBookingForm);
  $("#s03ChangeRoom").addEventListener("click", () => {
    closeBookingForm();
    window.location.href = "./room-search.html";
  });
  bookingDialog.addEventListener("click", event => {
    if (event.target === bookingDialog) closeBookingForm();
  });
  s03Start.addEventListener("change", updateEndTime);
  s03Duration.addEventListener("change", updateEndTime);
  $("#s03Note").addEventListener("input", event => {
    $("#s03NoteCount").textContent = `${event.target.value.length}/250`;
  });
  bookingButton.addEventListener("click", openBookingForm);

  function validateS03() {
    let valid = true;
    const errors = {
      date: $('[data-error="date"]'),
      start: $('[data-error="start"]'),
      duration: $('[data-error="duration"]'),
      end: $('[data-error="end"]'),
      participants: $('[data-error="participants"]'),
      purpose: $('[data-error="purpose"]')
    };
    Object.values(errors).forEach(el => el.textContent = "");
    const dateValue = s03Date.value;
    const startValue = s03Start.value;
    const durationValue = Number(s03Duration.value);
    const startDateTime = new Date(`${dateValue}T${startValue}:00`);
    const now = new Date();
    const participants = Number($("#s03Participants").value);
    const purpose = $("#s03Purpose").value;
    const endValue = toMinutes(startValue) + durationValue;

    if (!dateValue || dateValue < todayISO || dateValue > latestISO) {
      errors.date.textContent = "Ngày sử dụng phải nằm trong 7 ngày kể từ hiện tại (BR-04)."; valid = false;
    }
    if (!startValue || startDateTime <= now) {
      errors.start.textContent = "Giờ bắt đầu phải sau thời điểm hiện tại."; valid = false;
    } else if (toMinutes(startValue) % 30 !== 0 || toMinutes(startValue) < 8*60 || toMinutes(startValue) >= 20*60) {
      errors.start.textContent = "Chọn giờ bắt đầu theo mốc 30 phút, từ 08:00 đến trước 20:00."; valid = false;
    }
    if (![30,60,90,120].includes(durationValue)) {
      errors.duration.textContent = "Thời lượng không hợp lệ."; valid = false;
    }
    if (endValue > 20*60) {
      errors.end.textContent = "Thời gian kết thúc không được vượt quá 20:00."; valid = false;
    }
    if (!Number.isInteger(participants) || participants < 1 || participants > room.capacity) {
      errors.participants.textContent = `Số người phải từ 1 đến ${room.capacity}.`; valid = false;
    }
    if (!Object.prototype.hasOwnProperty.call(purposeLabels,purpose)) {
      errors.purpose.textContent = "Vui lòng chọn mục đích sử dụng."; valid = false;
    }
    return valid;
  }
  
  s03Form.addEventListener("submit", event => {
      event.preventDefault();

      updateEndTime();

      if (!validateS03()) return;

      // Hiển thị thông tin phòng
      $("#s03ConfirmRoom").textContent = room.name;

      // Hiển thị ngày sử dụng
      $("#s03ConfirmDate").textContent =
          formatSuccessDate(s03Date.value);

      // Hiển thị thời gian
      $("#s03ConfirmTime").textContent =
          `${s03Start.value} – ${s03End.textContent}`;

      // Hiển thị số người
      $("#s03ConfirmParticipants").textContent =
          `${$("#s03Participants").value} người`;

      // Hiển thị mục đích sử dụng
      $("#s03ConfirmPurpose").textContent =
          purposeLabels[$("#s03Purpose").value];

      // Mở hộp thoại xác nhận
      confirmDialog.showModal();
  });

  $("#s03ReviewAgain").addEventListener("click", () => confirmDialog.close());
  function formatSuccessDate(value) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  // Tạo mã yêu cầu duy nhất
  function generateRequestId() {
    const now = new Date();

    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0")
    ].join("");

    const random = Math.random()
      .toString(36)
      .slice(2, 7)
      .toUpperCase();

    return `REQ-${date}-${random}`;
  }
 

  
  
  $("#s03ConfirmSubmit").addEventListener("click", async () => {
    const submitButton = $("#s03ConfirmSubmit");

    const now = new Date();
    const date = s03Date.value;
    const start = s03Start.value;
    const durationMinutes = Number(s03Duration.value);
    const participants = Number($("#s03Participants").value);
    const purposeCode = $("#s03Purpose").value;
    const note = $("#s03Note").value.trim();

    // Tạo fingerprint để nhận biết nội dung yêu cầu có thay đổi không.
    const fingerprint = JSON.stringify({
      roomId: room.id,
      date,
      start,
      durationMinutes,
      participants,
      purposeCode,
      note
    });

    // Giữ nguyên submissionKey nếu người dùng thử gửi lại cùng một yêu cầu.
    if (fingerprint !== lastSubmissionFingerprint || !submissionKey) {
      submissionKey = crypto.randomUUID();
      lastSubmissionFingerprint = fingerprint;
    }

    const payload = {
      roomId: room.id,
      startAt: new Date(`${date}T${start}:00+07:00`).toISOString(),
      durationMinutes,
      groupSize: participants,
      purpose: purposeCode,
      note: note || null,
      submissionKey
    };

    submitButton.disabled = true;

    try {
      const response = await createRequest(payload);

      // Backend trả về id của yêu cầu đặt phòng.
      const requestId = response.id;

      if (!requestId) {
        throw new Error("Backend không trả về mã yêu cầu.");
      }

      $("#s03SuccessRequestId").textContent = requestId;
      $("#s03SuccessRoom").textContent = room.name;
      $("#s03SuccessDate").textContent = formatSuccessDate(date);
      $("#s03SuccessTime").textContent =
        `${start} – ${s03End.textContent}`;
      $("#s03SuccessParticipants").textContent =
        `${participants} người`;
      $("#s03SuccessPurpose").textContent =
        purposeLabels[purposeCode];

      confirmDialog.close();
      closeBookingForm();
      successDialog.showModal();

      console.info("Room4U API request created:", response);

    } catch (error) {
      console.error("Không thể gửi yêu cầu đặt phòng:", error);

      alert(
        error.message ||
        "Có lỗi xảy ra khi gửi yêu cầu. Vui lòng thử lại."
      );

    } finally {
      submitButton.disabled = false;
    }
  });



  $("#s03SuccessClose").addEventListener("click", () => successDialog.close());
  successDialog.addEventListener("click", event => {
    if (event.target === successDialog) successDialog.close();
  });
  $("#s03GoToRequests").addEventListener("click", () => {
    window.location.href = "./my-requests.html?demo=1";
  });

  $("[data-action='profile-menu']")?.addEventListener("click", () => {
    const name = $("[data-user-name]")?.textContent?.trim() || "Nguyễn Văn A";
    const role = $("[data-user-role]")?.textContent?.trim() || "Sinh viên";
    window.alert(`Tài khoản: ${name}\nVai trò: ${role}`);
  });
  $("[data-action='logout']")?.addEventListener("click", () => {
    if (window.confirm("Bạn có chắc chắn muốn đăng xuất?")) window.location.href = "../../index.html";
  });

  // Cập nhật lịch khi Admin thay đổi trạng thái phòng hoặc lịch bảo trì.
  window.addEventListener("storage", event => {
      if (
          event.key === "room4u_rooms_demo_v1" ||
          event.key === "room4u_s08_maintenance_v1"
      ) {
          refreshSchedule();
      }
  });

  // Cập nhật khi quay lại trang Student.
  window.addEventListener("pageshow", () => {
      refreshSchedule();
  });

  window.addEventListener("focus", () => {
      refreshSchedule();
  });

  refreshSchedule();
})();
