import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed, fakeAsync, tick } from "@angular/core/testing";
import { API_BASE_URL } from "./api.config";
import { apiInterceptor } from "./api.interceptor";
import { AuthStore } from "./auth.store";
import { StudyStore } from "./study.store";
import { ApiDocument, EducationalProfile, FlashcardPayload, GeneratedArtifact, StudySession } from "./models";

const stamp = "2026-11-27T12:00:00.000Z";
const document = (id: string, status: ApiDocument["status"] = "READY"): ApiDocument => ({
  id,
  originalName: id + ".txt",
  mimeType: "text/plain",
  sizeBytes: 2048,
  status,
  failureReason: null,
  createdAt: stamp,
  updatedAt: stamp,
});
const metadata = (profile: EducationalProfile = "GUIDED") => ({
  educationalProfile: profile,
  model: "test-model:local",
  provider: "ollama",
  skillName: "adaptive-study",
  skillVersion: "1.0.0",
  modelDigest: "a".repeat(64),
  skillHash: "b".repeat(64),
  promptVersion: "v1",
  createdAt: stamp,
});
const summary = (id: string, profile: EducationalProfile = "GUIDED"): GeneratedArtifact => ({
  id,
  type: "SUMMARY",
  payload: { summary: "Resumen " + id, keyPoints: ["Punto " + id], sourceRefs: [{ quote: "Fuente " + id }] },
  ...metadata(profile),
});
const cards = (id: string, profile: EducationalProfile = "GUIDED"): GeneratedArtifact => ({
  id,
  type: "FLASHCARDS",
  payload: {
    flashcards: [
      {
        question: "Pregunta " + id,
        answer: "Respuesta " + id,
        explanation: "Explicación " + id,
        sourceRef: { quote: "Fuente " + id },
      },
    ],
  },
  ...metadata(profile),
});
const twoCards = (id: string): GeneratedArtifact => {
  const base = cards(id);
  const first = (base.payload as FlashcardPayload).flashcards[0];
  return { ...base, payload: { flashcards: [first, { ...first, question: "Pregunta 2 " + id }] } };
};
const practice = (documentId: string, artifactId: string): StudySession => ({
  id: "session-" + artifactId,
  documentId,
  artifactId,
  totalCards: 1,
  createdAt: stamp,
});

