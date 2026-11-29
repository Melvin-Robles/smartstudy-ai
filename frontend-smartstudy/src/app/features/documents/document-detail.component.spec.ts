import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { API_BASE_URL } from "../../core/api.config";
import { apiInterceptor } from "../../core/api.interceptor";
import { AuthStore } from "../../core/auth.store";
import { DocumentDetailComponent } from "./document-detail.component";
import { GeneratedArtifact } from "../../core/models";

const stamp = "2026-11-27T12:00:00.000Z";
const doc = (id: string) => ({
  id,
  originalName: id + ".txt",
  mimeType: "text/plain",
  sizeBytes: 100,
  status: "READY",
  failureReason: null,
  createdAt: stamp,
  updatedAt: stamp,
});
const summary = (id: string): GeneratedArtifact => ({
  id,
  type: "SUMMARY",
  payload: { summary: "Resumen " + id, keyPoints: ["Punto"], sourceRefs: [{ quote: "Cita " + id }] },
  educationalProfile: "GUIDED",
  provider: "ollama",
  model: "fixture:local",
  skillName: "adaptive-study",
  skillVersion: "1.0.0",
  skillHash: "a".repeat(64),
  modelDigest: "b".repeat(64),
  promptVersion: "v1",
  createdAt: stamp,
});
const cards = (id: string): GeneratedArtifact => ({
  ...summary(id),
  type: "FLASHCARDS",
  payload: {
    flashcards: [
      {
        question: "Pregunta " + id,
        answer: "Respuesta " + id,
        explanation: "Explicación " + id,
        sourceRef: { quote: "Cita " + id },
      },
    ],
  },
});

describe("Document detail logic (without rendering)", () => {
  let component: DocumentDetailComponent;
  let auth: AuthStore;
  let http: HttpTestingController;
  let route: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    route = new BehaviorSubject(convertToParamMap({ id: "a" }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: route.asObservable(), snapshot: { paramMap: route.value } },
        },
        {
          provide: Router,
          useValue: { navigateByUrl: jasmine.createSpy("navigateByUrl").and.resolveTo(true) },
        },
      ],
    });
    auth = TestBed.inject(AuthStore);
    http = TestBed.inject(HttpTestingController);
    component = TestBed.runInInjectionContext(() => new DocumentDetailComponent());
  });
  afterEach(() => {
    auth.logout();
    http.verify();
  });
  function login(profile: "GUIDED" | null = "GUIDED") {
    auth.login("demo@example.invalid", "password-test").subscribe();
    http
      .expectOne(API_BASE_URL + "/auth/session")
      .flush({
        accessToken: "token",
        user: { id: "demo", email: "demo@example.invalid", educationalProfile: profile },
      });
  }
  it("displays only current document artifact metadata and exact practice target after route changes", () => {
    login();
    component.ngOnInit();
    http.expectOne(API_BASE_URL + "/documents/a").flush(doc("a"));
    http.expectOne(API_BASE_URL + "/documents/a/artifacts").flush([summary("sum-a"), cards("card-a")]);
    expect(component.summaryArtifact()?.id).toBe("sum-a");
    expect(component.practiceParams()).toEqual({ documentId: "a", artifactId: "card-a" });
    route.next(convertToParamMap({ id: "b" }));
    expect(component.summaryArtifact()).toBeUndefined();
    http.expectOne(API_BASE_URL + "/documents/b").flush(doc("b"));
    http.expectOne(API_BASE_URL + "/documents/b/artifacts").flush([summary("sum-b"), cards("card-b")]);
    expect(component.summaryArtifact()?.id).toBe("sum-b");
    expect(
      component
        .visibleArtifacts()
        .map((item) => [item.id, item.educationalProfile, item.model, item.skillVersion]),
    ).toEqual([
      ["sum-b", "GUIDED", "fixture:local", "1.0.0"],
      ["card-b", "GUIDED", "fixture:local", "1.0.0"],
    ]);
    expect(component.practiceParams()).toEqual({ documentId: "b", artifactId: "card-b" });
  });
  it("does not request or generate material before legacy profile completion", () => {
    login(null);
    component.ngOnInit();
    http.expectOne(API_BASE_URL + "/documents/a").flush(doc("a"));
    http.expectNone(API_BASE_URL + "/documents/a/artifacts");
    component.generateSummary();
    http.expectNone(API_BASE_URL + "/documents/a/artifacts/summary");
    auth.completeProfile(11).subscribe();
    http
      .expectOne(API_BASE_URL + "/auth/profile")
      .flush({ id: "demo", email: "demo@example.invalid", educationalProfile: "GUIDED" });
    http.expectOne(API_BASE_URL + "/documents/a").flush(doc("a"));
    http.expectOne(API_BASE_URL + "/documents/a/artifacts").flush([summary("sum-a")]);
    expect(component.summaryArtifact()?.id).toBe("sum-a");
  });
  it("cancels an outstanding artifact list when navigation changes documents", () => {
    login();
    component.ngOnInit();
    http.expectOne(API_BASE_URL + "/documents/a").flush(doc("a"));
    const old = http.expectOne(API_BASE_URL + "/documents/a/artifacts");
    route.next(convertToParamMap({ id: "b" }));
    expect(old.cancelled).toBeTrue();
    http.expectOne(API_BASE_URL + "/documents/b").flush(doc("b"));
    http.expectOne(API_BASE_URL + "/documents/b/artifacts").flush([summary("sum-b")]);
    expect(component.summaryArtifact()?.id).toBe("sum-b");
  });
});
