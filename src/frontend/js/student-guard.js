// Kiểm tra đăng nhập trước khi tải JavaScript của các trang Student.
import { requireAuth } from "./auth-guard.js";
import { initProfileMenu } from "./profile-menu.js";

const studentPages = {
  "room-search": () => import("./student.js"),
  "my-requests": () => import("./my-requests.js"),
  "request-detail": () => import("./my-requests.js"),
  "history": () => import("./history.js"),
  "room-availability": () => import("./availability.js")
};

async function initStudentPage() {
  const user = await requireAuth();
  if (!user) return;

  // Cập nhật tên, avatar và vai trò từ Firebase + hồ sơ backend.
  initProfileMenu(user, "student");

  const pageName = document.body.dataset.page;
  const loadPage = studentPages[pageName];

  if (!loadPage) {
    console.error("Không xác định được trang Student:", pageName);
    return;
  }

  try {
    await loadPage();
  } catch (error) {
    console.error("Không thể tải trang Student:", error);
  }
}

initStudentPage();
