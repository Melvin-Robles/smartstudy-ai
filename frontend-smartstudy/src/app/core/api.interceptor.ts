import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { catchError, throwError } from "rxjs";
import { AuthStore } from "./auth.store";
import { API_BASE_URL } from "./api.config";

export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthStore);
  const token = auth.token();
  const version = auth.sessionVersion();
  const isApiRequest = request.url === API_BASE_URL || request.url.startsWith(API_BASE_URL + "/");
  const isPublicAuth =
    request.url === API_BASE_URL + "/auth/session" || request.url === API_BASE_URL + "/auth/register";
  const authorized = Boolean(token && isApiRequest && !isPublicAuth);
  const authorizedRequest = authorized
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      // Only a 401 from the current authenticated request can end that session.
      // A local agent failure is translated to 503 by NestJS.
      if (authorized && error instanceof HttpErrorResponse && error.status === 401) {
        auth.clearSessionIfCurrent(version);
      }
      return throwError(() => error);
    }),
  );
};
