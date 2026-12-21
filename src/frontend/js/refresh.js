// Poll only the visible screen. Keep open forms, confirmations and filters intact.
export function editing() {
  return document.hidden || Boolean(document.querySelector(
    "dialog[open], #maintenanceModal:not(.hidden)"
  ));
}

export function watchUpdates(refresh, delay = 10000) {
  let running = false;
  let timer;
  async function tick() {
    if (running) return;
    clearTimeout(timer);
    if (document.hidden) return;
    running = true;
    try {
      if (!editing()) await refresh();
    } catch (error) {
      console.warn("Chưa cập nhật được dữ liệu. Sẽ thử lại.", error);
    } finally {
      running = false;
      if (!document.hidden) timer = setTimeout(tick, delay);
    }
  }

  document.addEventListener("visibilitychange", tick);
  window.addEventListener("pageshow", event => { if (event.persisted) tick(); });
  timer = setTimeout(tick, delay);
}
