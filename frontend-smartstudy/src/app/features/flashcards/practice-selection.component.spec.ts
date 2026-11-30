import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
import { BehaviorSubject } from "rxjs";
import { API_BASE_URL } from "../../core/api.config";
import { apiInterceptor } from "../../core/api.interceptor";
import { AuthStore } from "../../core/auth.store";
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
const card = (n: number, answer = "Respuesta " + n) => ({
  question: "Pregunta " + n,
  answer,
  explanation: "Explicación " + n,
  sourceRef: { quote: "Cita " + n },
});
const artifact = (id: string, cards = [card(1), card(2), card(3)]): GeneratedArtifact => ({
  id,
  type: "FLASHCARDS",
  payload: { flashcards: cards },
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

function configure() {
  localStorage.removeItem("smartstudy.accessToken");
  const query = new BehaviorSubject(convertToParamMap({}));
  const navigate = jasmine.createSpy("navigate").and.resolveTo(true);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([apiInterceptor])),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { queryParamMap: query.asObservable() } },
      { provide: Router, useValue: { navigate, url: "/flashcards", navigateByUrl: () => Promise.resolve(true) } },
    ],
  });
  const auth = TestBed.inject(AuthStore);
  const http = TestBed.inject(HttpTestingController);
  auth.login("demo@example.invalid", "password-test").subscribe();
  http.expectOne(API_BASE_URL + "/auth/session").flush({
    accessToken: "token",
    user: { id: "demo", email: "demo@example.invalid", educationalProfile: "GUIDED" },
  });
  return { auth, http, query, navigate };
}

import { PracticeSelectionComponent } from "./practice-selection.component";

describe("PracticeSelectionComponent (lógica sin renderizado)", () => {
  let component: PracticeSelectionComponent;
  let ctx: ReturnType<typeof configure>;
  beforeEach(() => {
    ctx = configure();
    component = TestBed.runInInjectionContext(() => new PracticeSelectionComponent());
  });
  afterEach(() => {
    ctx.auth.logout();
    ctx.http.verify();
  });

  it("no escoge un documento en silencio cuando se abre desde el menú lateral", () => {
    component.ngOnInit();
    ctx.http.expectOne(API_BASE_URL + "/documents").flush([doc("first"), doc("second")]);
    ctx.http.expectNone(API_BASE_URL + "/documents/first/artifacts");
    expect(component.practiceParams()).toBeNull();
    expect(component.readyDocuments().length).toBe(2);
  });

  it("habilita ambos modos con el documento y la versión exactos del enlace", () => {
    ctx.query.next(convertToParamMap({ documentId: "second", artifactId: "old" }));
    component.ngOnInit();
    ctx.http.expectOne(API_BASE_URL + "/documents").flush([doc("first"), doc("second")]);
    ctx.http.expectOne(API_BASE_URL + "/documents/second/artifacts").flush([artifact("latest"), artifact("old")]);
    expect(component.practiceParams()).toEqual({ documentId: "second", artifactId: "old" });
    ctx.http.expectNone(API_BASE_URL + "/study-sessions");
  });

  it("no habilita un modo si la versión del enlace ya no existe", () => {
    ctx.query.next(convertToParamMap({ documentId: "second", artifactId: "gone" }));
    component.ngOnInit();
    ctx.http.expectOne(API_BASE_URL + "/documents").flush([doc("second")]);
    ctx.http.expectOne(API_BASE_URL + "/documents/second/artifacts").flush([artifact("latest")]);
    expect(component.practiceParams()).toBeNull();
    expect(component.errorMessage()).not.toBe("");
  });

  it("al elegir documento o versión conserva la vista de selección", () => {
    component.selectDocument({ target: { value: "second" } } as unknown as Event);
    expect(ctx.navigate).toHaveBeenCalledWith(["/flashcards"], { queryParams: { documentId: "second" } });
  });
});
