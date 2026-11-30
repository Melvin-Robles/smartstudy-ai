import { HttpClient } from "@angular/common/http";
import { Injectable, computed, inject, signal } from "@angular/core";
import {
  Observable,
  Subject,
  catchError,
  defaultIfEmpty,
  defer,
  distinctUntilChanged,
  filter,
  map,
  of,
  startWith,
  takeUntil,
  tap,
  throwError,
} from "rxjs";
import { API_BASE_URL } from "./api.config";
import { AuthResponse, AuthenticatedUser, EducationalProfile } from "./models";
import { StudyOperationError } from "./ui-error";

@Injectable({ providedIn: "root" })
export class AuthStore {
  private readonly http = inject(HttpClient);
  private readonly tokenKey = "smartstudy.accessToken";
  private readonly tokenState = signal<string | null>(this.readToken());
  private readonly userState = signal<AuthenticatedUser | null>(null);
  private readonly sessionChanged = new Subject<void>();
  private readonly profileChanged = new Subject<EducationalProfile | null>();
  private epoch = 0;

  readonly token = this.tokenState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.token()));
  readonly profile = computed(() => this.user()?.educationalProfile ?? null);
  readonly sessionChanges$ = this.sessionChanged.asObservable();
  readonly profileChanges$ = defer(() =>
    this.profileChanged.pipe(startWith(this.profile()), distinctUntilChanged()),
  );

  sessionVersion(): number {
    return this.epoch;
  }
  isCurrentSession(version: number): boolean {
    return this.epoch === version;
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.authenticate("session", { email, password });
  }

  register(email: string, password: string, ageYears: number): Observable<AuthResponse> {
    return this.authenticate("register", { email, password, ageYears });
  }

  private authenticate(path: string, body: object): Observable<AuthResponse> {
    return defer(() => {
      // A new authentication intent invalidates pending responses and all previous data.
      this.clearSession();
      const version = this.epoch;
      return this.http.post<AuthResponse>(`${API_BASE_URL}/auth/${path}`, body).pipe(
        filter(() => this.isCurrentSession(version)),
        map((response) => ({ accessToken: response.accessToken, user: this.publicUser(response.user) })),
        tap((response) => this.setSession(response)),
      );
    });
  }

  restoreSession(force = false): Observable<AuthenticatedUser | null> {
    return defer(() => {
      if (!this.token()) return of(null);
      if (!force && this.user()) return of(this.user());
      const version = this.epoch;
      return this.http.get<AuthenticatedUser>(`${API_BASE_URL}/auth/me`).pipe(
        takeUntil(this.sessionChanges$),
        filter(() => this.isCurrentSession(version)),
        map((user) => {
          const confirmed = this.publicUser(user);
          const previous = this.user();
          if (
            previous &&
            (previous.id !== confirmed.id ||
              (previous.educationalProfile &&
                confirmed.educationalProfile &&
                previous.educationalProfile !== confirmed.educationalProfile))
          ) {
            throw new StudyOperationError("La identidad recibida no coincide con la sesión.");
          }
          // A slow restore may predate successful profile completion.
          return previous?.educationalProfile && confirmed.educationalProfile === null ? previous : confirmed;
        }),
        tap((user) => this.updateUser(user)),
        catchError(() => {
          if (this.isCurrentSession(version)) this.clearSession();
          return of(null);
        }),
        defaultIfEmpty(null),
      );
    });
  }

  completeProfile(ageYears: number): Observable<AuthenticatedUser> {
    const version = this.epoch;
    const previous = this.user();
    return defer(() => {
      if (
        !this.isCurrentSession(version) ||
        !previous ||
        previous.educationalProfile !== null ||
        this.user()?.educationalProfile !== null
      ) {
        return throwError(() => new StudyOperationError("El perfil educativo no está pendiente."));
      }
      return this.http.patch<AuthenticatedUser>(`${API_BASE_URL}/auth/profile`, { ageYears }).pipe(
        takeUntil(this.sessionChanges$),
        filter(() => this.isCurrentSession(version)),
        map((user) => {
          const current = this.publicUser(user);
          if (current.id !== previous.id || current.educationalProfile === null) {
            throw new StudyOperationError("No se pudo confirmar el perfil educativo.");
          }
          return current;
        }),
        tap((user) => this.updateUser(user)),
      );
    });
  }

  logout(): void {
    this.clearSession();
  }

  /**
   * Falso solo si el token ya venció según su claim `exp`. Un token ausente es inválido; uno que no se pueda
   * decodificar se deja a la API (autoridad de validación), que responderá 401 si corresponde.
   */
  hasValidToken(): boolean {
    const token = this.token();
    if (!token) return false;
    try {
      const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown };
      return typeof payload.exp !== "number" || payload.exp * 1000 > Date.now();
    } catch {
      return true;
    }
  }

  clearSessionIfCurrent(version: number): void {
    if (this.isCurrentSession(version)) this.clearSession();
  }

  clearSession(): void {
    this.transition(null, null);
  }

  private setSession(response: AuthResponse): void {
    if (typeof response.accessToken !== "string" || !response.accessToken) {
      throw new StudyOperationError("No se pudo confirmar la sesión.");
    }
    this.transition(response.accessToken, response.user);
  }

  private transition(token: string | null, user: AuthenticatedUser | null): void {
    this.epoch++;
    try {
      if (token === null) localStorage.removeItem(this.tokenKey);
      else localStorage.setItem(this.tokenKey, token);
    } catch {
      /* Session remains usable in memory when browser storage is unavailable. */
    }
    this.tokenState.set(token);
    this.userState.set(user);
    // Synchronous notification: cancel old requests and wipe the study cache immediately.
    this.sessionChanged.next();
    this.profileChanged.next(this.profile());
  }

  private updateUser(user: AuthenticatedUser): void {
    this.userState.set(user);
    this.profileChanged.next(user.educationalProfile);
  }

  private publicUser(user: AuthenticatedUser): AuthenticatedUser {
    if (
      !user?.id ||
      typeof user.email !== "string" ||
      (user.educationalProfile !== null &&
        user.educationalProfile !== "GUIDED" &&
        user.educationalProfile !== "ACADEMIC")
    ) {
      throw new StudyOperationError("No se pudo confirmar la identidad educativa.");
    }
    return { id: user.id, email: user.email, educationalProfile: user.educationalProfile };
  }

  private readToken(): string | null {
    try {
      return typeof localStorage === "undefined" ? null : localStorage.getItem(this.tokenKey);
    } catch {
      return null;
    }
  }
}
