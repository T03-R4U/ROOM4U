import { getMyProfile } from "./api.js";
import { observeAuthState } from "./auth.js";

function waitForAuthState() {
  return new Promise((resolve) => {
    const unsubscribe = observeAuthState((user) => {
      unsubscribe();
      resolve(user);
    });
  });
}


export async function requireAuth(
  loginUrl = "../../index.html"
) {
  // 1. Kiểm tra Firebase Authentication
  const user = await waitForAuthState();

  if (!user) {
    window.location.replace(loginUrl);
    return null;
  }

  try {
    // 2. Xác nhận tài khoản và lấy role từ backend
    const profile = await getMyProfile();
    if (!["Student", "Administrator"].includes(profile?.role)) {
      alert("Tài khoản chưa được gán vai trò hợp lệ trong Room4U.");
      window.location.replace(loginUrl);
      return null;
    }

    // Giữ nguyên Firebase user, đồng thời trả thêm profile
    return {
      ...user,
      profile
    };

  } catch (error) {
    console.error("Không thể xác thực với Room4U API:", {
      status: error.status,
      code: error.code,
      requestId: error.requestId,
      message: error.message
    });

    if (error.status === 401) {
      window.location.replace(loginUrl);
      return null;
    }

    // Không cho phép tải trang nghiệp vụ nếu backend chưa xác nhận
    document.documentElement.classList.remove("auth-ready");

    const message = error.status === 403
      ? "Tài khoản chưa được cấp quyền truy cập Room4U."
      : "Không thể xác minh tài khoản với máy chủ Room4U. Vui lòng thử lại.";

    alert(message);
    window.location.replace(loginUrl);
    return null;
  }
}
