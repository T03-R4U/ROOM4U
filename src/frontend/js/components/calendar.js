// Room4U - Reusable Calendar Component
// Calendar uses local dates (not UTC) to avoid date shifts in Vietnam.

const MONTH_NAMES = [
  "Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4",
  "Tháng 5", "Tháng 6", "Tháng 7", "Tháng 8",
  "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"
];

function parseDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day ? date : null;
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function createCalendar({
  daysElement,
  titleElement,
  prevButton,
  nextButton,
  initialDate = formatDate(new Date()),
  minDate = null,
  maxDate = null,
  onDateSelect = () => {}
}) {
  if (!daysElement || !titleElement) {
    console.error("Calendar: thiếu #calendarDays hoặc #calendar-title.");
    return null;
  }

  let min = parseDate(minDate);
  let max = parseDate(maxDate);
  let selectedDate = parseDate(initialDate) || dayStart(new Date());

  const clampDate = date => {
    if (min && date < dayStart(min)) return dayStart(min);
    if (max && date > dayStart(max)) return dayStart(max);
    return date;
  };

  selectedDate = clampDate(selectedDate);
  let currentMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);

  function allowed(date) {
    const value = dayStart(date);
    return (!min || value >= dayStart(min)) && (!max || value <= dayStart(max));
  }

  function render() {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    titleElement.textContent = `${MONTH_NAMES[month]}, ${year}`;

    const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cellCount = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7;
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < cellCount; index++) {
      const dayNumber = index - firstDayOffset + 1;
      const date = new Date(year, month, dayNumber);
      const isCurrentMonth = dayNumber >= 1 && dayNumber <= daysInMonth;
      const value = formatDate(date);
      const isSelected = value === formatDate(selectedDate);
      const isAllowed = allowed(date);
      const button = document.createElement("button");

      button.type = "button";
      button.className = "calendar-day";
      button.textContent = String(date.getDate());
      button.dataset.date = value;
      button.disabled = !isCurrentMonth || !isAllowed;
      button.setAttribute("aria-label", date.toLocaleDateString("vi-VN", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
      }));
      button.setAttribute("aria-pressed", String(isSelected));

      if (!isCurrentMonth) {
        button.classList.add("is-muted");
        button.tabIndex = -1;
      }
      if (isSelected && isCurrentMonth) button.classList.add("is-selected");
      if (isCurrentMonth && !isAllowed) button.classList.add("is-disabled");

      if (isCurrentMonth && isAllowed) {
        button.addEventListener("click", () => selectDate(value));
      }
      fragment.appendChild(button);
    }

    daysElement.replaceChildren(fragment);

    if (prevButton) {
      const previousMonth = new Date(year, month - 1, 1);
      prevButton.disabled = !!min &&
        new Date(previousMonth.getFullYear(), previousMonth.getMonth() + 1, 0) < dayStart(min);
    }
    if (nextButton) {
      const nextMonth = new Date(year, month + 1, 1);
      nextButton.disabled = !!max && nextMonth > new Date(max.getFullYear(), max.getMonth(), 1);
    }
  }

  function selectDate(value) {
    const date = parseDate(value);
    if (!date || !allowed(date)) return false;
    selectedDate = date;
    currentMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    render();
    onDateSelect(formatDate(selectedDate));
    return true;
  }

  function changeMonth(offset) {
    const candidate = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + offset, 1);
    if (min && new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0) < dayStart(min)) return;
    if (max && candidate > new Date(max.getFullYear(), max.getMonth(), 1)) return;
    currentMonth = candidate;
    render();
  }

  prevButton?.addEventListener("click", () => changeMonth(-1));
  nextButton?.addEventListener("click", () => changeMonth(1));
  render();

  return {
    getSelectedDate: () => formatDate(selectedDate),
    selectDate,
    setDateLimits(newMinDate, newMaxDate) {
      min = parseDate(newMinDate);
      max = parseDate(newMaxDate);
      selectedDate = clampDate(selectedDate);
      currentMonth = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
      render();
      onDateSelect(formatDate(selectedDate));
    },
    render
  };
}
