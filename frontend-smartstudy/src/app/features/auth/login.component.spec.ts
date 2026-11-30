import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { FormBuilder } from "@angular/forms";
import { AuthStore } from "../../core/auth.store";
import { apiInterceptor } from "../../core/api.interceptor";
import { API_BASE_URL } from "../../core/api.config";
import { LoginComponent } from "./login.component";
import { CompleteProfileComponent } from "./complete-profile.component";

describe("Login and profile form logic (without rendering)", () => {
  let component: LoginComponent;
  let auth: AuthStore;
  let http: HttpTestingController;
  const navigateByUrl = jasmine.createSpy("navigateByUrl").and.resolveTo(true);
  const credentials = { email: "demo@example.invalid", password: "password-test" };
  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
    auth = TestBed.inject(AuthStore);
    http = TestBed.inject(HttpTestingController);
    component = TestBed.runInInjectionContext(() => new LoginComponent());
    component.form.patchValue(credentials);
    navigateByUrl.calls.reset();
  });
  afterEach(() => {
    auth.logout();
    http.verify();
  });

  it("does not require or send age during login", () => {
    expect(component.form.controls.ageYears.disabled).toBeTrue();
    component.submit();
    const request = http.expectOne(API_BASE_URL + "/auth/session");
    expect(request.request.body).toEqual(credentials);
    request.flush({
      accessToken: "token",
      user: { id: "demo", email: credentials.email, educationalProfile: null },
    });
    expect(navigateByUrl).toHaveBeenCalledWith("/dashboard");
  });
  it("requires integer age 1–120 only for registration", () => {
    component.toggleMode();
    expect(component.form.controls.ageYears.enabled).toBeTrue();
    for (const value of [null, 0, 121, 11.5, NaN]) {
      component.form.controls.ageYears.setValue(value);
      component.submit();
      expect(component.form.invalid).toBeTrue();
      http.expectNone(API_BASE_URL + "/auth/register");
    }
    component.form.controls.ageYears.setValue(11);
    expect(component.form.valid).toBeTrue();
    component.submit();
    const request = http.expectOne(API_BASE_URL + "/auth/register");
    expect(request.request.body).toEqual({ ...credentials, ageYears: 11 });
    request.flush({
      accessToken: "token",
      user: { id: "demo", email: credentials.email, educationalProfile: "GUIDED" },
    });
    expect(component.form.controls.ageYears.value).toBeNull();
    expect(navigateByUrl).toHaveBeenCalledWith("/dashboard");
  });
  it("clears the age when returning to sign-in", () => {
    component.toggleMode();
    component.form.controls.ageYears.setValue(12);
    component.toggleMode();
    expect(component.form.controls.ageYears.disabled).toBeTrue();
    expect(component.form.controls.ageYears.value).toBeNull();
    expect(component.form.valid).toBeTrue();
    component.submit();
    http
      .expectOne(API_BASE_URL + "/auth/session")
      .flush({
        accessToken: "token",
        user: { id: "demo", email: credentials.email, educationalProfile: "ACADEMIC" },
      });
  });
  it("completes the legacy profile once and resets the age field", () => {
    auth.login(credentials.email, credentials.password).subscribe();
    http
      .expectOne(API_BASE_URL + "/auth/session")
      .flush({
        accessToken: "token",
        user: { id: "demo", email: credentials.email, educationalProfile: null },
      });
    const pending = TestBed.runInInjectionContext(() => new CompleteProfileComponent());
    pending.ageYears.setValue(12);
    pending.submit();
    const request = http.expectOne(API_BASE_URL + "/auth/profile");
    expect(request.request.body).toEqual({ ageYears: 12 });
    request.flush({ id: "demo", email: credentials.email, educationalProfile: "ACADEMIC" });
    expect(auth.profile()).toBe("ACADEMIC");
    expect(pending.ageYears.value).toBeNull();
  });
});
