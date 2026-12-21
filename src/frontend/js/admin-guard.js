
import { requireAuth } from "./auth-guard.js";
import { initProfileMenu } from "./profile-menu.js";

const adminPages = {
  "request-management": () => import("./admin-requests.js"),
  "request-detail": () => import("./admin-request-detail.js"),
  "room-management": () => import("./admin-room-management.js"),
  "availability-maintenance": () =>
    import("./admin-availability-maintenance.js")
};

async function initAdminPage() {
  const user = await requireAuth();
  if (!user) return;

  // Chỉ cho phép tài khoản Administrator truy cập Admin.
  if (user.profile?.role !== "Administrator") {
    document.documentElement.classList.remove("auth-ready");

    alert("Bạn không có quyền truy cập trang quản trị.");

    window.location.replace(
      "../student/room-search.html"
    );
    return;
  }

  // Chỉ khởi tạo giao diện sau khi xác nhận đúng role.
  document.documentElement.classList.add("auth-ready");
  initProfileMenu(user, "admin");

  const pageName = document.body.dataset.page;
  const loadPage = adminPages[pageName];

  if (!loadPage) {
    console.error("Không xác định được trang Admin:", pageName);
    return;
  }

  try {
    await loadPage();
  } catch (error) {
    console.error("Không thể tải trang Admin:", error);
  }
}

initAdminPage();
