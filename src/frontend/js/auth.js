// Room4U - Firebase Authentication service 

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import { auth, isFirebaseConfigured } from "./firebase-config.js";

function ensureFirebaseConfigured() {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase chưa được cấu hình. Vui lòng điền Firebase Web App Config trong js/firebase-config.js."
    );
  }
}

/** Sign in with the account provisioned in the Room4U Firebase test project. */
export async function signIn(email, password) {
  ensureFirebaseConfigured();

  const normalizedEmail = String(email ?? "").trim();
  if (!normalizedEmail || !password) {
    throw new Error("Vui lòng nhập email và mật khẩu.");
  }

  const credential = await signInWithEmailAndPassword(
    auth,
    normalizedEmail,
    password
  );

  return credential.user;
}

/** Return a fresh Firebase ID token for the currently signed-in user. */

/** Wait until Firebase restores the authentication state. */
function waitForAuthUser() {
  return new Promise(resolve => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      unsubscribe();
      resolve(user);
    });
  });
}

/** Return a fresh Firebase ID token for the currently signed-in user. */
export async function getIdToken(user = auth.currentUser, forceRefresh = false) {
  ensureFirebaseConfigured();

  const currentUser = user || await waitForAuthUser();

  if (!currentUser) {
    throw new Error("Bạn chưa đăng nhập. Vui lòng đăng nhập lại.");
  }

  return currentUser.getIdToken(forceRefresh);
}


/** Sign out from Firebase. UI cleanup and redirect are handled by logout.js. */
export async function signOutCurrentUser() {
  ensureFirebaseConfigured();
  await signOut(auth);
}

/** Get the current Firebase user, or null when signed out. */
export function getCurrentUser() {
  return auth.currentUser;
}

/** Subscribe to Firebase authentication state changes. */
export function observeAuthState(callback) {
  if (typeof callback !== "function") {
    throw new TypeError("observeAuthState yêu cầu một callback function.");
  }

  return onAuthStateChanged(auth, callback);
}

/** Convert common Firebase login errors into Vietnamese UI messages. */
export function getAuthErrorMessage(error) {
  const code = error?.code;

  const messages = {
    "auth/invalid-email": "Email không đúng định dạng.",
    "auth/user-disabled": "Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.",
    "auth/user-not-found": "Email hoặc mật khẩu không chính xác.",
    "auth/wrong-password": "Email hoặc mật khẩu không chính xác.",
    "auth/invalid-credential": "Email hoặc mật khẩu không chính xác.",
    "auth/too-many-requests": "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.",
    "auth/network-request-failed": "Không thể kết nối Firebase. Vui lòng kiểm tra mạng và thử lại.",
    "auth/operation-not-allowed": "Firebase chưa bật phương thức đăng nhập Email/Password.",
    "auth/invalid-api-key": "Firebase Web App Config không hợp lệ. Vui lòng kiểm tra cấu hình."
  };

  return messages[code] || error?.message || "Đăng nhập thất bại. Vui lòng thử lại.";
}
