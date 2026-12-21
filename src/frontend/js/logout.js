
import { signOutCurrentUser } from "./auth.js";

(() => {
  "use strict";

  let isLoggingOut = false;

  function initLogout() {
    const dialog =
      document.querySelector("[data-logout-dialog]") ||
      document.getElementById("studentLogoutDialog") ||
      document.getElementById("logoutDialog");

    if (!dialog) {
      console.warn("Không tìm thấy Logout dialog.");
      return;
    }

    const confirmButton =
      dialog.querySelector("[data-logout-confirm]") ||
      document.getElementById("confirmLogout");

    if (!confirmButton) {
      console.warn("Không tìm thấy nút xác nhận Logout.");
      return;
    }

    // Mở dialog Logout
    document.addEventListener("click", (event) => {
      const trigger = event.target.closest(
        "[data-action='logout'], [data-logout]"
      );

      if (trigger) {
        event.preventDefault();

        if (!dialog.open) {
          dialog.showModal();
        }

        return;
      }

      // Đóng dialog khi nhấn Hủy
      const cancelButton = event.target.closest(
        "[data-logout-cancel], #cancelLogout"
      );

      if (cancelButton) {
        dialog.close();
      }
    });

    // Xác nhận Logout
    confirmButton.addEventListener("click", async (event) => {
      event.preventDefault();

      if (isLoggingOut) return;

      isLoggingOut = true;
      confirmButton.disabled = true;
      confirmButton.textContent = "Đang đăng xuất...";

      try {
        // 1. Chờ Firebase đăng xuất hoàn tất
        await signOutCurrentUser();

        // 2. Xóa dữ liệu phiên riêng tư của ứng dụng
        sessionStorage.removeItem("room4u_profile");
        sessionStorage.removeItem("room4u_role");

        // 3. Chuyển về trang Login sau khi hoàn tất
        window.location.replace(new URL("../index.html", import.meta.url).href);

      } catch (error) {
        console.error("Logout failed:", error);

        alert("Đăng xuất thất bại. Vui lòng thử lại.");

        isLoggingOut = false;
        confirmButton.disabled = false;
        confirmButton.textContent = "Đăng xuất";
      }
    });

    // Đóng dialog khi click bên ngoài
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLogout);
  } else {
    initLogout();
  }
})();
