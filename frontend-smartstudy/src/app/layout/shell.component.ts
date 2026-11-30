import { ChangeDetectionStrategy, Component, HostListener, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthStore } from '../core/auth.store';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CompleteProfileComponent } from '../features/auth/complete-profile.component';
import { profileLabel } from '../core/educational-profile';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, CompleteProfileComponent],
  template: `
    @if (auth.user()) {
    <div class="app-shell">
      <aside class="sidebar" aria-label="Navegación principal">
        <a class="brand" routerLink="/dashboard" aria-label="SmartStudyAI, ir al inicio">
          <span class="brand-mark" aria-hidden="true"><img src="/assets/images/LogoSmart.png" alt="" /></span>
          <span>SmartStudy<span>AI</span></span>
        </a>

        <div class="sidebar-section-label">Tu espacio</div>
        <nav class="main-nav">
          <a routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"><i class="uil uil-home"></i> Inicio</a>
          <a routerLink="/documents" routerLinkActive="active"><i class="uil uil-file-alt"></i> Mis documentos</a>
          <a routerLink="/flashcards" routerLinkActive="active"><i class="uil uil-book-open"></i> Flashcards</a>
        </nav>
      </aside>

      <main class="main-content">
        <header class="topbar">
          <div class="topbar-actions">
            @if (showUploadButton()) {
              <a routerLink="/documents" class="primary-button topbar-upload">Añadir documento <i class="uil uil-plus" aria-hidden="true"></i></a>
            }
            <span class="status-chip education-chip" [class.success]="auth.profile()" [class.warning]="!auth.profile()" [attr.title]="educationalLabel()">{{ auth.profile() ?? 'Pendiente' }}</span>
            <div class="profile-menu-anchor" (click)="$event.stopPropagation()">
              <button class="avatar small profile-trigger" type="button" aria-label="Abrir menú de perfil" [attr.aria-expanded]="profileMenuOpen()" (click)="profileMenuOpen.set(!profileMenuOpen())">{{ initials() }}</button>
              @if (profileMenuOpen()) {
                <div class="profile-menu" role="menu" aria-label="Menú de perfil">
                  <div class="profile-menu-heading"><span class="avatar small">{{ initials() }}</span><div><strong>{{ displayName() }}</strong><small>{{ educationalLabel() }}</small></div></div>
                  <button class="profile-menu-action" type="button" role="menuitem" (click)="logout()"><i class="uil uil-sign-out-alt" aria-hidden="true"></i> Cerrar sesión</button>
                </div>
              }
            </div>
          </div>
        </header>
        <section class="page-content">@if (auth.profile() === null) { <app-complete-profile /> }<router-outlet /></section>
      </main>
    </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ShellComponent {
  readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  readonly profileMenuOpen = signal(false);
  readonly showUploadButton = signal(true);
  readonly displayName = () => this.auth.user()?.email.split('@')[0] || 'Estudiante';
  readonly educationalLabel = () => profileLabel(this.auth.profile());
  readonly initials = () => this.displayName().slice(0, 2).toUpperCase();

  constructor() {
    this.updateUploadButton(this.router.url);
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd), takeUntilDestroyed()).subscribe((event) => {
      this.updateUploadButton(event.urlAfterRedirects);
    });
  }

  private updateUploadButton(url: string): void {
    this.showUploadButton.set(url.split('?')[0] !== '/documents');
  }

  @HostListener('document:keydown.escape')
  closeProfileMenu(): void {
    this.profileMenuOpen.set(false);
  }

  logout(): void {
    this.profileMenuOpen.set(false);
    this.auth.logout();
  }
}
