import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, finalize, map, of, switchMap } from 'rxjs';
import { AuthStore } from '../../core/auth.store';
import { StudyStore } from '../../core/study.store';
import { StudyOperationError, uiError } from '../../core/ui-error';
import { ArtifactMetadataComponent } from '../../shared/artifact-metadata.component';

/** Tiempo que la respuesta permanece visible antes de que la flashcard vuelva a la pregunta. */
export const INTENSIVE_FLIP_SECONDS = 10;

/** Modo "Repaso intensivo": cuadrícula con una sola flashcard girada a la vez y progreso por tarjetas giradas. */
@Component({
  selector: 'app-intensive-review',
  standalone: true,
  imports: [RouterLink, ArtifactMetadataComponent],
  template: `
    <div class="practice-page"><a class="back-link" routerLink="/flashcards" [queryParams]="backParams()"><i class="uil uil-arrow-left"></i> Volver a modos de práctica</a><div class="practice-heading"><div><h1>Repaso intensivo</h1></div>@if (cards().length) {<span class="practice-counter">{{ seenCount() }} / {{ cards().length }}</span>}</div>
      @if (errorMessage()) { <div class="form-alert error" role="alert">{{ errorMessage() }}</div> }
      @if (loading()) {
        <div class="empty-state" role="status"><span><i class="uil uil-book-open"></i></span><p>Cargando material de estudio...</p></div>
      } @else if (cards().length) {
        <div class="practice-layout"><section class="practice-main"><div class="practice-progress"><span>Progreso del repaso</span><strong>{{ progress() }}%</strong></div><div class="progress-track"><span [style.width.%]="progress()"></span></div>
          <div class="flip-grid">
            @for (card of cards(); track card.id; let i = $index) {
              <button class="flip-card" type="button" [class.is-flipped]="flippedIndex() === i" [class.is-seen]="seen().has(i)" (click)="toggle(i)" [attr.aria-pressed]="flippedIndex() === i" [attr.aria-label]="flippedIndex() === i ? 'Flashcard ' + (i + 1) + ': mostrar pregunta' : 'Flashcard ' + (i + 1) + ': mostrar respuesta'">
                <span class="flip-inner">
                  <span class="flip-face flip-front"><span class="flashcard-label">PREGUNTA {{ i + 1 }}</span><span [class]="'flip-text question ' + sizeClass(card.question)">{{ card.question }}</span>@if (seen().has(i)) {<span class="flip-seen"><i class="uil uil-check"></i> Girada</span>}</span>
                  <span class="flip-face flip-back"><span class="flashcard-label">RESPUESTA</span><span [class]="'flip-text answer ' + sizeClass(card.answer)">{{ card.answer }}</span><span class="flip-timer" aria-hidden="true"><i></i></span></span>
                </span>
              </button>
            }
          </div>
        </section><aside class="practice-aside panel"><span class="eyebrow">RESUMEN DEL REPASO</span><div class="session-score"><strong>{{ seenCount() }}</strong><span>de {{ cards().length }} giradas</span></div><div class="session-bar"><span [style.width.%]="progress()"></span></div>
          @if (selectedArtifact(); as artifact) { <app-artifact-metadata [artifact]="artifact" /> }
          @if (completed()) {<p role="status">¡Completaste el repaso intensivo! Giraste todas las flashcards.</p><button class="ghost-button" type="button" (click)="reset()">Reiniciar progreso</button>} @else {<p>Selecciona una flashcard para ver su respuesta. Solo una puede estar girada a la vez; vuelve a la pregunta a los {{ flipSeconds }} segundos o al hacer clic de nuevo.</p>}
          <a routerLink="/documents" class="text-link">Ver documentos <i class="uil uil-arrow-right"></i></a></aside></div>
      } @else {
        <div class="empty-state"><span><i class="uil uil-book-open"></i></span><h2>Elige tus flashcards</h2><p>Selecciona un documento y una versión compatible antes de iniciar el repaso intensivo.</p><a routerLink="/flashcards" class="primary-button">Elegir material de estudio</a></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IntensiveReviewComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setTimeout> | null = null;
  readonly study = inject(StudyStore);
  readonly auth = inject(AuthStore);
  readonly flipSeconds = INTENSIVE_FLIP_SECONDS;
  readonly selectedDocumentId = signal('');
  readonly selectedArtifactId = signal('');
  readonly selectedArtifact = computed(() => this.study.artifactsFor(this.selectedDocumentId()).find((artifact) => artifact.id === this.selectedArtifactId() && artifact.type === 'FLASHCARDS'));
  /** Solo las tarjetas del documento y la versión elegidos. */
  readonly cards = computed(() => this.selectedArtifact() ? this.study.cardsFor(this.selectedDocumentId(), this.selectedArtifactId()) : []);
  /** Índice de la única flashcard girada en este momento (null si ninguna). */
  readonly flippedIndex = signal<number | null>(null);
  /** Índices girados al menos una vez: base del progreso. */
  readonly seen = signal<ReadonlySet<number>>(new Set<number>());
  readonly seenCount = computed(() => Math.min(this.seen().size, this.cards().length));
  readonly progress = computed(() => {
    const total = this.cards().length;
    return total ? Math.min(100, Math.round((this.seenCount() / total) * 100)) : 0;
  });
  readonly completed = computed(() => this.cards().length > 0 && this.seenCount() >= this.cards().length);
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly backParams = computed(() => {
    const documentId = this.selectedDocumentId();
    const artifactId = this.selectedArtifactId();
    return documentId ? (artifactId ? { documentId, artifactId } : { documentId }) : {};
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearTimer());
  }

  ngOnInit(): void {
    combineLatest([this.route.queryParamMap, this.auth.profileChanges$]).pipe(
      map(([params, profile]) => ({ documentId: params.get('documentId') ?? '', artifactId: params.get('artifactId') ?? '', profile })),
      distinctUntilChanged((a, b) => a.documentId === b.documentId && a.artifactId === b.artifactId && a.profile === b.profile),
      switchMap(({ documentId, artifactId, profile }) => {
        this.reset();
        this.selectedDocumentId.set(documentId);
        this.selectedArtifactId.set(artifactId);
        this.errorMessage.set('');
        if (!profile) return of(null);
        if (!documentId || !artifactId) {
          void this.router.navigate(['/flashcards'], { queryParams: documentId ? { documentId } : {}, replaceUrl: true });
          return of(null);
        }
        this.loading.set(true);
        return this.study.loadDocuments().pipe(
          switchMap((documents) => {
            if (!documents.some((document) => document.id === documentId && document.status === 'READY')) {
              throw new StudyOperationError('El documento seleccionado no está disponible para practicar.');
            }
            return this.study.loadArtifacts(documentId);
          }),
          map((artifacts) => {
            if (!artifacts.some((artifact) => artifact.id === artifactId && artifact.type === 'FLASHCARDS')) {
              throw new StudyOperationError('Las flashcards seleccionadas ya no son compatibles. Elige otra versión o genera material nuevo.');
            }
            return null;
          }),
          catchError((error) => { this.errorMessage.set(uiError(error, 'No se pudieron cargar las flashcards.')); return of(null); }),
          finalize(() => this.loading.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  /** Clic: gira la card (la anterior, si hay, vuelve a la pregunta) o, si ya está girada, la devuelve a la pregunta. */
  toggle(index: number): void {
    if (index < 0 || index >= this.cards().length) return;
    if (this.flippedIndex() === index) {
      this.unflip();
      return;
    }
    this.clearTimer();
    this.flippedIndex.set(index);
    this.seen.update((current) => new Set(current).add(index));
    this.timer = setTimeout(() => this.unflip(), INTENSIVE_FLIP_SECONDS * 1000);
  }

  /** Reinicia el progreso local del repaso. */
  reset(): void {
    this.unflip();
    this.seen.set(new Set<number>());
  }

  /** Tamaño de letra según la longitud del texto, para que todo quepa sin scroll en tarjetas de tamaño fijo. */
  sizeClass(text: string): string {
    const length = text.length;
    if (length <= 90) return 'size-l';
    if (length <= 180) return 'size-m';
    if (length <= 320) return 'size-s';
    return 'size-xs';
  }

  private unflip(): void {
    this.clearTimer();
    this.flippedIndex.set(null);
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
