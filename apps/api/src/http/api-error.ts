import type { ApiErrorCode } from "@accident/contracts";

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiError(
  code: ApiErrorCode,
  status: number,
  message: string,
): ApiError {
  return new ApiError(code, status, message);
}
