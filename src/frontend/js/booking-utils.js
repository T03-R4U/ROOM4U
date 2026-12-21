// Screen filters and counters apply to the full result set.
export async function allPages(fetchPage, filters = {}) {
  const items = [];
  for (let page = 1; ; page++) {
    const result = await fetchPage({ ...filters, page, pageSize: 100 });
    if (!Array.isArray(result?.items) || !Number.isInteger(result.total)) {
      throw new Error("Dữ liệu phân trang không hợp lệ.");
    }
    items.push(...result.items);
    if (items.length >= result.total) return items;
    if (!result.items.length) throw new Error("Danh sách đã thay đổi. Vui lòng tải lại.");
  }
}

export function canCancel(status, startAt, role, now = Date.now()) {
  if (!(Date.parse(startAt) > now)) return false;
  if (role === "Administrator") return status === "approved";
  return role === "Student" && (status === "approved" || status === "pending");
}

export function minutesOnDay(instant, date) {
  const midnight = Date.parse(date + "T00:00:00+07:00");
  return (Date.parse(instant) - midnight) / 60000;
}

export function validGroupSize(value) {
  if (value === "") return true;
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= 50;
}

export function floorLabel(floor) {
  if (!floor) return "Chưa cập nhật";
  return /^\d+$/.test(floor) ? "Tầng " + floor : floor;
}
