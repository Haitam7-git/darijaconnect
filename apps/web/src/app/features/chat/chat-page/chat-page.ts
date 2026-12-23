import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ChatApi } from '../../../core/services/chat-api';
import { ChatSource, ChatStatus } from '../models/chat-api.model';
import { CHAT_TRANSLATIONS, ChatLanguage } from '../models/chat-language.model';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  status?: ChatStatus;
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
  private readonly changeDetectorRef = inject(ChangeDetectorRef);

  private nextId = 2;

  question = '';

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly language = signal<ChatLanguage>('fr');

  readonly translations = CHAT_TRANSLATIONS;

  readonly messages = signal<ChatMessage[]>([
    {
      id: 1,
      role: 'assistant',
      content: CHAT_TRANSLATIONS.fr.welcome,
    },
  ]);

  @ViewChild('messagesContainer')
  private messagesContainer?: ElementRef<HTMLElement>;

  private scrollToBottom(): void {
    this.changeDetectorRef.detectChanges();

    const container = this.messagesContainer?.nativeElement;

    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }

  get t() {
    return this.translations[this.language()];
  }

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

    this.scrollToBottom();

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
              status: response.status,
              sources: response.sources,
            },
          ]);

          this.loading.set(false);
          this.scrollToBottom();
        },

        error: () => {
          this.error.set(this.t.error);
          this.loading.set(false);
        },
      });
  }

  statusLabel(status: ChatStatus): string {
    switch (status) {
      case 'answered':
        return this.t.answered;

      case 'clarification_needed':
        return this.t.clarificationNeeded;

      case 'insufficient_sources':
        return this.t.insufficientSources;
    }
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

    if (this.error()) {
      this.error.set(CHAT_TRANSLATIONS[language].error);
    }
  }
}
