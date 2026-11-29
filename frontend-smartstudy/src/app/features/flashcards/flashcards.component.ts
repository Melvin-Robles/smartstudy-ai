import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, finalize, map, of, Subject, switchMap, takeUntil } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { StudyStore } from '../../core/study.store';
import { AuthStore } from '../../core/auth.store';
import { GeneratedArtifact } from '../../core/models';
import { ArtifactMetadataComponent } from '../../shared/artifact-metadata.component';
import { StudyOperationError, uiError } from '../../core/ui-error';

@Component({
  selector: 'app-flashcards',
  standalone: true,
  imports: [RouterLink, ArtifactMetadataComponent],
  template: `
    <div class="practice-page">
      <a class="back-link" routerLink="/dashboard"><i class="uil uil-arrow-left"></i> Volver al inicio</a>
      <div class="practice-heading"><div><h1>Repasa lo importante</h1></div>@if (cards().length && !finished()) {<span class="practice-counter">{{ currentIndex() + 1 }} / {{ cards().length }}</span>}</div>
      @if (errorMessage()) { <div class="form-alert error" role="alert">{{ errorMessage() }}</div> }
      @if (auth.profile()) {
        <section class="panel study-selection" aria-label="Selección del material de práctica">
          <label for="practice-document">Documento
            <select id="practice-document" [value]="selectedDocumentId()" (change)="selectDocument($event)">
              <option value="">Selecciona un documento</option>
              @for (document of readyDocuments(); track document.id) {
                <option [value]="document.id" [selected]="selectedDocumentId() === document.id">{{ document.name }}</option>
              }
            </select>
          </label>
          <label for="practice-artifact">Flashcards
            <select id="practice-artifact" [value]="selectedArtifactId()" [disabled]="!selectedDocumentId() || !versions().length" (change)="selectArtifact($event)">
              <option value="">Selecciona una versión</option>
              @for (artifact of versions(); track artifact.id) {
                <option [value]="artifact.id" [selected]="selectedArtifactId() === artifact.id">{{ versionLabel(artifact) }}</option>
              }
            </select>
          </label>
        </section>
        @if (loading()) {
          <div class="empty-state" role="status"><span><i class="uil uil-book-open"></i></span><p>Cargando material de estudio...</p></div>
        } @else if (finished()) {
          <div class="empty-state"><span><i class="uil uil-check-circle"></i></span><h2>Sesión completada</h2><p>Conocías {{ study.completedCards() }} de {{ cards().length }} tarjetas.</p><a routerLink="/flashcards" class="secondary-button">Elegir material de estudio</a></div>
        } @else if (currentCard(); as card) {
          <div class="practice-layout">
            <section class="practice-main">
              <div class="practice-progress"><span>Progreso de la sesión</span><strong>{{ progress() }}%</strong></div>
              <div class="progress-track"><span [style.width.%]="progress()"></span></div>
              <button class="flashcard" type="button" (click)="flipped.set(!flipped())" [attr.aria-label]="flipped() ? 'Mostrar pregunta' : 'Mostrar respuesta'">
                <span class="flashcard-label">{{ flipped() ? 'RESPUESTA' : 'PREGUNTA' }}</span>
                <strong>{{ flipped() ? card.answer : card.question }}</strong>
                @if (flipped()) { <span class="flashcard-explanation">{{ card.explanation }}</span> }
                <span class="flashcard-source">{{ flipped() ? card.source : 'Haz clic para revelar la respuesta' }}</span>
              </button>
              <div class="practice-actions"><button class="ghost-button" type="button" (click)="mark(false)" [disabled]="submitting()">Repasar después</button><button class="primary-button" type="button" (click)="mark(true)" [disabled]="submitting()">Lo sé <i class="uil uil-arrow-right"></i></button></div>
            </section>
            <aside class="practice-aside panel"><span class="eyebrow">RESUMEN DE SESIÓN</span><div class="session-score"><strong>{{ study.completedCards() }}</strong><span>de {{ cards().length }} conocidas</span></div><div class="session-bar"><span [style.width.%]="progress()"></span></div>
              @if (selectedArtifact(); as artifact) {
                <app-artifact-metadata [artifact]="artifact" />
              }
              <p>{{ auth.profile() === 'GUIDED' ? 'Lee la pregunta, descubre la respuesta y repasa con calma.' : 'Contrasta cada concepto y su explicación con la referencia documental.' }}</p>
              <a routerLink="/documents" class="text-link">Ver documentos <i class="uil uil-arrow-right"></i></a>
            </aside>
          </div>
        } @else {
          <div class="empty-state"><span><i class="uil uil-book-open"></i></span><h2>{{ selectedDocumentId() && !versions().length ? 'No hay flashcards compatibles' : 'Elige tus flashcards' }}</h2><p>Selecciona un documento y una versión, o genera material de estudio desde tu biblioteca.</p><a routerLink="/documents" class="primary-button">Ir a documentos</a></div>
        }
      } @else {
        <div class="empty-state"><span><i class="uil uil-book-open"></i></span><h2>Completa tu perfil educativo</h2><p>Después podrás seleccionar material de práctica adaptado a tu perfil.</p></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlashcardsComponent implements OnInit {
  readonly study = inject(StudyStore);
  readonly auth = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly selectionChanged = new Subject<void>();
  readonly selectedDocumentId = signal('');
  readonly selectedArtifactId = signal('');
  readonly readyDocuments = computed(() => this.study.documents().filter(document => document.status === 'READY'));
  readonly versions = computed(() => this.study.artifactsFor(this.selectedDocumentId()).filter(artifact => artifact.type === 'FLASHCARDS'));
  readonly selectedArtifact = computed(() => this.versions().find(artifact => artifact.id === this.selectedArtifactId()));
  readonly cards = computed(() => {
    const session = this.study.activeSession();
    return session?.documentId === this.selectedDocumentId() && session?.artifactId === this.selectedArtifactId() ? this.study.sessionCards() : [];
  });
  readonly currentIndex = signal(0);
  readonly flipped = signal(false);
  readonly errorMessage = signal('');
  readonly loading = signal(false);
  readonly submitting = signal(false);
  readonly currentCard = computed(() => this.cards()[this.currentIndex()] ?? null);
  readonly finished = computed(() => this.cards().length > 0 && this.currentIndex() >= this.cards().length);
  readonly progress = computed(() => this.cards().length ? Math.round((this.study.attemptedCards() / this.cards().length) * 100) : 0);

  ngOnInit(): void {
    combineLatest([this.route.queryParamMap, this.auth.profileChanges$]).pipe(
      map(([params, profile]) => ({ documentId: params.get('documentId') ?? '', artifactId: params.get('artifactId') ?? '', profile })),
      distinctUntilChanged((a,b) => a.documentId === b.documentId && a.artifactId === b.artifactId && a.profile === b.profile),
      switchMap(({documentId, artifactId, profile}) => {
        this.selectionChanged.next();
        this.study.clearActiveSession();
        this.selectedDocumentId.set(documentId);
        this.selectedArtifactId.set(artifactId);
        this.errorMessage.set('');
        this.currentIndex.set(0);
        this.flipped.set(false);
        if (!profile) return of(null);
        this.loading.set(true);
        return this.study.loadDocuments().pipe(
          switchMap(documents => {
            if (!documentId) return of(null);
            if (!documents.some(document => document.id === documentId && document.status === 'READY')) {
              throw new StudyOperationError('El documento seleccionado no está disponible para practicar.');
            }
            return this.study.loadArtifacts(documentId).pipe(
              switchMap(artifacts => {
                if (!artifactId) return of(null);
                if (!artifacts.some(artifact => artifact.id === artifactId && artifact.type === 'FLASHCARDS')) {
                  throw new StudyOperationError('Las flashcards seleccionadas ya no son compatibles. Elige otra versión o genera material nuevo.');
                }
                return this.study.createSession(documentId, artifactId);
              }),
            );
          }),
          catchError(error => { this.setError(error); return of(null); }),
          finalize(() => this.loading.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  selectDocument(event: Event): void {
    const documentId = (event.target as HTMLSelectElement).value;
    void this.router.navigate(['/flashcards'], {queryParams: documentId ? {documentId} : {}});
  }

  selectArtifact(event: Event): void {
    const artifactId = (event.target as HTMLSelectElement).value;
    const documentId = this.selectedDocumentId();
    void this.router.navigate(['/flashcards'], {queryParams: artifactId ? {documentId, artifactId} : {documentId}});
  }

  versionLabel(artifact: GeneratedArtifact): string {
    const date = new Intl.DateTimeFormat('es-SV', {dateStyle:'short',timeStyle:'short'}).format(new Date(artifact.createdAt));
    return `${date} · v${artifact.skillVersion} · ${artifact.id.slice(-6)}`;
  }

  mark(correct: boolean): void {
    const session = this.study.activeSession();
    if (!session || !this.currentCard() || this.submitting()) return;
    const index = this.currentIndex();
    this.submitting.set(true);
    this.errorMessage.set('');
    this.study.recordAttempt(session.id, index, correct).pipe(
      takeUntil(this.selectionChanged),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.submitting.set(false)),
    ).subscribe({
      next: () => {
        if (this.study.activeSession()?.id !== session.id) return;
        this.currentIndex.set(index + 1);
        this.flipped.set(false);
      },
      error: error => this.setError(error),
    });
  }

  private setError(error: unknown): void {
    this.errorMessage.set(uiError(error, 'No se pudo cargar la sesión de estudio.'));
  }
}
