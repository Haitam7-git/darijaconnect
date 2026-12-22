import { Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ChatApi } from '../../../core/services/chat-api';
import { ChatSource } from '../models/chat-api.model';
import { CHAT_TRANSLATIONS, ChatLanguage } from '../models/chat-language.model';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatSource[];
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.scss',
})
export class ChatPage {
  private readonly chatApi = inject(ChatApi);
  private readonly destroyRef = inject(DestroyRef);
  private nextId = 2;

  question = '';

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly messages = signal<ChatMessage[]>([
    {
      id: 1,
      role: 'assistant',
      content: 'Bonjour ! Je suis DarijaConnect. Comment puis-je vous aider ?',
    },
  ]);

  sendMessage(): void {
    const text = this.question.trim();

    if (!text || text.length > 2000 || this.loading()) {
      return;
    }

    this.messages.update((messages) => [
      ...messages,
      {
        id: this.nextId++,
        role: 'user',
        content: text,
      },
    ]);

    this.question = '';
    this.error.set(null);
    this.loading.set(true);

    this.chatApi
      .ask({ question: text })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.messages.update((messages) => [
            ...messages,
            {
              id: this.nextId++,
              role: 'assistant',
              content: response.answer,
              sources: response.sources,
            },
          ]);

          this.loading.set(false);
        },
        error: () => {
          this.error.set('Une erreur est survenue. Veuillez réessayer.');
          this.loading.set(false);
        },
      });
  }
  readonly language = signal<ChatLanguage>('fr');

  readonly translations = CHAT_TRANSLATIONS;

  get t() {
    return this.translations[this.language()];
  }

  setLanguage(language: ChatLanguage): void {
    this.language.set(language);

    this.messages.update((messages) =>
      messages.map((message) =>
        message.id === 1 && message.role === 'assistant'
          ? {
              ...message,
              content: CHAT_TRANSLATIONS[language].welcome,
            }
          : message,
      ),
    );
  }
}
