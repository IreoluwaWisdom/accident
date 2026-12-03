import type { ApiErrorCode } from "@accident/contracts";

import {
  FriendApiError,
  FriendNetworkError,
  PendingActionConflictError,
  PendingActionNotFoundError,
  PendingActionStorageError,
} from "./room-api-client";

const API_ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  INVALID_REQUEST: "That request could not be understood. Please try again.",
  INVALID_CODE: "That code is not valid for this match. Choose another code.",
  LEVEL_UNAVAILABLE: "That level is not available for friend matches yet.",
  UNAUTHORIZED: "Your secure session expired. Please try again.",
  ROOM_NOT_FOUND: "We couldn't find that room. Check the code and try again.",
  ROOM_FULL: "That room already has two players.",
  ROOM_EXPIRED: "That room has expired. Please create or join a new one.",
  SECRET_LOCKED: "Your secret is already locked for this match.",
  ALREADY_GUESSED: "You've already tried that guess. Choose another one.",
  ROUND_MISMATCH: "The match moved on. Refresh to see the latest round.",
  MATCH_ENDED: "This match has already ended.",
  CONFLICT: "That action no longer matches the room. Refresh and try again.",
  RATE_LIMITED: "Too many requests were sent. Wait a moment, then try again.",
  SERVICE_UNAVAILABLE:
    "Friend matches are temporarily unavailable. Please try again shortly.",
  INTERNAL_ERROR: "Something went wrong on our side. Please try again.",
};

export function friendErrorMessage(error: unknown): string {
  if (error instanceof FriendApiError) {
    return isApiErrorCode(error.code)
      ? API_ERROR_MESSAGES[error.code]
      : "The room request could not be completed. Please try again.";
  }
  if (error instanceof FriendNetworkError) {
    return error.message;
  }
  if (isNamedError(error, "FriendAuthError")) {
    return "We couldn't start a secure session. Check your connection and try again.";
  }
  if (isNamedError(error, "FriendConfigurationError")) {
    return "Friend matches aren't available in this version of the app.";
  }
  if (error instanceof PendingActionConflictError) {
    return "Your previous action is still being confirmed. Retry it first.";
  }
  if (error instanceof PendingActionNotFoundError) {
    return "There is no saved action to retry.";
  }
  if (error instanceof PendingActionStorageError) {
    return "We couldn't safely restore your pending action. Your room was not changed.";
  }
  return "Something went wrong. Please try again.";
}

function isApiErrorCode(code: string): code is ApiErrorCode {
  return Object.hasOwn(API_ERROR_MESSAGES, code);
}

function isNamedError(error: unknown, name: string): error is Error {
  return error instanceof Error && error.name === name;
}
