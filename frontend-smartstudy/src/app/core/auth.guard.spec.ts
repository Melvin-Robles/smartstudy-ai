import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from "@angular/router";
import { isObservable } from "rxjs";
import { AuthStore } from "./auth.store";
import { authGuard } from "./auth.guard";
import { API_BASE_URL } from "./api.config";
import { apiInterceptor } from "./api.interceptor";

describe("AuthGuard", () => {
  let http: HttpTestingController;
  const redirect = {} as ReturnType<Router["createUrlTree"]>;
  function setup(token: string | null) {
    localStorage.removeItem("smartstudy.accessToken");
    if (token) localStorage.setItem("smartstudy.accessToken", token);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { createUrlTree: () => redirect, url: "/documents", navigateByUrl: jasmine.createSpy("navigateByUrl").and.resolveTo(true) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }
  function guard() {
    return TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }
  afterEach(() => {
    http.verify();
    TestBed.inject(AuthStore).logout();
  });
  it("does not enter protected routes without a JWT", () => {
    setup(null);
    expect(guard()).toBe(redirect);
    http.expectNone(API_BASE_URL + "/auth/me");
  });
  it("waits for /auth/me before letting a restored session see private data", () => {
    setup("restored-token");
    const result = guard();
    expect(isObservable(result)).toBeTrue();
    if (!isObservable(result)) return;
    let resolved: unknown;
    result.subscribe((value) => (resolved = value));
    expect(resolved).toBeUndefined();
    const request = http.expectOne(API_BASE_URL + "/auth/me");
    expect(request.request.headers.get("Authorization")).toBe("Bearer restored-token");
    request.flush({ id: "restored", email: "restored@example.invalid", educationalProfile: "ACADEMIC" });
    expect(resolved).toBeTrue();
    expect(TestBed.inject(AuthStore).profile()).toBe("ACADEMIC");
  });
  it("redirects an expired restored session before showing private content", () => {
    setup("expired");
    const result = guard();
    expect(isObservable(result)).toBeTrue();
    if (!isObservable(result)) return;
    let resolved: unknown;
    result.subscribe((value) => (resolved = value));
    http.expectOne(API_BASE_URL + "/auth/me").flush({}, { status: 401, statusText: "Unauthorized" });
    expect(resolved).toBe(redirect);
    expect(TestBed.inject(AuthStore).token()).toBeNull();
  });
  it("rejects a JWT whose exp claim already passed without calling the API", () => {
    const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 }));
    setup("header." + payload + ".firma");
    expect(guard()).toBe(redirect);
    http.expectNone(API_BASE_URL + "/auth/me");
    expect(TestBed.inject(AuthStore).token()).toBeNull();
  });
});
