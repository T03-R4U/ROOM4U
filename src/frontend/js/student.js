
// Room4U - S02: Room Search & Calendar
import { mockRooms, getRoomById, amenityLabels } from "./mock-data.js";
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
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + 7);
  const todayString = toISODate(today);
  const maxDateString = toISODate(maxDate);

  let selectedDate = dateInput?.value || todayString;

  if (dateInput) {
    dateInput.min = todayString;
    dateInput.max = maxDateString;
    if (dateInput.value < todayString || dateInput.value > maxDateString) {
      dateInput.value = todayString;
    }
    selectedDate = dateInput.value || todayString;
  }

  function renderRoomData() {
    mockRooms.forEach(room => {
      const card = $(`.room-card[data-room-id="${room.id}"]`, roomGrid);
      if (!card) return;

      card.dataset.capacity = String(room.capacity);
      card.dataset.amenities = room.amenities.join(",");
      card.dataset.status = room.status;

      const image = $(".room-image", card);
      if (image) {
        image.src = room.image;
        image.alt = room.imageAlt;
      }

      const name = $("h3", card);
      if (name) name.textContent = room.name;

      const meta = $$(".room-meta li", card);
      if (meta[0]) $("span", meta[0]).textContent = `${room.capacity} người`;
      if (meta[1]) $("span", meta[1]).textContent =
        room.amenities.map(item => amenityLabels[item] || item).join(", ");
      if (meta[2]) $("span", meta[2]).textContent = `Tầng ${room.floor}`;

      const status = $(".room-status", card);
      if (status) {
        status.className = `room-status ${room.status === "active" ? "status-active" : "status-suspended"}`;
        status.textContent = room.status === "active" ? "Hoạt động" : "Tạm ngưng";
      }

      const action = $(".room-calendar-button", card);
      if (action) {
        action.dataset.roomId = room.id;
        action.disabled = room.status !== "active";
        action.textContent = room.status === "active" ? "Xem lịch trống" : "Không khả dụng";
      }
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
    const requestedPeople = Number(peopleSelect?.value || 0);
    let visible = 0;

    mockRooms.forEach(room => {
      const card = $(`.room-card[data-room-id="${room.id}"]`, roomGrid);
      if (!card) return;

      const show = matchesCapacity(room.capacity, ranges) &&
        amenities.every(amenity => room.amenities.includes(amenity)) &&
        (!requestedPeople || room.capacity >= requestedPeople);

      card.hidden = !show;
      if (show) visible++;
    });

    if (resultCount) resultCount.textContent = `${visible} phòng`;
    if (emptyMessage) emptyMessage.hidden = visible !== 0;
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
      if (dateInput) dateInput.value = date;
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

  function formatVietnameseDate(value) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  searchForm?.addEventListener("submit", event => {
    event.preventDefault();
    if (dateInput?.value) calendar?.selectDate(dateInput.value);
    applyFilters();
  });

  peopleSelect?.addEventListener("change", applyFilters);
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

  $("[data-action='profile-menu']")?.addEventListener("click", () => {
    const name = $("[data-user-name]")?.textContent?.trim() || "Nguyễn Văn A";
    const role = $("[data-user-role]")?.textContent?.trim() || "Sinh viên";
    window.alert(`Tài khoản: ${name}\nVai trò: ${role}`);
  });
renderRoomData();
  applyFilters();
})();
