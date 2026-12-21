import { getIdToken } from "./auth.js";

// Cấu hình API theo môi trường chạy frontend.
function resolveApiBaseUrl() {
    const hostname = window.location.hostname;

    // Cho phép cấu hình riêng nếu có môi trường khác.
    const customUrl = window.ROOM4U_API_BASE_URL;

    if (customUrl) {
        return customUrl.replace(/\/+$/, "");
    }

    // Local development.
    if (
        hostname === "localhost" ||
        hostname === "127.0.0.1"
    ) {
        return "http://127.0.0.1:3000";
    }

    // Staging trên Vercel.
    if (hostname === "room4u-staging.vercel.app") {
        return "https://room4u-staging-api.onrender.com";
    }

    throw new Error(
        `Chưa cấu hình API cho môi trường: ${hostname}`
    );
}

export const API_BASE_URL = resolveApiBaseUrl();

export class ApiError extends Error {
    constructor({
        message = "Đã xảy ra lỗi khi gọi API.",
        status = 0,
        code = null,
        fieldErrors = {},
        conflicts = [],
        requestId = null,
    } = {}) {
        super(message);

        this.name = "ApiError";
        this.status = status;
        this.code = code;
        this.fieldErrors = fieldErrors;
        this.conflicts = conflicts;
        this.requestId = requestId;
    }
}

/**
 * Hàm gọi API dùng chung.
 * Tự động lấy Firebase ID token và gắn Authorization header.
 */
export async function authenticatedFetch(path, options = {}) {
    if (!path.startsWith("/")) {
        throw new Error("API path phải bắt đầu bằng /");
    }

    const token = await getIdToken();

    if (!token) {
        throw new ApiError({
            message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
            status: 401,
            code: "UNAUTHENTICATED",
        });
    }

    const headers = new Headers(options.headers || {});

    headers.set("Authorization", `Bearer ${token}`);

    if (
        options.body &&
        !(options.body instanceof FormData) &&
        !headers.has("Content-Type")
    ) {
        headers.set("Content-Type", "application/json");
    }

    let response;

    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers,
            signal: AbortSignal.timeout(15000),
        });
    } catch (error) {
        throw new ApiError({
            code: error.name === "TimeoutError" ? "REQUEST_TIMEOUT" : "CONNECTION_FAILED",
            message: error.name === "TimeoutError" ? "Máy chủ phản hồi quá chậm. Vui lòng thử lại."
                : "Không thể kết nối đến máy chủ. Hãy kiểm tra backend.",
        });
    }

    if (response.status === 204) {
        return null;
    }

    let data = null;

    try {
        data = await response.json();
    } catch (error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            throw new ApiError({ code: "REQUEST_TIMEOUT", message: "Máy chủ phản hồi quá chậm." });
        }
        data = null;
    }

    if (!response.ok) {
        const error = data?.error || {};

        throw new ApiError({
            message: error.message || "Yêu cầu không thành công.",
            status: response.status,
            code: error.code || null,
            fieldErrors: error.fieldErrors || {},
            conflicts: error.conflicts || [],
            requestId: error.requestId || null,
        });
    }

    return data;
}

function buildQuery(params = {}) {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") {
            return;
        }

        if (key === "equipmentCodes" && Array.isArray(value)) {
            value.forEach(code => query.append(key, code));
            return;
        }

        query.set(key, String(value));
    });

    const result = query.toString();
    return result ? `?${result}` : "";
}

function jsonBody(data) {
    return JSON.stringify(data);
}

// ==========================================
// PROFILE
// ==========================================

export function getMyProfile() {
    return authenticatedFetch("/api/v1/me");
}

// ==========================================
// STUDENT + ROOM
// ==========================================

export function getRooms(params = {}) {
    return authenticatedFetch(
        `/api/v1/rooms${buildQuery(params)}`
    );
}

