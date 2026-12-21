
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

  // Chỉ cho phép tài khoản Student truy cập Student.
  if (user.profile?.role !== "Student") {
    document.documentElement.classList.remove("auth-ready");

    alert("Bạn không có quyền truy cập trang sinh viên.");

    window.location.replace(
      "../admin/request-management.html"
    );
    return;
  }

  document.documentElement.classList.add("auth-ready");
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
