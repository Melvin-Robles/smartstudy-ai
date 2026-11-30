import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, finalize, map, of, Subject, switchMap, takeUntil } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FlashcardPayload, GeneratedArtifact, SummaryPayload } from '../../core/models';
import { StudyStore } from '../../core/study.store';
import { AuthStore } from '../../core/auth.store';
import { uiError } from '../../core/ui-error';
import { ArtifactMetadataComponent } from '../../shared/artifact-metadata.component';

@Component({
  selector: 'app-document-detail',
  standalone: true,
  imports: [RouterLink, ArtifactMetadataComponent],
  template: `
    @if (errorMessage()) { <div class="form-alert error" role="alert">{{ errorMessage() }}</div> }
    @if (loadingDocument() && !document()) {
      <div class="empty-state" role="status"><span><i class="uil uil-file-alt"></i></span><p>Cargando documento...</p></div>
    } @else if (document(); as item) {
      <div class="detail-page">
        <a class="back-link" routerLink="/documents"><i class="uil uil-arrow-left"></i> Volver a documentos</a>
        <div class="detail-heading"><div><div class="detail-title-line"><span class="file-icon large">{{ item.type }}</span><div><span class="eyebrow teal">{{ item.status === 'READY' ? 'DOCUMENTO LISTO' : 'PROCESANDO DOCUMENTO' }}</span><h1>{{ item.name }}</h1><p>{{ item.size }} | Cargado {{ item.uploadedAt.toLowerCase() }}</p></div></div></div><div class="detail-actions"><button class="icon-button danger" type="button" (click)="remove()" aria-label="Eliminar documento"><i class="uil uil-trash-alt"></i></button></div></div>
        <div class="detail-grid">
          <section class="panel summary-panel">
            <div class="panel-heading"><div><span class="eyebrow teal">RESUMEN GENERADO</span><h2>Lo esencial, en contexto</h2></div><span class="status-chip" [class.success]="summaryArtifact()">{{ summaryArtifact() ? 'Trazable' : 'Pendiente' }}</span></div>
            @if (summaryArtifact(); as summary) {
              @if (isSummary(summary.payload)) {
                <div class="summary-callout"><span class="summary-mark"><i class="uil uil-brain"></i></span><p>{{ summary.payload.summary }}</p></div>
                <h3>{{ auth.profile() === 'GUIDED' ? 'Ideas para recordar' : 'Ideas principales' }}</h3>
                <ol class="insight-list">@for (point of summary.payload.keyPoints; track $index) {<li><strong>{{ point }}</strong><span>Idea del material de estudio.</span></li>}</ol>
                <h3>Referencias al documento</h3>
                <ul class="source-quotes">@for (ref of summary.payload.sourceRefs; track $index) {<li>“{{ ref.quote }}” @if (ref.location) { ({{ ref.location }}) }</li>}</ul>
              }
            } @else {
              <div class="summary-callout"><span class="summary-mark"><i class="uil uil-brain"></i></span><p>{{ auth.profile() ? item.summary : 'Completa tu perfil para generar explicaciones adaptadas.' }}</p></div>
              <button class="secondary-button" type="button" (click)="generateSummary()" [disabled]="item.status !== 'READY' || generationBusy() || !auth.profile() || loadingDocument()">{{ generatingSummary() ? 'Generando...' : 'Generar resumen con IA' }}</button>
            }
          </section>
          <aside class="detail-side">
            <div class="panel artifact-panel">
              <span class="eyebrow">MATERIAL DE ESTUDIO</span><h2>Listo para practicar</h2>
              <p>{{ cardsCount() ? 'Este documento tiene material generado con referencia a su contenido fuente.' : 'Genera flashcards compatibles para practicar este documento.' }}</p>
              <div class="artifact-row"><span class="artifact-icon teal-bg"><i class="uil uil-book-open"></i></span><div><strong>{{ cardsCount() }} flashcards</strong><small>Conceptos clave para repasar</small></div>@if (practiceParams(); as params) {<a routerLink="/flashcards" [queryParams]="params" aria-label="Practicar las flashcards de este documento"><i class="uil uil-arrow-right"></i></a>}</div>
              @if (practiceParams(); as params) {
                <a class="secondary-button full" routerLink="/flashcards" [queryParams]="params">Practicar flashcards <i class="uil uil-arrow-right"></i></a>
              } @else {
                <button class="secondary-button full" type="button" (click)="generateFlashcards()" [disabled]="item.status !== 'READY' || generationBusy() || !auth.profile() || loadingDocument()">{{ generatingFlashcards() ? 'Generando...' : 'Generar flashcards con IA' }}</button>
              }
            </div>
            <div class="panel trace-panel">
              <span class="eyebrow teal">TRAZABILIDAD</span><h3>Cómo se generó</h3>
              @for (artifact of visibleArtifacts(); track artifact.id) {
                <div class="trace-item"><span><i class="uil uil-check"></i></span><div><strong>{{ artifact.type === 'SUMMARY' ? 'Resumen' : 'Flashcards' }}</strong><small>Referencias y estructura verificadas por la API</small></div></div>
                <app-artifact-metadata [artifact]="artifact" />
              } @empty {
                <p>Los datos del modelo y la skill aparecerán después de generar material compatible.</p>
              }
            </div>
          </aside>
        </div>
      </div>
    } @else {
      <div class="empty-state"><span><i class="uil uil-search"></i></span><h2>Documento no encontrado</h2><a routerLink="/documents" class="primary-button">Volver a documentos</a></div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly study = inject(StudyStore);
  readonly auth = inject(AuthStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly selectionChanged = new Subject<void>();
  private readonly documentId = signal('');
  readonly document = computed(() => this.study.getDocument(this.documentId()));
  readonly summaryArtifact = computed(() => this.study.latestArtifact(this.documentId(), 'SUMMARY'));
  readonly flashcardArtifact = computed(() => this.study.latestArtifact(this.documentId(), 'FLASHCARDS'));
  readonly visibleArtifacts = computed(() => [this.summaryArtifact(),this.flashcardArtifact()].filter((artifact): artifact is GeneratedArtifact => Boolean(artifact)));
  readonly cardsCount = computed(() => {
    const artifact = this.flashcardArtifact();
    return artifact ? this.study.cardsFor(this.documentId(),artifact.id).length : 0;
  });
  readonly practiceParams = computed(() => {
    const artifact = this.flashcardArtifact();
    return artifact && this.cardsCount() ? { documentId:this.documentId(),artifactId:artifact.id } : null;
  });
  readonly errorMessage = signal('');
  readonly loadingDocument = signal(false);
  readonly generatingSummary = signal(false);
  readonly generatingFlashcards = signal(false);
  readonly generationBusy = computed(() => this.generatingSummary() || this.generatingFlashcards());

  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.auth.profileChanges$]).pipe(
      map(([params,profile]) => ({ id:params.get('id') ?? '', profile })),
      distinctUntilChanged((a,b) => a.id === b.id && a.profile === b.profile),
      switchMap(({id,profile}) => {
        this.selectionChanged.next();
        this.documentId.set(id);
        this.errorMessage.set('');
        if (!id || !this.auth.user()) return of(null);
        this.loadingDocument.set(true);
        return this.study.loadDocument(id).pipe(
          switchMap(document => profile && document.status === 'READY' ? this.study.loadArtifacts(id) : of([])),
          catchError(error => { this.setError(error); return of(null); }),
          finalize(() => this.loadingDocument.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  generateSummary(): void { this.generate('SUMMARY'); }
  generateFlashcards(): void { this.generate('FLASHCARDS'); }

  private generate(type: 'SUMMARY'|'FLASHCARDS'): void {
    if (!this.auth.profile() || this.document()?.status !== 'READY' || this.generationBusy() || this.loadingDocument()) return;
    const id = this.documentId();
    const busy = type === 'SUMMARY' ? this.generatingSummary : this.generatingFlashcards;
    busy.set(true);
    this.errorMessage.set('');
    const request = type === 'SUMMARY' ? this.study.generateSummary(id) : this.study.generateFlashcards(id);
    request.pipe(takeUntil(this.selectionChanged), takeUntilDestroyed(this.destroyRef), finalize(() => busy.set(false))).subscribe({
      error: error => this.setError(error),
    });
  }

  remove(): void {
    this.study.remove(this.documentId()).pipe(takeUntil(this.selectionChanged),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => void this.router.navigateByUrl('/documents'),
      error: error => this.setError(error),
    });
  }

  isSummary(payload: SummaryPayload | FlashcardPayload): payload is SummaryPayload { return 'summary' in payload; }
  private setError(error: unknown): void { this.errorMessage.set(uiError(error)); }
}