export function getRoomSchedule(roomId, date) {
    return authenticatedFetch(
        `/api/v1/rooms/${encodeURIComponent(roomId)}/schedule${buildQuery({ date })}`
    );
}

export function getRoomDetail(roomId) {
    return authenticatedFetch(
        `/api/v1/rooms/${encodeURIComponent(roomId)}`
    );
}

export function createRequest(data) {
    return authenticatedFetch("/api/v1/requests", {
        method: "POST",
        body: jsonBody(data),
    });
}

export function getMyRequests(params = {}) {
    return authenticatedFetch(
        `/api/v1/requests/mine${buildQuery(params)}`
    );
}

export function getRequestDetail(requestId) {
    return authenticatedFetch(
        `/api/v1/requests/${encodeURIComponent(requestId)}`
    );
}

export function cancelRequest(requestId, reason = null) {
    const options = {
        method: "POST",
    };

    if (reason !== null) {
        options.body = jsonBody({ reason });
    }

    return authenticatedFetch(
        `/api/v1/requests/${encodeURIComponent(requestId)}/cancel`,
        options
    );
}

// ==========================================
// ADMIN - REQUESTS
// ==========================================

export function getAdminRequests(params = {}) {
    return authenticatedFetch(
        `/api/v1/admin/requests${buildQuery(params)}`
    );
}

export function approveRequest(requestId) {
    return authenticatedFetch(
        `/api/v1/admin/requests/${encodeURIComponent(requestId)}/approve`,
        { method: "POST" }
    );
}

export function rejectRequest(requestId, reason) {
    return authenticatedFetch(
        `/api/v1/admin/requests/${encodeURIComponent(requestId)}/reject`,
        {
            method: "POST",
            body: jsonBody({ reason }),
        }
    );
}

// ==========================================
// ADMIN - ROOM MANAGEMENT
// ==========================================

export function getAdminRooms(params = {}) {
    return authenticatedFetch(
        `/api/v1/admin/rooms${buildQuery(params)}`
    );
}

export function createRoom(data) {
    return authenticatedFetch("/api/v1/admin/rooms", {
        method: "POST",
        body: jsonBody(data),
    });
}

export function updateRoom(roomId, data) {
    return authenticatedFetch(
        `/api/v1/admin/rooms/${encodeURIComponent(roomId)}`,
        {
            method: "PATCH",
            body: jsonBody(data),
        }
    );
}

export function suspendRoom(roomId) {
    return authenticatedFetch(
        `/api/v1/admin/rooms/${encodeURIComponent(roomId)}/suspend`,
        { method: "POST" }
    );
}

export function resumeRoom(roomId) {
    return authenticatedFetch(
        `/api/v1/admin/rooms/${encodeURIComponent(roomId)}/resume`,
        { method: "POST" }
    );
}

// ==========================================
// ADMIN - MAINTENANCE
// ==========================================

export function getRoomMaintenance(roomId, params = {}) {
    return authenticatedFetch(
        `/api/v1/admin/rooms/${encodeURIComponent(roomId)}/maintenance${buildQuery(params)}`
    );
}

export function createMaintenance(roomId, data) {
    return authenticatedFetch(
        `/api/v1/admin/rooms/${encodeURIComponent(roomId)}/maintenance`,
        {
            method: "POST",
            body: jsonBody(data),
        }
    );
}

export function removeMaintenance(maintenanceId) {
    return authenticatedFetch(
        `/api/v1/admin/maintenance/${encodeURIComponent(maintenanceId)}/remove`,
        { method: "POST" }
    );
}

export function getMaintenanceList(params = {}) {
    return authenticatedFetch(
        `/api/v1/admin/maintenance${buildQuery(params)}`
    );
}

export function getAvailabilitySummary(params = {}) {
    return authenticatedFetch(
        `/api/v1/admin/availability/summary${buildQuery(params)}`
    );
}

export function getRoomUsage(from, to) {
    return authenticatedFetch("/api/v1/admin/availability/usage" + buildQuery({ from, to }));
}
