export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: { fieldErrors?: Record<string, string>; conflicts?: unknown[] },
  ) {
    super(message);
  }
}

export function invalid(field: string, message = 'Giá trị không hợp lệ.') {
  return new ApiError(422, 'VALIDATION_ERROR', message, { fieldErrors: { [field]: message } });
}

export function forbidden(code = 'FORBIDDEN') {
  return new ApiError(403, code, 'Bạn không có quyền thực hiện thao tác này.');
}

export function notFound() {
  return new ApiError(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên.');
}

export function conflict(code: string, message: string, conflicts?: unknown[]) {
  return new ApiError(409, code, message, conflicts ? { conflicts } : undefined);
}

export function signInRequired() {
  return new ApiError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập lại.');
}

export function dependencyUnavailable() {
  return new ApiError(503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại.');
}
