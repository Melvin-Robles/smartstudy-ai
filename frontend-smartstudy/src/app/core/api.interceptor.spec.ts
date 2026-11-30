import { HttpClient, provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { API_BASE_URL } from "./api.config";
import { apiInterceptor } from "./api.interceptor";
import { AuthStore } from "./auth.store";

describe("apiInterceptor: sesión expirada", () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let auth: AuthStore;
  const router = { url: "/documents", navigateByUrl: jasmine.createSpy("navigateByUrl").and.resolveTo(true) };

  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    router.url = "/documents";
    router.navigateByUrl.calls.reset();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting(), { provide: Router, useValue: router }],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthStore);
    auth.login("demo@example.invalid", "password-test").subscribe();
    controller.expectOne(API_BASE_URL + "/auth/session").flush({
      accessToken: "token-demo",
      user: { id: "demo", email: "demo@example.invalid", educationalProfile: "GUIDED" },
    });
  });
  afterEach(() => {
    controller.verify();
  });

  it("limpia la sesión y navega a /login ante un 401 de la API", () => {
    http.get(API_BASE_URL + "/documents").subscribe({ error: () => undefined });
    controller.expectOne(API_BASE_URL + "/documents").flush({ message: "Se requiere un token Bearer." }, { status: 401, statusText: "Unauthorized" });
    expect(auth.token()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledOnceWith("/login", { replaceUrl: true });
  });

  it("no vuelve a navegar si ya está en /login", () => {
    router.url = "/login";
    http.get(API_BASE_URL + "/documents").subscribe({ error: () => undefined });
    controller.expectOne(API_BASE_URL + "/documents").flush({}, { status: 401, statusText: "Unauthorized" });
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it("no redirige por errores que no son 401", () => {
    http.get(API_BASE_URL + "/documents").subscribe({ error: () => undefined });
    controller.expectOne(API_BASE_URL + "/documents").flush({}, { status: 503, statusText: "Service Unavailable" });
    expect(auth.token()).toBe("token-demo");
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
