import { provideHttpClient, withInterceptors } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { TestBed, fakeAsync, flush, tick } from "@angular/core/testing";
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

import { INTENSIVE_FLIP_SECONDS, IntensiveReviewComponent } from "./intensive-review.component";

describe("IntensiveReviewComponent (lógica sin renderizado)", () => {
  let component: IntensiveReviewComponent;
  let ctx: ReturnType<typeof configure>;
  beforeEach(() => {
    ctx = configure();
    component = TestBed.runInInjectionContext(() => new IntensiveReviewComponent());
  });
  afterEach(() => {
    component.reset();
    ctx.auth.logout();
    ctx.http.verify();
  });
  function open(artifactId = "chosen", cards = [card(1), card(2), card(3)]) {
    ctx.query.next(convertToParamMap({ documentId: "selected", artifactId }));
    component.ngOnInit();
    ctx.http.expectOne(API_BASE_URL + "/documents").flush([doc("selected")]);
    ctx.http.expectOne(API_BASE_URL + "/documents/selected/artifacts").flush([artifact("chosen", cards), artifact("other")]);
  }

  it("muestra solo las tarjetas del documento y la versión elegidos", () => {
    open();
    expect(component.cards().map((item) => item.question)).toEqual(["Pregunta 1", "Pregunta 2", "Pregunta 3"]);
    ctx.http.expectNone(API_BASE_URL + "/study-sessions");
  });

  it("solo permite una flashcard girada a la vez", fakeAsync(() => {
    open();
    component.toggle(0);
    component.toggle(1);
    expect(component.flippedIndex()).toBe(1);
    flush();
  }));

  it("vuelve a la pregunta a los 10 segundos", fakeAsync(() => {
    open();
    component.toggle(0);
    tick(INTENSIVE_FLIP_SECONDS * 1000 - 1);
    expect(component.flippedIndex()).toBe(0);
    tick(1);
    expect(component.flippedIndex()).toBeNull();
    expect(component.seenCount()).toBe(1);
  }));

  it("un clic en la tarjeta girada la devuelve de inmediato y cancela el temporizador", fakeAsync(() => {
    open();
    component.toggle(0);
    tick(3000);
    component.toggle(0);
    expect(component.flippedIndex()).toBeNull();
    component.toggle(1);
    tick(INTENSIVE_FLIP_SECONDS * 1000 - 1);
    expect(component.flippedIndex()).toBe(1); // el temporizador viejo no la devolvió antes
    flush();
  }));

  it("el progreso es el de tarjetas giradas, llega a 100 % y no lo supera", fakeAsync(() => {
    open();
    component.toggle(0);
    expect(component.progress()).toBe(33);
    component.toggle(1);
    component.toggle(2);
    expect(component.progress()).toBe(100);
    expect(component.completed()).toBeTrue();
    component.toggle(2);
    component.toggle(0);
    component.toggle(0);
    expect(component.seenCount()).toBe(3);
    expect(component.progress()).toBe(100);
    component.toggle(99); // índice inexistente
    expect(component.seenCount()).toBe(3);
    flush();
  }));

  it("reiniciar borra el progreso y la tarjeta girada", fakeAsync(() => {
    open();
    component.toggle(0);
    component.reset();
    expect(component.seenCount()).toBe(0);
    expect(component.flippedIndex()).toBeNull();
    tick(INTENSIVE_FLIP_SECONDS * 1000);
  }));

  it("ajusta el tamaño de letra a la longitud del texto", () => {
    expect(component.sizeClass("a".repeat(50))).toBe("size-l");
    expect(component.sizeClass("a".repeat(150))).toBe("size-m");
    expect(component.sizeClass("a".repeat(300))).toBe("size-s");
    expect(component.sizeClass("a".repeat(500))).toBe("size-xs");
  });

  it("redirige a la selección si falta la versión de flashcards", () => {
    ctx.query.next(convertToParamMap({ documentId: "selected" }));
    component.ngOnInit();
    expect(ctx.navigate).toHaveBeenCalledWith(["/flashcards"], { queryParams: { documentId: "selected" }, replaceUrl: true });
    ctx.http.expectNone(API_BASE_URL + "/documents");
  });

  it("no usa otra versión si la elegida ya no es compatible", () => {
    ctx.query.next(convertToParamMap({ documentId: "selected", artifactId: "missing" }));
    component.ngOnInit();
    ctx.http.expectOne(API_BASE_URL + "/documents").flush([doc("selected")]);
    ctx.http.expectOne(API_BASE_URL + "/documents/selected/artifacts").flush([artifact("other")]);
    expect(component.cards()).toEqual([]);
    expect(component.errorMessage()).not.toBe("");
  });
});
