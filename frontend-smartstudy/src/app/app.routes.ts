import { Routes } from '@angular/router';
import { ShellComponent } from './layout/shell.component';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent)
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'documents', loadComponent: () => import('./features/documents/documents.component').then((m) => m.DocumentsComponent) },
      { path: 'documents/:id', loadComponent: () => import('./features/documents/document-detail.component').then((m) => m.DocumentDetailComponent) },
      { path: 'flashcards', pathMatch: 'full', loadComponent: () => import('./features/flashcards/practice-selection.component').then((m) => m.PracticeSelectionComponent) },
      { path: 'flashcards/important', loadComponent: () => import('./features/flashcards/flashcards.component').then((m) => m.FlashcardsComponent) },
      { path: 'flashcards/intensive', loadComponent: () => import('./features/flashcards/intensive-review.component').then((m) => m.IntensiveReviewComponent) }
    ]
  },
  { path: '**', redirectTo: 'login' }
];
