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

  // Cập nhật tên, avatar và vai trò từ Firebase + hồ sơ backend.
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
