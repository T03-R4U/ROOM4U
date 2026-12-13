(() => {
  "use strict";
  const init = () => {
    if (document.getElementById("studentLogoutDialog")) return;
    const dialog = document.createElement("dialog");
    dialog.id = "studentLogoutDialog";
    dialog.className = "student-logout-dialog";
    dialog.innerHTML = `
      <form method="dialog" class="student-logout-card">
        <img src="../../assets/images/icons/logout.png" alt="" class="student-logout-icon">
        <h2>Xác nhận đăng xuất</h2>
        <p>Bạn có chắc chắn muốn đăng xuất khỏi hệ thống?</p>
        <div class="student-logout-actions">
          <button type="button" class="student-logout-cancel" data-logout-cancel>Hủy</button>
          <button type="button" class="student-logout-confirm" data-logout-confirm>Đăng xuất</button>
        </div>
      </form>`;
    document.body.append(dialog);

    document.addEventListener("click", event => {
      const trigger = event.target.closest("[data-action='logout']");
      if (trigger) {
        event.preventDefault();
        if (!dialog.open) dialog.showModal();
      }
      if (event.target.closest("[data-logout-cancel]")) dialog.close();
      if (event.target.closest("[data-logout-confirm]")) {
        dialog.close();
        window.location.href = "../../index.html";
      }
    });
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && dialog.open) dialog.close();
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();