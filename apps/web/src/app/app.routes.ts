import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/landing/landing-page/landing-page').then((module) => module.LandingPage),
  },
  {
    path: 'assistant',
    loadComponent: () =>
      import('./features/chat/chat-page/chat-page').then((module) => module.ChatPage),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
