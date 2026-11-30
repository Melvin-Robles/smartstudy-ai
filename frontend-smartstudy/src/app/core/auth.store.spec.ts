import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { API_BASE_URL } from "./api.config";
import { apiInterceptor } from "./api.interceptor";
import { AuthStore } from "./auth.store";

const user = (id: string, educationalProfile: "GUIDED" | "ACADEMIC" | null) => ({
  id,
  email: id + "@example.invalid",
  educationalProfile,
});
const session = (id: string, educationalProfile: "GUIDED" | "ACADEMIC" | null) => ({
  accessToken: "token-" + id,
  user: user(id, educationalProfile),
});

describe("AuthStore and API interceptor", () => {
  let auth: AuthStore;
  let http: HttpTestingController;
  const navigateByUrl = jasmine.createSpy("navigateByUrl").and.resolveTo(true);
  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    navigateByUrl.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { url: "/documents", navigateByUrl } },
      ],
    });
    auth = TestBed.inject(AuthStore);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    auth.clearSession();
  });
  function login(id = "first", profile: "GUIDED" | "ACADEMIC" | null = "GUIDED") {
    auth.login(id + "@example.invalid", "password-test").subscribe();
    const request = http.expectOne(API_BASE_URL + "/auth/session");
    expect(request.request.body).toEqual({ email: id + "@example.invalid", password: "password-test" });
    expect(request.request.headers.has("Authorization")).toBeFalse();
    request.flush(session(id, profile));
  }
  it("sends age only on registration and trusts only the returned profile", () => {
    auth.register("first@example.invalid", "password-test", 11).subscribe();
    const request = http.expectOne(API_BASE_URL + "/auth/register");
    expect(request.request.body).toEqual({
      email: "first@example.invalid",
      password: "password-test",
      ageYears: 11,
    });
    request.flush(session("first", "GUIDED"));
    expect(auth.user()?.educationalProfile).toBe("GUIDED");
    expect(localStorage.getItem("smartstudy.accessToken")).toBe("token-first");
    expect(JSON.stringify(auth.user())).not.toContain("ageYears");
    auth.logout();
    login("second", "ACADEMIC");
    expect(auth.user()?.educationalProfile).toBe("ACADEMIC");
  });
  it("completes an old account with PATCH, without replacing JWT or sending a chosen profile", () => {
    login("legacy", null);
    auth.completeProfile(12).subscribe();
    const request = http.expectOne(API_BASE_URL + "/auth/profile");
    expect(request.request.method).toBe("PATCH");
    expect(request.request.body).toEqual({ ageYears: 12 });
    expect(request.request.headers.get("Authorization")).toBe("Bearer token-legacy");
    request.flush(user("legacy", "ACADEMIC"));
    expect(auth.user()?.educationalProfile).toBe("ACADEMIC");
    expect(auth.token()).toBe("token-legacy");
  });
  it("does not allow late restore to restore a logged-out identity or overwrite the next identity", () => {
    login();
    auth.restoreSession(true).subscribe();
    const pending = http.expectOne(API_BASE_URL + "/auth/me");
    auth.logout();
    login("second", "ACADEMIC");
    if (!pending.cancelled) pending.flush(user("first", "GUIDED"));
    expect(auth.user()?.id).toBe("second");
    expect(auth.token()).toBe("token-second");
  });
  it("does not accept a late login after a newer login", () => {
    auth.login("first@example.invalid", "password-test").subscribe();
    const old = http.expectOne(API_BASE_URL + "/auth/session");
    login("second", "ACADEMIC");
    if (!old.cancelled) old.flush(session("first", "GUIDED"));
    expect(auth.user()?.id).toBe("second");
    expect(auth.token()).toBe("token-second");
  });
  it("does not let a delayed protected 401 invalidate the next session", () => {
    login();
    auth.restoreSession(true).subscribe();
    const old = http.expectOne(API_BASE_URL + "/auth/me");
    auth.logout();
    login("second", "ACADEMIC");
    if (!old.cancelled) old.flush({}, { status: 401, statusText: "Unauthorized" });
    expect(auth.user()?.id).toBe("second");
    expect(auth.token()).toBe("token-second");
  });
  it("does not revert the profile when an older restore response precedes completion", () => {
    login("legacy", null);
    auth.restoreSession(true).subscribe();
    const stale = http.expectOne(API_BASE_URL + "/auth/me");
    auth.completeProfile(12).subscribe();
    http.expectOne(API_BASE_URL + "/auth/profile").flush(user("legacy", "ACADEMIC"));
    stale.flush(user("legacy", null));
    expect(auth.profile()).toBe("ACADEMIC");
    expect(auth.token()).toBe("token-legacy");
  });
  it("does not accept a different identity on forced restoration of a current JWT", () => {
    login();
    auth.restoreSession(true).subscribe();
    http.expectOne(API_BASE_URL + "/auth/me").flush(user("different", "ACADEMIC"));
    expect(auth.user()).toBeNull();
    expect(auth.token()).toBeNull();
  });
  it("clears current authenticated session on an authoritative 401", () => {
    login();
    auth.restoreSession(true).subscribe();
    http.expectOne(API_BASE_URL + "/auth/me").flush({}, { status: 401, statusText: "Unauthorized" });
    expect(auth.token()).toBeNull();
    expect(auth.user()).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledWith("/login", { replaceUrl: true });
  });
  it("redirects to /login when a protected request returns 401 (expired token)", () => {
    login();
    auth.restoreSession(true).subscribe();
    http.expectOne(API_BASE_URL + "/auth/me").flush({ message: "Token inválido o expirado." }, { status: 401, statusText: "Unauthorized" });
    expect(navigateByUrl).toHaveBeenCalledTimes(1);
  });
  it("does not redirect for invalid credentials in the login request", () => {
    auth.login("demo@example.invalid", "incorrecta").subscribe({ error: () => undefined });
    http.expectOne(API_BASE_URL + "/auth/session").flush({ message: "Correo o contraseña inválidos." }, { status: 401, statusText: "Unauthorized" });
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
