// Room4U - Backend API service
// Backend README (#66): GET /api/v1/me requires a Firebase ID token.

import { getIdToken } from "./auth.js";

// Change this value if the backend runs on another host or port.
// Backend default from README: http://127.0.0.1:3000
export const API_BASE_URL = "http://127.0.0.1:3000";

export class ApiError extends Error {
  constructor(message, { status = 0, code = "API_ERROR", requestId = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

async function readErrorPayload(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Send an authenticated request to the Room4U backend.
 * A fresh Firebase ID token is obtained before every request.
 */
export async function authenticatedFetch(path, options = {}) {
  if (!path.startsWith("/")) {
    throw new TypeError("API path phải bắt đầu bằng dấu '/'.");
  }

  const token = await getIdToken();
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${token}`);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers
    });
  } catch (error) {
    throw new ApiError(
      "Không thể kết nối máy chủ Room4U. Vui lòng kiểm tra backend và thử lại.",
      { code: "NETWORK_ERROR" }
    );
  }

  if (!response.ok) {
    const payload = await readErrorPayload(response);
    const errorInfo = payload?.error || {};

    if (response.status === 401) {
      throw new ApiError(
        errorInfo.message || "Vui lòng đăng nhập lại.",
        {
          status: 401,
          code: errorInfo.code || "UNAUTHENTICATED",
          requestId: errorInfo.requestId || null
        }
      );
    }

    if (response.status === 503) {
      throw new ApiError(
        errorInfo.message || "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại.",
        {
          status: 503,
          code: errorInfo.code || "SERVICE_UNAVAILABLE",
          requestId: errorInfo.requestId || null
        }
      );
    }

    throw new ApiError(
      errorInfo.message || `Yêu cầu thất bại (HTTP ${response.status}).`,
      {
        status: response.status,
        code: errorInfo.code || "API_ERROR",
        requestId: errorInfo.requestId || null
      }
    );
  }

  if (response.status === 204) return null;
  return response.json();
}

/** Get the signed-in Room4U profile and role from PostgreSQL via the backend. */
export async function getMyProfile() {
  return authenticatedFetch("/api/v1/me", { method: "GET" });
}


/**
 * Get rooms from Room4U backend.
 * Supports date, groupSize, equipmentCodes and pagination.
 */
export async function getRooms(params = {}) {
  const query = new URLSearchParams();

  if (params.date) {
    query.set("date", params.date);
  }

  if (params.groupSize !== undefined && params.groupSize !== null && params.groupSize !== "") {
    query.set("groupSize", String(params.groupSize));
  }

  if (Array.isArray(params.equipmentCodes)) {
    params.equipmentCodes.forEach(code => {
      query.append("equipmentCodes", code);
    });
  }

  query.set("page", String(params.page ?? 1));
  query.set("pageSize", String(params.pageSize ?? 20));

  return authenticatedFetch(
    `/api/v1/rooms?${query.toString()}`,
    { method: "GET" }
  );
}

