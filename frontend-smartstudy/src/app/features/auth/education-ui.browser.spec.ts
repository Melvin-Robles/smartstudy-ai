// Browser-only DOM tests, executed by Karma. Not part of the Node logic runner.
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { AuthStore } from "../../core/auth.store";
import { API_BASE_URL } from "../../core/api.config";
import { apiInterceptor } from "../../core/api.interceptor";
import { LoginComponent } from "./login.component";
import { CompleteProfileComponent } from "./complete-profile.component";
import { ArtifactMetadataComponent } from "../../shared/artifact-metadata.component";
import { GeneratedArtifact } from "../../core/models";

describe("Educational UI DOM (Karma browser)", () => {
  let http: HttpTestingController;
  let auth: AuthStore;
  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthStore);
  });
  afterEach(() => {
    http.verify();
    auth.logout();
  });

  it("renders age exclusively in registration mode, sends integer and removes it in login mode", () => {
    const fixture = TestBed.createComponent(LoginComponent);
    spyOn(TestBed.inject(Router), "navigateByUrl").and.resolveTo(true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector("#ageYears")).toBeNull();
    (el.querySelector(".login-signup") as HTMLButtonElement).click();
    fixture.detectChanges();
    const input = el.querySelector("#ageYears") as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(input.type).toBe("number");
    expect(input.min).toBe("1");
    expect(input.max).toBe("120");
    fixture.componentInstance.form.patchValue({ email: "demo@example.invalid", password: "password-test" });
    input.value = "11";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    fixture.detectChanges();
    (el.querySelector("button[type=submit]") as HTMLButtonElement).click();
    const request = http.expectOne(API_BASE_URL + "/auth/register");
    expect(request.request.body.ageYears).toBe(11);
    request.flush({
      accessToken: "token",
      user: { id: "demo", email: "demo@example.invalid", educationalProfile: "GUIDED" },
    });
    fixture.detectChanges();
    (el.querySelector(".login-signup") as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector("#ageYears")).toBeNull();
  });

  it("renders profile completion form and updates the profile only from the backend", () => {
    auth.login("legacy@example.invalid", "password-test").subscribe();
    http
      .expectOne(API_BASE_URL + "/auth/session")
      .flush({
        accessToken: "legacy",
        user: { id: "legacy", email: "legacy@example.invalid", educationalProfile: null },
      });
    const fixture = TestBed.createComponent(CompleteProfileComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector("#profile-age-years") as HTMLInputElement;
    input.value = "12";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    fixture.detectChanges();
    (el.querySelector("button[type=submit]") as HTMLButtonElement).click();
    http
      .expectOne(API_BASE_URL + "/auth/profile")
      .flush({ id: "legacy", email: "legacy@example.invalid", educationalProfile: "ACADEMIC" });
    fixture.detectChanges();
    expect(input.value).toBe("");
    expect(auth.profile()).toBe("ACADEMIC");
  });

  it("renders actual profile, model and skill version of an artifact", () => {
    const fixture = TestBed.createComponent(ArtifactMetadataComponent);
    const artifact: GeneratedArtifact = {
      id: "fixture",
      type: "SUMMARY",
      payload: { summary: "Resumen", keyPoints: ["Punto"], sourceRefs: [{ quote: "Fuente" }] },
      educationalProfile: "GUIDED",
      provider: "ollama",
      model: "fixture:local",
      skillName: "adaptive-study",
      skillVersion: "1.0.0",
      promptVersion: "v1",
      skillHash: "a".repeat(64),
      modelDigest: "b".repeat(64),
      createdAt: "2026-11-27T12:00:00Z",
    };
    fixture.componentRef.setInput("artifact", artifact);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? "";
    expect(text).toContain("Aprendizaje guiado (GUIDED)");
    expect(text).toContain("fixture:local");
    expect(text).toContain("adaptive-study");
    expect(text).toContain("1.0.0");
    expect(text).toContain("a".repeat(64));
  });
});
