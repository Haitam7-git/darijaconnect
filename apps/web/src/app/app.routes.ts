import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/home/home-page/home-page').then(m => m.HomePage) },
  { path: 'chat', loadComponent: () => import('./features/chat/chat-page/chat-page').then(m => m.ChatPage) },
  { path: 'sources', loadComponent: () => import('./features/sources/sources-page/sources-page').then(m => m.SourcesPage) },
  // Visually faithful to the Stitch admin prototype. Deliberately NOT a real admin console.
  // No privileged write API is exposed until authenticated endpoints and RBAC are implemented.
  { path: 'admin-demo', loadComponent: () => import('./features/admin/admin-demo-page/admin-demo-page').then(m => m.AdminDemoPage) },
  { path: '**', redirectTo: '' },
];
