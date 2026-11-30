import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { finalize } from "rxjs";
import { ageValidators } from "../../core/educational-profile";
import { AuthStore } from "../../core/auth.store";
import { uiError } from "../../core/ui-error";

@Component({
  selector: "app-complete-profile",
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <section class="panel profile-completion" aria-labelledby="complete-profile-title">
      <div>
        <span class="eyebrow teal">PERFIL EDUCATIVO</span>
        <h2 id="complete-profile-title">Completa tu perfil de estudio</h2>
        <p>
          Tu cuenta y documentos se conservan. Indica tu edad una sola vez para adaptar las explicaciones y
          flashcards.
        </p>
        <small>Solo se guardará el perfil educativo, no tu edad exacta.</small>
      </div>
      <form class="profile-completion-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <label class="field-label" for="profile-age-years">Edad en años</label>
        <input
          id="profile-age-years"
          class="text-input"
          type="number"
          min="1"
          max="120"
          step="1"
          inputmode="numeric"
          formControlName="ageYears"
          [class.invalid]="submitted() && ageYears.invalid"
        />
        @if (submitted() && ageYears.invalid) {
          <span class="field-error">Ingresa una edad entera entre 1 y 120.</span>
        }
        @if (errorMessage()) {
          <div class="form-alert error" role="alert">{{ errorMessage() }}</div>
        }
        <button class="primary-button" type="submit" [disabled]="loading()">
          {{ loading() ? "Guardando..." : "Completar perfil" }}
        </button>
      </form>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompleteProfileComponent {
  private readonly auth = inject(AuthStore);
  private readonly destroyRef = inject(DestroyRef);
  readonly ageYears = new FormControl<number | null>(null, ageValidators);
  readonly form = new FormGroup({ ageYears: this.ageYears });
  readonly loading = signal(false);
  readonly submitted = signal(false);
  readonly errorMessage = signal("");

  submit(): void {
    if (this.loading() || this.auth.profile() !== null) return;
    this.submitted.set(true);
    this.errorMessage.set("");
    const age = this.ageYears.value;
    if (this.ageYears.invalid || age === null) return;
    this.loading.set(true);
    this.auth
      .completeProfile(age)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: () => this.ageYears.reset(null),
        error: (error) => this.errorMessage.set(uiError(error)),
      });
  }
}
