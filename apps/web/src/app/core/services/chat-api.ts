import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { delay, Observable, of } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ChatRequest, ChatResponse } from '../../features/chat/models/chat-api.model';

@Injectable({
  providedIn: 'root',
})
export class ChatApi {
  private readonly http = inject(HttpClient);

  ask(request: ChatRequest): Observable<ChatResponse> {
    const question = request.question.trim();

    if (!question || question.length > 2000) {
      throw new Error('La question doit contenir entre 1 et 2000 caractères.');
    }

    const payload: ChatRequest = {
      ...request,
      question,
    };

    if (environment.useMockChat) {
      return this.mockResponse();
    }

    return this.http.post<ChatResponse>(`${environment.apiUrl}/chat/query`, payload);
  }

  private mockResponse(): Observable<ChatResponse> {
    const response: ChatResponse = {
      requestId: crypto.randomUUID(),
      status: 'insufficient_sources',
      language: 'fr',
      answer: 'Votre question a été reçue. Le service de réponse sera connecté prochainement.',
      sources: [],
    };

    return of(response).pipe(delay(500));
  }
}