describe("StudyStore", () => {
  let store: StudyStore;
  let auth: AuthStore;
  let http: HttpTestingController;
  function login(id = "one", profile: EducationalProfile | null = "GUIDED") {
    auth.login(id + "@example.invalid", "password-test").subscribe();
    http
      .expectOne(API_BASE_URL + "/auth/session")
      .flush({
        accessToken: "token-" + id,
        user: { id, email: id + "@example.invalid", educationalProfile: profile },
      });
  }
  function loadDocs(...ids: string[]) {
    store.loadDocuments().subscribe();
    http.expectOne(API_BASE_URL + "/documents").flush(ids.map((id) => document(id)));
  }
  function loadArtifacts(id: string, ...artifacts: GeneratedArtifact[]) {
    store.loadArtifacts(id).subscribe();
    http.expectOne(API_BASE_URL + "/documents/" + id + "/artifacts").flush(artifacts);
  }

  beforeEach(() => {
    localStorage.removeItem("smartstudy.accessToken");
    TestBed.configureTestingModule({
      providers: [
        StudyStore,
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(StudyStore);
    auth = TestBed.inject(AuthStore);
    http = TestBed.inject(HttpTestingController);
    login();
  });
  afterEach(() => {
    auth.logout();
    http.verify();
  });

  it("loads the authenticated user documents from the API", () => {
    loadDocs("doc-1");
    expect(store.documents().length).toBe(1);
    expect(store.documents()[0].name).toBe("doc-1.txt");
    expect(store.documents()[0].status).toBe("READY");
  });

  it("sends a document as multipart form data and polls to READY", fakeAsync(() => {
    const file = new File(["contenido"], "notas.txt", { type: "text/plain" });
    store.upload(file).subscribe();
    const request = http.expectOne(API_BASE_URL + "/documents");
    expect(request.request.method).toBe("POST");
    expect(request.request.body instanceof FormData).toBeTrue();
    request.flush(document("doc-2", "UPLOADED"));
    tick();
    http.expectOne(API_BASE_URL + "/documents/doc-2").flush(document("doc-2"));
    expect(store.documents()[0].id).toBe("doc-2");
    expect(store.documents()[0].status).toBe("READY");
  }));

  it("isolates concurrent artifact loads and generated summaries by document", () => {
    loadDocs("a", "b");
    store.loadArtifacts("a").subscribe();
    store.loadArtifacts("b").subscribe();
    http.expectOne(API_BASE_URL + "/documents/b/artifacts").flush([summary("sum-b"), cards("cards-b")]);
    http.expectOne(API_BASE_URL + "/documents/a/artifacts").flush([summary("sum-a"), cards("cards-a")]);
    expect(store.artifactsFor("a").map((item) => item.id)).toEqual(["sum-a", "cards-a"]);
    expect(store.artifactsFor("b").map((item) => item.id)).toEqual(["sum-b", "cards-b"]);
    expect(store.getDocument("a")?.summary).toBe("Resumen sum-a");
    expect(store.getDocument("b")?.summary).toBe("Resumen sum-b");
    store.generateSummary("a").subscribe();
    http.expectOne(API_BASE_URL + "/documents/a/artifacts/summary").flush(summary("sum-a2"));
    expect(store.getDocument("a")?.summary).toBe("Resumen sum-a2");
    expect(store.getDocument("b")?.summary).toBe("Resumen sum-b");
  });

  it("clears missing or incompatible material after refreshing the server list", () => {
    loadDocs("a", "b");
    loadArtifacts("a", summary("a1"), cards("a1-cards"));
    loadArtifacts("b", cards("b1-cards"));
    loadArtifacts("a", summary("old-academic", "ACADEMIC"), cards("wrong", "ACADEMIC"));
    expect(store.artifactsFor("a")).toEqual([]);
    expect(store.getDocument("a")?.summary).toBe("Documento listo para generar material de estudio.");
    expect(store.flashcards().map((item) => item.documentId)).toEqual(["b"]);
  });

  it("uses the explicit artifact id and exact matching cards, not the latest or other document", () => {
    loadDocs("a", "b");
    loadArtifacts("a", cards("latest"), cards("chosen"));
    loadArtifacts("b", cards("other"));
    expect(store.cardsFor("a", "chosen")[0].question).toBe("Pregunta chosen");
    expect(store.cardsFor("b", "chosen")).toEqual([]);
    store.createSession("a", "chosen").subscribe();
    const request = http.expectOne(API_BASE_URL + "/study-sessions");
    expect(request.request.body).toEqual({ documentId: "a", artifactId: "chosen" });
    request.flush(practice("a", "chosen"));
    expect(store.activeSession()?.artifactId).toBe("chosen");
    expect(store.sessionCards()[0].question).toBe("Pregunta chosen");
  });

  it("rejects an unexpected session artifact instead of showing unrelated cards", () => {
    loadArtifacts("a", cards("chosen"), cards("other"));
    let failed = false;
    store.createSession("a", "chosen").subscribe({
      error: () => {
        failed = true;
      },
    });
    http.expectOne(API_BASE_URL + "/study-sessions").flush(practice("a", "other"));
    expect(failed).toBeTrue();
    expect(store.activeSession()).toBeNull();
    expect(store.sessionCards()).toEqual([]);
  });

  it("keeps the user session on a generation 503 and does not cache a new artifact", () => {
    loadDocs("a");
    store.generateSummary("a").subscribe({ error: () => undefined });
    http
      .expectOne(API_BASE_URL + "/documents/a/artifacts/summary")
      .flush({ code: "AGENT_UNAVAILABLE" }, { status: 503, statusText: "Service Unavailable" });
    expect(auth.user()?.id).toBe("one");
    expect(store.artifactsFor("a")).toEqual([]);
  });

  it("cancels pending old-user responses and resets documents, artifacts and session on logout", () => {
    loadDocs("a");
    loadArtifacts("a", summary("sum-a"), cards("cards-a"));
    store.createSession("a", "cards-a").subscribe();
    http.expectOne(API_BASE_URL + "/study-sessions").flush(practice("a", "cards-a"));
    store.recordAttempt("session-cards-a", 0, true).subscribe();
    const attempt = http.expectOne(API_BASE_URL + "/study-sessions/session-cards-a/attempts");
    store.generateSummary("a").subscribe();
    const generation = http.expectOne(API_BASE_URL + "/documents/a/artifacts/summary");
    store.loadDocuments().subscribe();
    const list = http.expectOne(API_BASE_URL + "/documents");
    auth.logout();
    expect(attempt.cancelled && generation.cancelled && list.cancelled).toBeTrue();
    expect(store.documents()).toEqual([]);
    expect(store.flashcards()).toEqual([]);
    expect(store.artifactsFor("a")).toEqual([]);
    expect(store.activeSession()).toBeNull();
    expect(store.completedCards()).toBe(0);
    login("two", "ACADEMIC");
    loadDocs("b");
    expect(store.documents().map((item) => item.id)).toEqual(["b"]);
  });

  it("stops in-flight polling and timer on logout", fakeAsync(() => {
    store.loadDocuments().subscribe();
    http.expectOne(API_BASE_URL + "/documents").flush([document("a", "PROCESSING")]);
    tick();
    const pending = http.expectOne(API_BASE_URL + "/documents/a");
    auth.logout();
    expect(pending.cancelled).toBeTrue();
    tick(3000);
    http.expectNone(API_BASE_URL + "/documents/a");
    expect(store.documents()).toEqual([]);
  }));

  it("ignores an old artifact list arriving after a new generation", () => {
    loadDocs("a");
    store.loadArtifacts("a").subscribe();
    const stale = http.expectOne(API_BASE_URL + "/documents/a/artifacts");
    store.generateSummary("a").subscribe();
    http.expectOne(API_BASE_URL + "/documents/a/artifacts/summary").flush(summary("new"));
    if (!stale.cancelled) stale.flush([summary("old")]);
    expect(store.getDocument("a")?.summary).toBe("Resumen new");
  });

  it("does not reintroduce an artifact from a document deleted while generation was pending", () => {
    loadDocs("a");
    store.generateSummary("a").subscribe();
    const pending = http.expectOne(API_BASE_URL + "/documents/a/artifacts/summary");
    store.remove("a").subscribe();
    http.expectOne(API_BASE_URL + "/documents/a").flush({ deleted: true });
    if (!pending.cancelled) pending.flush(summary("late"));
    expect(store.getDocument("a")).toBeUndefined();
    expect(store.artifactsFor("a")).toEqual([]);
  });
  it("removes cached artifacts and active practice when a document is deleted", () => {
    loadDocs("a", "b");
    loadArtifacts("a", cards("a-cards"));
    loadArtifacts("b", cards("b-cards"));
    store.createSession("a", "a-cards").subscribe();
    http.expectOne(API_BASE_URL + "/study-sessions").flush(practice("a", "a-cards"));
    store.remove("a").subscribe();
    http.expectOne(API_BASE_URL + "/documents/a").flush({ deleted: true });
    expect(store.getDocument("a")).toBeUndefined();
    expect(store.artifactsFor("a")).toEqual([]);
    expect(store.activeSession()).toBeNull();
    expect(store.artifactsFor("b").length).toBe(1);
  });

  it("does not display cached old material when an existing source returns to processing", () => {
    loadDocs("a");
    loadArtifacts("a", summary("old"), cards("old-cards"));
    store.loadDocuments().subscribe();
    http.expectOne(API_BASE_URL + "/documents").flush([document("a", "PROCESSING")]);
    expect(store.artifactsFor("a")).toEqual([]);
    expect(store.flashcards()).toEqual([]);
    expect(store.getDocument("a")?.status).toBe("PROCESSING");
  });

  it("clears stale cached material when the document is no longer authorized or present", () => {
    loadDocs("a");
    loadArtifacts("a", summary("old"), cards("old-cards"));
    store.loadDocument("a").subscribe({ error: () => undefined });
    http.expectOne(API_BASE_URL + "/documents/a").flush({}, { status: 404, statusText: "Not Found" });
    expect(store.getDocument("a")).toBeUndefined();
    expect(store.artifactsFor("a")).toEqual([]);
  });

  it("does not send generation requests for a pending educational profile", () => {
    auth.logout();
    login("legacy", null);
    let failed = false;
    store.generateFlashcards("a").subscribe({
      error: () => {
        failed = true;
      },
    });
    expect(failed).toBeTrue();
    http.expectNone(API_BASE_URL + "/documents/a/artifacts/flashcards");
  });

  describe("progress of the active session", () => {
    function startTwoCardSession() {
      loadDocs("a");
      loadArtifacts("a", twoCards("c"));
      store.createSession("a", "c").subscribe();
      http.expectOne(API_BASE_URL + "/study-sessions").flush({ ...practice("a", "c"), totalCards: 2 });
    }
    function answer(index: number, correct: boolean) {
      let failed = false;
      store.recordAttempt("session-c", index, correct).subscribe({ error: () => (failed = true) });
      return { failed: () => failed };
    }
    function confirm(index: number, correct: boolean) {
      http
        .expectOne(API_BASE_URL + "/study-sessions/session-c/attempts")
        .flush({ id: "t" + index + correct, sessionId: "session-c", cardIndex: index, correct, createdAt: stamp });
    }

    it("counts each known card once and never exceeds the total", () => {
      startTwoCardSession();
      answer(0, true);
      confirm(0, true);
      expect(store.completedCards()).toBe(1);
      expect(answer(0, true).failed()).toBeTrue();
      http.expectNone(API_BASE_URL + "/study-sessions/session-c/attempts");
      answer(1, true);
      confirm(1, true);
      expect(store.completedCards()).toBe(2);
      expect(answer(1, true).failed()).toBeTrue();
      http.expectNone(API_BASE_URL + "/study-sessions/session-c/attempts");
      expect(store.completedCards()).toBe(2);
    });

    it("lets a card marked for later be answered again and then counts it once", () => {
      startTwoCardSession();
      answer(0, false);
      confirm(0, false);
      expect(store.completedCards()).toBe(0);
      answer(0, true);
      confirm(0, true);
      expect(store.completedCards()).toBe(1);
      expect(store.knownCards().has(0)).toBeTrue();
    });

    it("rejects an index outside the session without calling the API", () => {
      startTwoCardSession();
      expect(answer(2, true).failed()).toBeTrue();
      http.expectNone(API_BASE_URL + "/study-sessions/session-c/attempts");
      expect(store.completedCards()).toBe(0);
    });
  });
});
