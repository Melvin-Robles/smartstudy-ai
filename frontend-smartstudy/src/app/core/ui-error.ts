import { HttpErrorResponse } from "@angular/common/http";

export class StudyOperationError extends Error {}

export function uiError(error: unknown, fallback = "No se pudo completar la operación."): string {
  if (error instanceof StudyOperationError) return error.message;
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const body: unknown = error.error;
  const message = typeof body === "object" && body !== null && "message" in body ? body.message : null;
  return typeof message === "string" ? message : fallback;
}
