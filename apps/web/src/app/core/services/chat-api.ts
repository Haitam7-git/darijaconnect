import { Injectable } from '@angular/core';
import { Observable, of, delay } from 'rxjs';

import { ChatRequest, ChatResponse } from '../../features/chat/models/chat-api.model';

@Injectable({
  providedIn: 'root',
})
export class ChatApi {
  ask(request: ChatRequest): Observable<ChatResponse> {
    const question = request.question.trim();

    if (!question || question.length > 2000) {
      throw new Error('La question doit contenir entre 1 et 2000 caractères.');
    }

    // Simulation locale : aucun appel à NestJS ou au LLM.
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
