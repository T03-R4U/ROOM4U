export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function signInRequired() {
  return new ApiError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập lại.');
}

export function dependencyUnavailable() {
  return new ApiError(503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại.');
}
