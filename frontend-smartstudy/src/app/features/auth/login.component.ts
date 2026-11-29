import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthStore } from '../../core/auth.store';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ageValidators } from '../../core/educational-profile';
import { uiError } from '../../core/ui-error';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <main class="login-page">
      <section class="login-panel" aria-labelledby="login-title">
        <a class="login-brand" href="/login" aria-label="SmartStudyAI, ir al inicio">
          <span class="login-brand__mark" aria-hidden="true"><img src="/assets/images/LogoSmart.png" alt="" /></span>
          <span>SmartStudy<span>AI</span></span>
        </a>

        <div class="login-content">
          <h1 id="login-title">{{ isRegisterMode() ? 'Crea tu espacio' : 'Entra a tu espacio' }}</h1>
          <p class="login-intro">{{ isRegisterMode() ? 'Crea una cuenta y empieza a convertir tus documentos en avance.' : 'Continúa donde lo dejaste y convierte el estudio en avance.' }}</p>

          @if (submitted() && form.invalid) {
            <div class="form-alert error" role="alert">Revisa los campos marcados antes de continuar.</div>
          }
          @if (errorMessage()) {
            <div class="form-alert error" role="alert">{{ errorMessage() }}</div>
          }

          <form class="login-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <label class="field-label" for="email">Email</label>
            <div class="input-wrap">
              <i class="uil uil-envelope input-icon" aria-hidden="true"></i>
              <input id="email" class="text-input" type="email" formControlName="email" placeholder="nombre@universidad.edu" autocomplete="email" [class.invalid]="emailInvalid()" />
            </div>
            @if (emailInvalid()) { <span class="field-error">Ingresa un email válido.</span> }

            <div class="field-heading"><label class="field-label" for="password">Contraseña</label>@if (!isRegisterMode()) { <a href="/login" (click)="$event.preventDefault()">¿Olvidaste tu contraseña?</a> }</div>
            <div class="password-wrap">
              <i class="uil uil-lock input-icon" aria-hidden="true"></i>
              <input id="password" class="text-input" [type]="showPassword() ? 'text' : 'password'" formControlName="password" placeholder="Tu contraseña" [attr.autocomplete]="isRegisterMode() ? 'new-password' : 'current-password'" [class.invalid]="passwordInvalid()" />
              <button type="button" class="password-toggle" (click)="showPassword.set(!showPassword())" [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"><i class="uil" [class.uil-eye-slash]="showPassword()" [class.uil-eye]="!showPassword()"></i></button>
            </div>
            @if (passwordInvalid()) { <span class="field-error">La contraseña debe tener al menos 8 caracteres.</span> }

            @if (isRegisterMode()) {
              <div class="field-heading"><label class="field-label" for="ageYears">Edad en años</label></div>
              <div class="input-wrap">
                <i class="uil uil-user input-icon" aria-hidden="true"></i>
                <input id="ageYears" class="text-input" type="number" min="1" max="120" step="1" inputmode="numeric" formControlName="ageYears" placeholder="Ej. 12" [class.invalid]="ageInvalid()" aria-describedby="age-help" />
              </div>
              <small id="age-help" class="age-help">Solo se guardará tu perfil educativo, no tu edad exacta.</small>
              @if (ageInvalid()) { <span class="field-error">Ingresa una edad entera entre 1 y 120.</span> }
            }

            <button class="primary-button full login-submit" type="submit" [disabled]="loading()">{{ loading() ? 'Conectando...' : (isRegisterMode() ? 'Crear cuenta' : 'Iniciar sesión') }}</button>
          </form>

          <div class="divider"><span>o</span></div>
          <button class="secondary-link login-signup full" type="button" (click)="toggleMode()" [disabled]="loading()">{{ isRegisterMode() ? 'Ya tengo una cuenta' : 'Crear una cuenta gratuita' }}</button>
        </div>
      </section>

      <aside class="login-visual" aria-label="Tu espacio de estudio">
        <img src="/assets/images/IsometricLogin.png" alt="Laptop con libros, una lista de tareas y una ruta de estudio" />
      </aside>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthStore);
  private readonly destroyRef = inject(DestroyRef);
  readonly submitted = signal(false);
  readonly showPassword = signal(false);
  readonly loading = signal(false);
  readonly isRegisterMode = signal(false);
  readonly errorMessage = signal('');
  readonly form = this.fb.group({
    email: this.fb.nonNullable.control('', [Validators.required, Validators.email]),
    password: this.fb.nonNullable.control('', [Validators.required, Validators.minLength(8)]),
    ageYears: new FormControl<number | null>({ value: null, disabled: true }, ageValidators),
  });

  emailInvalid(): boolean { const control = this.form.controls.email; return control.invalid && (control.touched || this.submitted()); }
  passwordInvalid(): boolean { const control = this.form.controls.password; return control.invalid && (control.touched || this.submitted()); }

  ageInvalid(): boolean { const control = this.form.controls.ageYears; return control.invalid && (control.touched || this.submitted()); }

  toggleMode(): void {
    if (this.loading()) return;
    this.isRegisterMode.update(value => !value);
    const age = this.form.controls.ageYears;
    age.reset(null);
    if (this.isRegisterMode()) age.enable(); else age.disable();
    this.submitted.set(false);
    this.errorMessage.set('');
  }

  submit(): void {
    if (this.loading()) return;
    this.submitted.set(true);
    this.errorMessage.set('');
    if (this.form.invalid) return;
    const { email, password, ageYears } = this.form.getRawValue();
    if (this.isRegisterMode() && ageYears === null) return;
    this.loading.set(true);
    const request = this.isRegisterMode() && ageYears !== null
      ? this.auth.register(email, password, ageYears)
      : this.auth.login(email, password);
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))).subscribe({
      next: () => {
        this.form.controls.ageYears.reset(null);
        this.form.controls.password.reset('');
        void this.router.navigateByUrl('/dashboard');
      },
      error: error => this.errorMessage.set(uiError(error, 'No se pudo conectar con el backend.')),
    });
  }
}
