import { mockHistoryRequests } from "./mock-data.js";

(() => {
  "use strict";
  const body = document.getElementById("historyTableBody");
  if (!body) return;

  const search = document.getElementById("historySearch");
  const clear = document.getElementById("historyClear");
  const empty = document.getElementById("historyEmpty");
  const resultCount = document.getElementById("historyResultCount");
  const pageSize = 5;
  let page = 1;

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[ch]));

  const statusInfo = status => ({
    rejected: { label: "Đã từ chối", icon: "rejected", cls: "rejected" },
    cancelled: { label: "Đã hủy", icon: "cancel", cls: "cancelled" },
    completed: { label: "Đã duyệt", icon: "approved", cls: "approved", note: "Đã qua thời gian đặt" }
  }[status] || { label: "Đã xử lý", icon: "approved", cls: "approved" });

  function render() {
    const keyword = search.value.trim().toLocaleLowerCase("vi");
    const filtered = mockHistoryRequests.filter(item => {
      const haystack = `${item.id} ${item.roomId} ${item.purpose} ${item.course || ""}`.toLocaleLowerCase("vi");
      return !keyword || haystack.includes(keyword);
    });
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    page = Math.min(page, pages);
    const start = (page - 1) * pageSize;
    const rows = filtered.slice(start, start + pageSize);

    body.innerHTML = rows.map(item => {
      const status = statusInfo(item.status);
      return `<tr>
        <td data-label="Mã yêu cầu"><strong class="request-id">${escapeHTML(item.id)}</strong></td>
        <td data-label="Phòng">${escapeHTML(item.roomId)}</td>
        <td data-label="Ngày sử dụng">${escapeHTML(item.dateLabel || item.date)}</td>
        <td data-label="Mục đích">${escapeHTML(item.purpose)}</td>
        <td data-label="Trạng thái"><span class="request-status ${status.cls}">
          <img src="../../assets/images/icons/${status.icon}.png" alt="" class="s04-status-icon">
          <span>${status.label}</span>${status.note ? `<small>${status.note}</small>` : ""}
        </span></td>
        <td data-label="Thao tác"><a class="view-request-button" href="request-detail.html?id=${encodeURIComponent(item.id)}&source=history">Xem chi tiết <img src="../../assets/images/icons/chevron-right.png" alt=""></a></td>
      </tr>`;
    }).join("");

    empty.hidden = filtered.length > 0;
    document.querySelector(".history-table-card .request-table-scroll").hidden = filtered.length === 0;
    resultCount.textContent = filtered.length
      ? `Hiển thị ${start + 1}–${Math.min(start + pageSize, filtered.length)} trong ${filtered.length} kết quả`
      : "Hiển thị 0 trong 0 kết quả";
    document.getElementById("historyPageNumber").textContent = String(page);
    document.getElementById("historyPrev").disabled = page <= 1;
    document.getElementById("historyNext").disabled = page >= pages;
    clear.hidden = !search.value;
  }

  search.addEventListener("input", () => { page = 1; render(); });
  document.getElementById("historySearchButton").addEventListener("click", render);
  clear.addEventListener("click", () => { search.value = ""; page = 1; render(); search.focus(); });
  document.getElementById("historyReset").addEventListener("click", () => { search.value = ""; page = 1; render(); });
  document.getElementById("historyPrev").addEventListener("click", () => { if (page > 1) page--; render(); });
  document.getElementById("historyNext").addEventListener("click", () => { page++; render(); });
  render();
})();