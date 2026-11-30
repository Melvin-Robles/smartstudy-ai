import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, finalize, map, of, switchMap } from 'rxjs';
import { AuthStore } from '../../core/auth.store';
import { GeneratedArtifact } from '../../core/models';
import { StudyStore } from '../../core/study.store';
import { StudyOperationError, uiError } from '../../core/ui-error';
import { artifactVersionLabel } from '../../shared/artifact-version';

/**
 * Vista previa a la práctica: elige documento y versión de flashcards (nunca se escoge una en silencio)
 * y después el modo "Repasa lo importante" o "Repaso intensivo".
 */
@Component({
  selector: 'app-practice-selection',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="practice-page">
      <a class="back-link" routerLink="/dashboard"><i class="uil uil-arrow-left"></i> Volver al inicio</a>
      <div class="practice-heading"><div><h1>Elige cómo practicar</h1></div></div>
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
        } @else {
          @if (selectedDocumentId() && !versions().length) {
            <div class="empty-state"><span><i class="uil uil-book-open"></i></span><h2>No hay flashcards compatibles</h2><p>Genera flashcards con tu perfil actual desde el documento.</p><a [routerLink]="['/documents', selectedDocumentId()]" class="primary-button">Abrir documento</a></div>
          }
          <div class="mode-grid">
            @if (practiceParams(); as params) {
              <a class="mode-card" routerLink="/flashcards/important" [queryParams]="params"><span class="mode-icon"><i class="uil uil-star"></i></span><h2>Repasa lo importante</h2><p>Una flashcard a la vez. Marca las que ya conoces y repasa las demás hasta completar el 100 %.</p><span class="text-link">Comenzar <i class="uil uil-arrow-right"></i></span></a>
              <a class="mode-card" routerLink="/flashcards/intensive" [queryParams]="params"><span class="mode-icon teal-bg"><i class="uil uil-bolt-alt"></i></span><h2>Repaso intensivo</h2><p>Una cuadrícula con todas las flashcards. Gira una a la vez para ver la respuesta; vuelve sola a la pregunta a los 10 segundos.</p><span class="text-link">Comenzar <i class="uil uil-arrow-right"></i></span></a>
            } @else {
              <div class="mode-card disabled" aria-disabled="true"><span class="mode-icon"><i class="uil uil-star"></i></span><h2>Repasa lo importante</h2><p>Selecciona un documento y una versión de flashcards para comenzar.</p></div>
              <div class="mode-card disabled" aria-disabled="true"><span class="mode-icon teal-bg"><i class="uil uil-bolt-alt"></i></span><h2>Repaso intensivo</h2><p>Selecciona un documento y una versión de flashcards para comenzar.</p></div>
            }
          </div>
          @if (!readyDocuments().length) {
            <div class="empty-state"><span><i class="uil uil-file-alt"></i></span><h2>No hay documentos listos</h2><p>Carga un documento y genera flashcards con IA local para comenzar.</p><a routerLink="/documents" class="primary-button">Ir a documentos</a></div>
          }
        }
      } @else {
        <div class="empty-state"><span><i class="uil uil-book-open"></i></span><h2>Completa tu perfil educativo</h2><p>Después podrás seleccionar material de práctica adaptado a tu perfil.</p></div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PracticeSelectionComponent implements OnInit {
  readonly study = inject(StudyStore);
  readonly auth = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly selectedDocumentId = signal('');
  readonly selectedArtifactId = signal('');
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly readyDocuments = computed(() => this.study.documents().filter((document) => document.status === 'READY'));
  readonly versions = computed(() => this.study.artifactsFor(this.selectedDocumentId()).filter((artifact) => artifact.type === 'FLASHCARDS'));
  readonly selectedArtifact = computed(() => this.versions().find((artifact) => artifact.id === this.selectedArtifactId()));
  /** Parámetros exactos de práctica; null mientras falte documento o versión válida. */
  readonly practiceParams = computed(() => {
    const artifact = this.selectedArtifact();
    return artifact ? { documentId: this.selectedDocumentId(), artifactId: artifact.id } : null;
  });

  ngOnInit(): void {
    combineLatest([this.route.queryParamMap, this.auth.profileChanges$]).pipe(
      map(([params, profile]) => ({ documentId: params.get('documentId') ?? '', artifactId: params.get('artifactId') ?? '', profile })),
      distinctUntilChanged((a, b) => a.documentId === b.documentId && a.artifactId === b.artifactId && a.profile === b.profile),
      switchMap(({ documentId, artifactId, profile }) => {
        this.selectedDocumentId.set(documentId);
        this.selectedArtifactId.set(artifactId);
        this.errorMessage.set('');
        if (!profile) return of(null);
        this.loading.set(true);
        return this.study.loadDocuments().pipe(
          switchMap((documents) => {
            if (!documentId) return of(null);
            if (!documents.some((document) => document.id === documentId && document.status === 'READY')) {
              throw new StudyOperationError('El documento seleccionado no está disponible para practicar.');
            }
            return this.study.loadArtifacts(documentId).pipe(
              map((artifacts) => {
                if (artifactId && !artifacts.some((artifact) => artifact.id === artifactId && artifact.type === 'FLASHCARDS')) {
                  throw new StudyOperationError('Las flashcards seleccionadas ya no son compatibles. Elige otra versión o genera material nuevo.');
                }
                return null;
              }),
            );
          }),
          catchError((error) => { this.errorMessage.set(uiError(error, 'No se pudo cargar el material de estudio.')); return of(null); }),
          finalize(() => this.loading.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  selectDocument(event: Event): void {
    const documentId = (event.target as HTMLSelectElement).value;
    void this.router.navigate(['/flashcards'], { queryParams: documentId ? { documentId } : {} });
  }

  selectArtifact(event: Event): void {
    const artifactId = (event.target as HTMLSelectElement).value;
    const documentId = this.selectedDocumentId();
    void this.router.navigate(['/flashcards'], { queryParams: artifactId ? { documentId, artifactId } : { documentId } });
  }

  versionLabel(artifact: GeneratedArtifact): string {
    return artifactVersionLabel(artifact);
  }
}
