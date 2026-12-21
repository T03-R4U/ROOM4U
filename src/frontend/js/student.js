import { watchUpdates } from "./refresh.js";
import { floorLabel, validGroupSize } from "./booking-utils.js";

// Room4U - S02: Room Search & Calendar
import { getRoomsForSearch } from "./room-repository.js";
import { amenityLabels } from "./mock-data.js";
import { createCalendar } from "./components/calendar.js";

(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const searchForm = $("#roomSearchForm");
  const dateInput = $("#usageDate");
  const peopleSelect = $("#peopleCount");
  const roomGrid = $("#roomGrid");
  const resultCount = $("#roomResultCount");
  const emptyMessage = $("#emptyRoomMessage");

  if (!roomGrid) return;

  const pad = value => String(value).padStart(2, "0");
  const toISODate = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }) + "T00:00:00");
  today.setHours(0, 0, 0, 0);
  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + 7);
  const todayString = toISODate(today);
  const maxDateString = toISODate(maxDate);

  let rooms = [];
  let selectedDate = dateInput?.value || todayString; 
  let latestLoadId = 0;

  if (dateInput) {
    dateInput.min = todayString;
    dateInput.max = maxDateString;
    if (dateInput.value < todayString || dateInput.value > maxDateString) {
      dateInput.value = todayString;
    }
    selectedDate = dateInput.value || todayString;
  }
  
  function renderRoomData() {
    roomGrid.innerHTML = "";

    rooms.forEach(room => {
      const card = document.createElement("article");
      card.className = "room-card";

      card.dataset.roomId = room.id;
      card.dataset.capacity = String(room.capacity);
      card.dataset.amenities = room.amenities.join(",");
      card.dataset.status = room.status;

      const imageWrap = document.createElement("div");
      imageWrap.className = "room-image-wrap";

      const image = document.createElement("img");
      image.className = "room-image";
      image.src = room.image;
      image.alt = room.imageAlt;
      image.loading = "lazy";

      const statusConfig = {
          active: {
              className: "status-active",
              label: "Hoạt động"
          },
          suspended: {
              className: "status-suspended",
              label: "Tạm ngưng"
          },
          under_maintenance: {
              className: "status-maintenance",
              label: "Đang bảo trì"
          },
          maintenance: {
              className: "status-maintenance",
              label: "Đang bảo trì"
          }
      };

      let currentStatus = statusConfig[room.status];

      // Phòng vẫn hoạt động nhưng có lịch bảo trì trong ngày
      if (room.status === "active" && room.hasMaintenanceOnDate) {
          currentStatus = {
              className: "status-maintenance",
              label: "Có lịch bảo trì"
          };
      }

      if (!currentStatus) {
          throw new Error(`Trạng thái phòng không hỗ trợ: ${room.status}`);
      }

      const status = document.createElement("span");
      status.className = `room-status ${currentStatus.className}`;
      status.textContent = currentStatus.label;

      imageWrap.append(image, status);

      const body = document.createElement("div");
      body.className = "room-card-body";

      const heading = document.createElement("h3");
      heading.textContent = room.name;

      const meta = document.createElement("ul");
      meta.className = "room-meta";

      const metaItems = [
        {
          icon: "users.png",
          text: `${room.capacity} người`
        },
        {
          icon: "monitor.png",
          text: room.amenities
            .map(item => amenityLabels[item] || item)
            .join(", ") || "Chưa cập nhật tiện ích"
        },
        {
          icon: "location.png",
          text: floorLabel(room.floor)
        }
      ];

      metaItems.forEach(item => {
        const li = document.createElement("li");

        const icon = document.createElement("img");
        icon.src = `../../assets/images/icons/${item.icon}`;
        icon.alt = "";
        icon.width = 18;
        icon.height = 18;

        const span = document.createElement("span");
        span.textContent = item.text;

        li.append(icon, span);
        meta.appendChild(li);
      });

      const action = document.createElement("button");
      action.type = "button";
      action.className = "room-calendar-button";
      action.dataset.roomId = room.id;
      action.textContent = room.status === "suspended" ? "Chỉ xem lịch" : "Xem lịch phòng";

      body.append(heading, meta, action);
      card.append(imageWrap, body);

      roomGrid.appendChild(card);
    });
  }

  function selectedValues(name) {
    return $$(`input[name="${name}"]:checked`).map(input => input.value);
  }

  function matchesCapacity(capacity, ranges) {
    if (!ranges.length) return true;
    return ranges.some(range => {
      if (range === "2-4") return capacity >= 2 && capacity <= 4;
      if (range === "5-8") return capacity >= 5 && capacity <= 8;
      if (range === "9-12") return capacity >= 9 && capacity <= 12;
      if (range === "12+") return capacity > 12;
      return false;
    });
  }

  function applyFilters() {
    const ranges = selectedValues("capacity");
    const amenities = selectedValues("amenity");
    const invalid = peopleSelect.validity.badInput || !validGroupSize(peopleSelect.value);
    const feedback = $("#groupSizeError");
    feedback.hidden = !invalid;
    feedback.textContent = invalid ? "Số người phải là số nguyên từ 1 đến 50." : "";
    peopleSelect.setAttribute("aria-invalid", String(invalid));
    roomGrid.hidden = invalid;
    if (invalid) {
      resultCount.textContent = "";
      emptyMessage.hidden = true;
      return;
    }
    const requestedPeople = Number(peopleSelect.value);

    let visible = 0;

    rooms.forEach(room => {
      const card = roomGrid.querySelector(
        `.room-card[data-room-id="${CSS.escape(String(room.id))}"]`
      );

      if (!card) return;

      const show =
        matchesCapacity(room.capacity, ranges) &&
        amenities.every(amenity => room.amenities.includes(amenity)) &&
        (!requestedPeople || room.capacity >= requestedPeople);

      card.hidden = !show;

      if (show) visible++;
    });

    if (resultCount) {
      resultCount.textContent = `${visible} phòng`;
    }

    if (emptyMessage) {
      emptyMessage.hidden = visible !== 0;
    }
  }

  const calendar = createCalendar({
    daysElement: $("#calendarDays"),
    titleElement: $("#calendarMonthLabel"),
    prevButton: $("[data-calendar-prev]"),
    nextButton: $("[data-calendar-next]"),
    initialDate: selectedDate,
    minDate: todayString,
    maxDate: maxDateString,
    onDateSelect(date) {
      selectedDate = date;

      if (dateInput) {
        dateInput.value = date;
      }

      loadRooms(date);
    }
  });

  dateInput?.addEventListener("change", () => {
    if (!dateInput.value) return;
    if (dateInput.value < todayString || dateInput.value > maxDateString) {
      dateInput.value = selectedDate;
      return;
    }
    calendar?.selectDate(dateInput.value);
  });
 

  searchForm?.addEventListener("submit", event => {
    event.preventDefault();

    if (!searchForm.checkValidity()) {
      applyFilters();
      searchForm.reportValidity();
      return;
    }
    const date = dateInput?.value;

    if (!date) {
      applyFilters();
      return;
    }

    if (date !== selectedDate) {
      calendar?.selectDate(date);
    } else {
      loadRooms(date);
    }
  });

  peopleSelect.addEventListener("input", applyFilters);
  $$('input[name="capacity"], input[name="amenity"]').forEach(input =>
    input.addEventListener("change", applyFilters)
  );

  roomGrid.addEventListener("click", event => {
    const button = event.target.closest(".room-calendar-button[data-room-id]");
    if (button && !button.disabled) {
      const params = new URLSearchParams({ room: button.dataset.roomId, date: selectedDate });
      window.location.href = `room-availability.html?${params.toString()}`;
    }
  });

  async function loadRooms(date = selectedDate, background = false) {
    const currentLoadId = ++latestLoadId;

    selectedDate = date; 

    if (!background && resultCount) {
      resultCount.textContent = "Đang tải phòng...";
    }

    if (!background && emptyMessage) {
      emptyMessage.hidden = true;
    }

    roomGrid.setAttribute("aria-busy", "true");

    try {
      const data = await getRoomsForSearch({
        date: selectedDate
      });

      // Bỏ qua kết quả của lần tải cũ
      if (currentLoadId !== latestLoadId) return;

      if (background && JSON.stringify(data) === JSON.stringify(rooms)) return;
      rooms = data;

      renderRoomData();
      applyFilters();

    } catch (error) {
      if (currentLoadId !== latestLoadId) return;

      if (background) throw error;
      console.error("Không thể tải danh sách phòng:", error);

      if (resultCount) {
        resultCount.textContent = "Không thể tải dữ liệu";
      }

      if (emptyMessage) {
        emptyMessage.textContent =
          "Đã xảy ra lỗi khi tải danh sách phòng. Vui lòng thử lại.";

        emptyMessage.hidden = false;
      }

    } finally {
      if (currentLoadId === latestLoadId) { 
        roomGrid.setAttribute("aria-busy", "false");
      }
    }
  }

  watchUpdates(() => loadRooms(selectedDate, true), 15000);
  loadRooms(selectedDate);
})();
