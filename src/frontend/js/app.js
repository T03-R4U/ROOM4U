// Room4U - S01 Login screen interactions

import {
  signIn,
  getAuthErrorMessage,
  signOutCurrentUser
} from "./auth.js";
import { getMyProfile, ApiError } from "./api.js";

"use strict";

document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const togglePassword = document.getElementById("togglePassword");
  const eyeIcon = document.getElementById("eyeIcon");
  const emailError = document.getElementById("emailError");
  const passwordError = document.getElementById("passwordError");
  const formMessage = document.getElementById("formMessage");

  if (!loginForm) {
    return;
  }

  const loginButton = loginForm.querySelector(".login-button");

  // Hiện / ẩn mật khẩu.
  if (togglePassword && passwordInput && eyeIcon) {
    togglePassword.addEventListener("click", () => {
      const isHidden = passwordInput.type === "password";

      passwordInput.type = isHidden ? "text" : "password";
      togglePassword.setAttribute("aria-pressed", String(isHidden));
      togglePassword.setAttribute(
        "aria-label",
        isHidden ? "Ẩn mật khẩu" : "Hiện mật khẩu"
      );
      eyeIcon.src = isHidden
        ? "assets/images/icon-eye.png"
        : "assets/images/icon-eye-off.png";
    });
  }

  function showMessage(message, type = "error") {
    if (!formMessage) {
      return;
    }

    formMessage.textContent = message;
    formMessage.className = `form-message is-visible is-${type}`;
  }

  function clearMessage() {
    if (!formMessage) {
      return;
    }

    formMessage.textContent = "";
    formMessage.className = "form-message";
  }

  function validateForm() {
    let isValid = true;
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    emailError.textContent = "";
    passwordError.textContent = "";
    clearMessage();

    if (!email) {
      emailError.textContent = "Vui lòng nhập email.";
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailError.textContent = "Email không đúng định dạng.";
      isValid = false;
    }

    if (!password) {
      passwordError.textContent = "Vui lòng nhập mật khẩu.";
      isValid = false;
    }

    return isValid;
  }

  emailInput.addEventListener("input", () => {
    emailError.textContent = "";
    clearMessage();
  });

  passwordInput.addEventListener("input", () => {
    passwordError.textContent = "";
    clearMessage();
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    loginButton.disabled = true;

    const buttonText = loginButton.querySelector("span:first-child");
    if (buttonText) {
      buttonText.textContent = "Đang đăng nhập...";
    }

    showMessage("Đang xác thực tài khoản...", "info");

    let firebaseSignedIn = false;

    try {
      await signIn(emailInput.value.trim(), passwordInput.value);
      firebaseSignedIn = true;

      showMessage("Đang tải thông tin tài khoản Room4U...", "info");

      // Role phải lấy từ hồ sơ backend, không lấy từ dữ liệu do frontend tự đặt.
      const profile = await getMyProfile();
      const role = String(profile?.role || "").trim().toLowerCase();

      if (role === "student") {
        window.location.replace("pages/student/room-search.html");
        return;
      }

      if (role === "administrator") {
        window.location.replace("pages/admin/request-management.html");
        return;
      }

      // Không giữ phiên Firebase nếu tài khoản không có role hợp lệ.
      await signOutCurrentUser();
      firebaseSignedIn = false;
      sessionStorage.clear();

      showMessage(
        "Tài khoản chưa được gán vai trò hợp lệ trong Room4U. Vui lòng liên hệ quản trị viên."
      );
    } catch (error) {
      // Nếu đã đăng nhập Firebase nhưng không lấy/xác thực được profile,
      // đăng xuất trước để tránh giữ lại phiên đăng nhập chưa hoàn chỉnh.
      if (firebaseSignedIn) {
        try {
          await signOutCurrentUser();
          firebaseSignedIn = false;
        } catch (signOutError) {
          console.error("Firebase sign-out failed:", signOutError);
        }

        // Chỉ xóa dữ liệu phiên của tab hiện tại; không xóa localStorage
        // vì Firebase có thể sử dụng cơ chế lưu trữ riêng ở đó.
        sessionStorage.clear();
      }

      const message = error instanceof ApiError
        ? error.message
        : getAuthErrorMessage(error);

      showMessage(message);
      console.error("Room4U login failed:", error);
    } finally {
      loginButton.disabled = false;

      if (buttonText) {
        buttonText.textContent = "Đăng nhập";
      }
    }
  });

  // Múi giờ hiển thị theo thiết kế S01.
  const timezoneText = document.getElementById("timezoneText");

  if (timezoneText) {
    timezoneText.textContent = "Múi giờ: Asia/Ho_Chi_Minh (UTC+07:00)";
  }
});
