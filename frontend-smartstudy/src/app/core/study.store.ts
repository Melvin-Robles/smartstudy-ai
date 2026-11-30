import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { DestroyRef, Injectable, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  defer,
  exhaustMap,
  filter,
  finalize,
  map,
  of,
  switchMap,
  takeUntil,
  takeWhile,
  tap,
  throwError,
  timer,
} from "rxjs";
import { API_BASE_URL } from "./api.config";
import { AuthStore } from "./auth.store";
import {
  ApiDocument,
  ArtifactType,
  Flashcard,
  FlashcardPayload,
  GeneratedArtifact,
  StudyAttempt,
  StudyDocument,
  StudySession,
  SummaryPayload,
} from "./models";
import { StudyOperationError } from "./ui-error";

@Injectable({ providedIn: "root" })
export class StudyStore {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);
  private readonly polling = new Map<string, Subject<void>>();
  private readonly rawDocuments = signal<StudyDocument[]>([]);
  private readonly byDocument = signal<ReadonlyMap<string, GeneratedArtifact[]>>(new Map());
  private readonly sessionState = signal<StudySession | null>(null);
  private readonly artifactRevision = new Map<string, number>();
  private readonly documentRevision = new Map<string, number>();
  private listRevision = 0;
  private sessionRevision = 0;

  readonly documents = computed(() =>
    this.rawDocuments().map((document) => {
      const latest = this.latestArtifact(document.id, "SUMMARY");
      return latest && this.isSummary(latest.payload) && document.status === "READY"
        ? { ...document, summary: latest.payload.summary }
        : document;
    }),
  );
  readonly flashcards = computed(() =>
    Array.from(this.byDocument().keys()).flatMap((id) => {
      const artifact = this.latestArtifact(id, "FLASHCARDS");
      return artifact ? this.cardsFor(id, artifact.id) : [];
    }),
  );
  readonly activeSession = this.sessionState.asReadonly();
  readonly sessionCards = computed(() => {
    const session = this.activeSession();
    return session ? this.cardsFor(session.documentId, session.artifactId) : [];
  });
  /** Índices conocidos: último intento de cada tarjeta correcto y dentro del total de la sesión. */
  readonly knownCards = computed<ReadonlySet<number>>(() => {
    const session = this.activeSession();
    const latest = new Map<number, boolean>();
    for (const attempt of session?.attempts ?? []) latest.set(attempt.cardIndex, attempt.correct);
    const known = new Set<number>();
    latest.forEach((correct, index) => {
      if (correct && session && index < session.totalCards) known.add(index);
    });
    return known;
  });
  /** Tarjetas conocidas únicas; nunca supera `totalCards`, por lo que el progreso no pasa de 100 %. */
  readonly completedCards = computed(() => this.knownCards().size);
  readonly attemptedCards = computed(
    () => new Set(this.activeSession()?.attempts?.map((attempt) => attempt.cardIndex) ?? []).size,
  );

  constructor() {
    this.auth.sessionChanges$.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => this.reset());
  }

  private scoped<T>(operation: () => Observable<T>): Observable<T> {
    const version = this.auth.sessionVersion();
    return defer(() => {
      if (!this.auth.token() || !this.auth.user() || !this.auth.isCurrentSession(version)) return EMPTY;
      return operation().pipe(
        takeUntil(this.auth.sessionChanges$),
        filter(() => this.auth.isCurrentSession(version)),
      );
    });
  }

  private reset(): void {
    for (const id of Array.from(this.polling.keys())) this.stopPolling(id);
    this.rawDocuments.set([]);
    this.byDocument.set(new Map());
    this.clearActiveSession();
    this.artifactRevision.clear();
    this.documentRevision.clear();
    this.listRevision++;
  }

  loadDocuments(): Observable<StudyDocument[]> {
    return this.scoped(() => {
      const revision = ++this.listRevision;
      return this.http.get<ApiDocument[]>(`${API_BASE_URL}/documents`).pipe(
        filter(() => revision === this.listRevision),
        map((documents) => documents.map((document) => this.toStudyDocument(document))),
        tap((documents) => {
          const ids = new Set(documents.map((document) => document.id));
          for (const old of this.rawDocuments()) if (!ids.has(old.id)) this.invalidateDocument(old.id);
          for (const document of documents) this.invalidateUnavailableContent(document);
          this.rawDocuments.set(documents);
          documents
            .filter((document) => document.status === "UPLOADED" || document.status === "PROCESSING")
            .forEach((document) => this.startPolling(document.id));
        }),
      );
    });
  }

  loadDocument(id: string): Observable<StudyDocument> {
    return this.scoped(() => {
      const revision = this.revision(this.documentRevision, id);
      return this.http.get<ApiDocument>(`${API_BASE_URL}/documents/${id}`).pipe(
        filter(() => revision === this.revision(this.documentRevision, id)),
        map((document) => this.toStudyDocument(document)),
        tap((document) => {
          this.invalidateUnavailableContent(document);
          this.upsertDocument(document);
          if (document.status === "UPLOADED" || document.status === "PROCESSING") this.startPolling(id);
        }),
        catchError((error) => {
          if (
            revision === this.revision(this.documentRevision, id) &&
            error instanceof HttpErrorResponse &&
            error.status === 404
          )
            this.forgetDocument(id);
          return throwError(() => error);
        }),
      );
    });
  }

  getDocument(id: string): StudyDocument | undefined {
    return this.documents().find((document) => document.id === id);
  }

  upload(file: File): Observable<StudyDocument> {
    return this.scoped(() => {
      const formData = new FormData();
      formData.append("file", file, file.name);
      return this.http.post<ApiDocument>(`${API_BASE_URL}/documents`, formData).pipe(
        map((document) => this.toStudyDocument(document)),
        tap((document) => {
          this.listRevision++;
          this.upsertDocument(document);
        }),
        switchMap((document) =>
          document.status === "READY" || document.status === "FAILED"
            ? of(document)
            : this.watchDocument(document.id),
        ),
      );
    });
  }

  retry(id: string): Observable<StudyDocument> {
    return this.scoped(() =>
      this.http.post<ApiDocument>(`${API_BASE_URL}/documents/${id}/retry`, {}).pipe(
        map((document) => this.toStudyDocument(document)),
        tap((document) => {
          this.invalidateDocument(id);
          this.listRevision++;
          this.upsertDocument(document);
        }),
        switchMap((document) =>
          document.status === "READY" || document.status === "FAILED"
            ? of(document)
            : this.watchDocument(document.id),
        ),
      ),
    );
  }

  remove(id: string): Observable<{ deleted: true }> {
    return this.scoped(() =>
      this.http.delete<{ deleted: true }>(`${API_BASE_URL}/documents/${id}`).pipe(
        tap(() => {
          this.forgetDocument(id);
        }),
      ),
    );
  }

  artifactsFor(documentId: string): GeneratedArtifact[] {
    return this.byDocument().get(documentId) ?? [];
  }

  latestArtifact(documentId: string, type: ArtifactType): GeneratedArtifact | undefined {
    return this.artifactsFor(documentId).find((artifact) => artifact.type === type);
  }

  cardsFor(documentId: string, artifactId: string): Flashcard[] {
    const artifact = this.artifactsFor(documentId).find(
      (item) => item.id === artifactId && item.type === "FLASHCARDS",
    );
    if (!artifact || !this.isFlashcards(artifact.payload)) return [];
    return artifact.payload.flashcards.map((card, index) => ({
      id: `${artifact.id}-${index}`,
      documentId,
      artifactId: artifact.id,
      question: card.question,
      answer: card.answer,
      explanation: card.explanation,
      source: card.sourceRef.location
        ? `${card.sourceRef.location}: ${card.sourceRef.quote}`
        : card.sourceRef.quote,
    }));
  }

  loadArtifacts(documentId: string): Observable<GeneratedArtifact[]> {
    return this.scoped(() => {
      if (!this.auth.profile()) return of([]);
      const revision = this.bump(this.artifactRevision, documentId);
      return this.http.get<GeneratedArtifact[]>(`${API_BASE_URL}/documents/${documentId}/artifacts`).pipe(
        // A later request or successful generation must not be overwritten by this list.
        filter(() => revision === this.revision(this.artifactRevision, documentId)),
        map((artifacts) => artifacts.filter((artifact) => this.compatible(artifact))),
        tap((artifacts) => this.setArtifacts(documentId, artifacts)),
        catchError((error) => {
          if (
            revision === this.revision(this.artifactRevision, documentId) &&
            error instanceof HttpErrorResponse &&
            error.status === 404
          )
            this.forgetDocument(documentId);
          return throwError(() => error);
        }),
      );
    });
  }

  generateSummary(documentId: string): Observable<GeneratedArtifact> {
    return this.generate(documentId, "SUMMARY");
  }
  generateFlashcards(documentId: string): Observable<GeneratedArtifact> {
    return this.generate(documentId, "FLASHCARDS");
  }

  private generate(documentId: string, type: ArtifactType): Observable<GeneratedArtifact> {
    return this.scoped(() => {
      if (!this.auth.profile())
        return throwError(
          () => new StudyOperationError("Completa tu perfil educativo antes de generar material."),
        );
      const revision = this.revision(this.documentRevision, documentId);
      const path = type === "SUMMARY" ? "summary" : "flashcards";
      return this.http
        .post<GeneratedArtifact>(`${API_BASE_URL}/documents/${documentId}/artifacts/${path}`, {})
        .pipe(
          filter(() => revision === this.revision(this.documentRevision, documentId)),
          tap((artifact) => {
            if (artifact.type !== type || !this.compatible(artifact))
              throw new StudyOperationError("La respuesta no coincide con el material solicitado.");
            this.bump(this.artifactRevision, documentId);
            this.setArtifacts(documentId, [
              artifact,
              ...this.artifactsFor(documentId).filter((item) => item.id !== artifact.id),
            ]);
          }),
        );
    });
  }

  clearActiveSession(): void {
    this.sessionRevision++;
    this.sessionState.set(null);
  }

  createSession(documentId: string, artifactId: string): Observable<StudySession> {
    return this.scoped(() => {
      this.clearActiveSession();
      const revision = this.sessionRevision;
      if (!this.auth.profile() || !this.cardsFor(documentId, artifactId).length) {
        return throwError(
          () => new StudyOperationError("Selecciona flashcards compatibles antes de practicar."),
        );
      }
      return this.http.post<StudySession>(`${API_BASE_URL}/study-sessions`, { documentId, artifactId }).pipe(
        filter(() => revision === this.sessionRevision),
        tap((session) => {
          if (
            session.documentId !== documentId ||
            session.artifactId !== artifactId ||
            session.totalCards !== this.cardsFor(documentId, artifactId).length
          ) {
            throw new StudyOperationError("La sesión no coincide con las tarjetas seleccionadas.");
          }
          this.sessionState.set({ ...session, attempts: [] });
        }),
      );
    });
  }

  loadSession(sessionId: string): Observable<StudySession> {
    return this.scoped(() => {
      this.clearActiveSession();
      const revision = this.sessionRevision;
      return this.http.get<StudySession>(`${API_BASE_URL}/study-sessions/${sessionId}`).pipe(
        filter(() => revision === this.sessionRevision),
        tap((session) => {
          const length = this.cardsFor(session.documentId, session.artifactId).length;
          if (session.id !== sessionId || !length || length !== session.totalCards) {
            throw new StudyOperationError("La sesión no coincide con material compatible.");
          }
          this.sessionState.set(session);
        }),
      );
    });
  }

  recordAttempt(sessionId: string, cardIndex: number, correct: boolean): Observable<StudyAttempt> {
    return this.scoped(() => {
      const session = this.activeSession();
      if (
        !session ||
        session.id !== sessionId ||
        !Number.isInteger(cardIndex) ||
        cardIndex < 0 ||
        cardIndex >= this.sessionCards().length ||
        this.knownCards().has(cardIndex)
      ) {
        return throwError(
          () => new StudyOperationError("La tarjeta no pertenece a la sesión activa o ya fue marcada como conocida."),
        );
      }
      const revision = this.sessionRevision;
      return this.http
        .post<StudyAttempt>(`${API_BASE_URL}/study-sessions/${sessionId}/attempts`, { cardIndex, correct })
        .pipe(
          filter(() => this.sessionRevision === revision && this.activeSession()?.id === sessionId),
          tap((attempt) => {
            if (
              attempt.sessionId !== sessionId ||
              attempt.cardIndex !== cardIndex ||
              attempt.correct !== correct
            )
              throw new StudyOperationError("No se pudo confirmar el intento.");
            const active = this.activeSession();
            // "Repasar después" permite volver a responder la tarjeta: se conserva el historial de intentos.
            if (active) this.sessionState.set({ ...active, attempts: [...(active.attempts ?? []), attempt] });
          }),
        );
    });
  }

  private compatible(artifact: GeneratedArtifact): boolean {
    return Boolean(
      this.auth.profile() &&
      artifact.educationalProfile === this.auth.profile() &&
      artifact.provider === "ollama" &&
      artifact.skillName === "adaptive-study" &&
      artifact.skillVersion &&
      artifact.model &&
      artifact.modelDigest &&
      artifact.skillHash &&
      (artifact.type === "SUMMARY"
        ? this.isSummary(artifact.payload)
        : artifact.type === "FLASHCARDS" && this.isFlashcards(artifact.payload)),
    );
  }

  private setArtifacts(id: string, artifacts: GeneratedArtifact[]): void {
    this.byDocument.update((previous) => new Map(previous).set(id, artifacts));
    const active = this.activeSession();
    if (active?.documentId === id && !artifacts.some((artifact) => artifact.id === active.artifactId))
      this.clearActiveSession();
  }

  private invalidateUnavailableContent(document: StudyDocument): void {
    if (
      document.status !== "READY" &&
      (this.byDocument().has(document.id) ||
        this.rawDocuments().some((item) => item.id === document.id && item.status === "READY"))
    )
      this.invalidateDocument(document.id, false);
  }

  private forgetDocument(id: string): void {
    this.invalidateDocument(id);
    this.listRevision++;
    this.rawDocuments.update((documents) => documents.filter((document) => document.id !== id));
  }

  private invalidateDocument(id: string, stopPolling = true): void {
    if (stopPolling) this.stopPolling(id);
    this.bump(this.artifactRevision, id);
    this.bump(this.documentRevision, id);
    this.byDocument.update((previous) => {
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
    if (this.activeSession()?.documentId === id) this.clearActiveSession();
  }

  private revision(map: Map<string, number>, id: string): number {
    return map.get(id) ?? 0;
  }
  private bump(map: Map<string, number>, id: string): number {
    const value = this.revision(map, id) + 1;
    map.set(id, value);
    return value;
  }

  private watchDocument(id: string): Observable<StudyDocument> {
    return defer(() => {
      this.stopPolling(id);
      const stop$ = new Subject<void>();
      this.polling.set(id, stop$);
      return timer(0, 1000).pipe(
        exhaustMap(() => this.loadDocument(id)),
        takeUntil(stop$),
        takeUntil(this.auth.sessionChanges$),
        takeWhile((document) => document.status === "UPLOADED" || document.status === "PROCESSING", true),
        finalize(() => {
          if (this.polling.get(id) === stop$) this.polling.delete(id);
          stop$.complete();
        }),
      );
    });
  }

  private startPolling(id: string): void {
    if (this.polling.has(id)) return;
    this.watchDocument(id).subscribe({ error: () => this.stopPolling(id) });
  }

  private stopPolling(id: string): void {
    const stop$ = this.polling.get(id);
    if (!stop$) return;
    this.polling.delete(id);
    stop$.next();
    stop$.complete();
  }

  private toStudyDocument(document: ApiDocument): StudyDocument {
    const extension = document.originalName.split(".").pop()?.toUpperCase();
    const type = extension === "PDF" || extension === "DOCX" ? extension : "TXT";
    const progress =
      document.status === "READY"
        ? 100
        : document.status === "PROCESSING"
          ? 50
          : document.status === "FAILED"
            ? 0
            : 10;
    return {
      id: document.id,
      name: document.originalName,
      type,
      size: this.formatBytes(document.sizeBytes),
      uploadedAt: this.formatDate(document.createdAt),
      status: document.status,
      progress,
      pages: 0,
      summary:
        document.status === "READY"
          ? "Documento listo para generar material de estudio."
          : document.status === "FAILED"
            ? "No se pudo procesar el documento."
            : "Procesando el contenido del documento.",
      failureReason: document.failureReason,
    };
  }

  private upsertDocument(document: StudyDocument): void {
    this.rawDocuments.update((documents) =>
      documents.some((item) => item.id === document.id)
        ? documents.map((item) => (item.id === document.id ? document : item))
        : [document, ...documents],
    );
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  private formatDate(value: string): string {
    return new Intl.DateTimeFormat("es-SV", { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(value),
    );
  }
  private isSummary(payload: SummaryPayload | FlashcardPayload): payload is SummaryPayload {
    return typeof payload === "object" && payload !== null && "summary" in payload;
  }
  private isFlashcards(payload: SummaryPayload | FlashcardPayload): payload is FlashcardPayload {
    return typeof payload === "object" && payload !== null && "flashcards" in payload;
  }
}
