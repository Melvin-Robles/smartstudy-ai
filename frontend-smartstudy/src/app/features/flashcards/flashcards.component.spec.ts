import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { API_BASE_URL } from "../../core/api.config";
import { apiInterceptor } from "../../core/api.interceptor";
import { AuthStore } from "../../core/auth.store";
import { StudyStore } from "../../core/study.store";
import { GeneratedArtifact } from "../../core/models";
import { FlashcardsComponent } from "./flashcards.component";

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
const artifact = (id: string): GeneratedArtifact => ({
  id,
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

const twoCardArtifact = (id: string): GeneratedArtifact => {
  const base = artifact(id);
  const first = (base.payload as { flashcards: { question: string; answer: string; explanation: string; sourceRef: { quote: string } }[] }).flashcards[0];
  return { ...base, payload: { flashcards: [first, { ...first, question: "Pregunta 2 " + id }] } };
};

describe("Flashcards page selection logic (without rendering)", () => {
  let component: FlashcardsComponent;
  let auth: AuthStore;
  let study: StudyStore;
  let http: HttpTestingController;
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    query = new BehaviorSubject(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { queryParamMap: query.asObservable() } },
        { provide: Router, useValue: { navigate: jasmine.createSpy("navigate").and.resolveTo(true) } },
      ],
    });
    auth = TestBed.inject(AuthStore);
    study = TestBed.inject(StudyStore);
    http = TestBed.inject(HttpTestingController);
    auth.login("demo@example.invalid", "password-test").subscribe();
    http
      .expectOne(API_BASE_URL + "/auth/session")
      .flush({
        accessToken: "token",
        user: { id: "demo", email: "demo@example.invalid", educationalProfile: "GUIDED" },
      });
    component = TestBed.runInInjectionContext(() => new FlashcardsComponent());
  });
  afterEach(() => {
    auth.logout();
    http.verify();
  });
  function start(documentId?: string, artifactId?: string) {
    query.next(
      convertToParamMap({ ...(documentId ? { documentId } : {}), ...(artifactId ? { artifactId } : {}) }),
    );
    component.ngOnInit();
    http.expectOne(API_BASE_URL + "/documents").flush([doc("first"), doc("selected")]);
  }
  function select(artifactId = "old") {
    start("selected", artifactId);
    http
      .expectOne(API_BASE_URL + "/documents/selected/artifacts")
      .flush([artifact("latest"), artifact("old")]);
  }
  function flushSession(artifactId = "old") {
    const request = http.expectOne(API_BASE_URL + "/study-sessions");
    expect(request.request.body).toEqual({ documentId: "selected", artifactId });
    request.flush({
      id: "session-" + artifactId,
      documentId: "selected",
      artifactId,
      totalCards: 1,
      createdAt: stamp,
    });
  }

  it("opens the exact document and historical compatible version selected in the link", () => {
    select();
    flushSession();
    expect(component.currentCard()?.question).toBe("Pregunta old");
    expect(study.activeSession()?.artifactId).toBe("old");
  });
  it("does not silently pick the first document when the sidebar opens practice", () => {
    start();
    http.expectNone(API_BASE_URL + "/documents/first/artifacts");
    http.expectNone(API_BASE_URL + "/study-sessions");
    expect(component.currentCard()).toBeNull();
  });
  it("does not fall back to the latest if the selected artifact is missing", () => {
    select("unknown");
    http.expectNone(API_BASE_URL + "/study-sessions");
    expect(component.currentCard()).toBeNull();
    expect(component.errorMessage()).not.toBe("");
  });
  it("records one attempt for the exact session and shows completion after the last card", () => {
    select();
    flushSession();
    component.mark(true);
    component.mark(true);
    const request = http.expectOne(API_BASE_URL + "/study-sessions/session-old/attempts");
    expect(request.request.body).toEqual({ cardIndex: 0, correct: true });
    request.flush({ id: "attempt", sessionId: "session-old", cardIndex: 0, correct: true, createdAt: stamp });
    expect(component.currentCard()).toBeNull();
    expect(component.progress()).toBe(100);
    expect(component.finished()).toBeTrue();
    component.mark(true);
    http.expectNone(API_BASE_URL + "/study-sessions/session-old/attempts");
  });
  it("cancels the old session-selection request when a new version is chosen", () => {
    select();
    const old = http.expectOne(API_BASE_URL + "/study-sessions");
    query.next(convertToParamMap({ documentId: "selected", artifactId: "latest" }));
    expect(old.cancelled).toBeTrue();
    http.expectOne(API_BASE_URL + "/documents").flush([doc("first"), doc("selected")]);
    http
      .expectOne(API_BASE_URL + "/documents/selected/artifacts")
      .flush([artifact("latest"), artifact("old")]);
    flushSession("latest");
    expect(component.currentCard()?.question).toBe("Pregunta latest");
  });
  it("navigates between versions inside the important-review route", () => {
    select();
    flushSession();
    component.selectArtifact({ target: { value: "latest" } } as unknown as Event);
    const router = TestBed.inject(Router) as unknown as { navigate: jasmine.Spy };
    expect(router.navigate).toHaveBeenCalledWith(["/flashcards/important"], { queryParams: { documentId: "selected", artifactId: "latest" } });
  });
  it("keeps cycling pending cards and reaches 100% only when every card is known, never beyond", () => {
    start("selected", "pair");
    http.expectOne(API_BASE_URL + "/documents/selected/artifacts").flush([twoCardArtifact("pair")]);
    http.expectOne(API_BASE_URL + "/study-sessions").flush({ id: "session-pair", documentId: "selected", artifactId: "pair", totalCards: 2, createdAt: stamp });
    const answer = (index: number, correct: boolean) => {
      component.mark(correct);
      http
        .expectOne(API_BASE_URL + "/study-sessions/session-pair/attempts")
        .flush({ id: "a" + index + correct, sessionId: "session-pair", cardIndex: index, correct, createdAt: stamp });
    };
    answer(0, false); // "Repasar después"
    expect(component.currentIndex()).toBe(1);
    expect(component.progress()).toBe(0);
    answer(1, true);
    expect(component.progress()).toBe(50);
    expect(component.currentIndex()).toBe(0); // vuelve a la pendiente
    expect(component.finished()).toBeFalse();
    answer(0, true);
    expect(component.progress()).toBe(100);
    expect(component.finished()).toBeTrue();
    expect(study.completedCards()).toBe(2);
    component.mark(true); // más clics en "Lo sé" no hacen nada
    http.expectNone(API_BASE_URL + "/study-sessions/session-pair/attempts");
    expect(component.progress()).toBe(100);
    expect(study.completedCards()).toBe(2);
  });
});
