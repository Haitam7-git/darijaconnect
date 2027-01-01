import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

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

interface ExampleCard {
  key: 'birth' | 'passport' | 'place' | 'cnie';
  icon: string;
  label: string;
  question: string;
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chat-page.html',
})
export class ChatPage {
  private readonly chatApi = inject(ChatApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute, { optional: true });

  private nextId = 2;
  question = '';

  readonly language = signal<ChatLanguage>(this.initialLanguage());
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly helpOpen = signal(false);
  readonly guideOpen = signal(true);
  readonly sourcesSheetOpen = signal(false);
  readonly translations = CHAT_TRANSLATIONS;
  readonly messages = signal<ChatMessage[]>([this.welcomeMessage()]);
  readonly latestSources = computed(() => {
    const conversation = this.messages();
    for (let index = conversation.length - 1; index >= 0; index -= 1) {
      const message = conversation[index];
      if (message.role === 'assistant' && index > 0) {
        return message.sources ?? [];
      }
    }
    return [];
  });
  readonly conversationStarted = computed(() => this.messages().length > 1);

  @ViewChild('messagesContainer')
  private messagesContainer?: ElementRef<HTMLElement>;

  private initialLanguage(): ChatLanguage {
    const value = this.route?.snapshot.queryParamMap.get('lang');
    return value === 'ar' || value === 'darija' ? value : 'fr';
  }

  private welcomeMessage(): ChatMessage {
    return {
      id: 1,
      role: 'assistant',
      content: CHAT_TRANSLATIONS[this.language()].welcome,
      sources: [],
    };
  }

  get t() {
    return this.translations[this.language()];
  }

  get isRtl(): boolean {
    return this.language() !== 'fr';
  }

  get exampleCards(): ExampleCard[] {
    return [
      { key: 'birth', icon: 'article', label: this.t.exampleBirthTitle, question: this.t.exampleBirth },
      { key: 'passport', icon: 'flight_takeoff', label: this.t.examplePassportTitle, question: this.t.examplePassport },
      { key: 'place', icon: 'location_city', label: this.t.examplePlaceTitle, question: this.t.examplePlace },
      { key: 'cnie', icon: 'badge', label: this.t.exampleCnieTitle, question: this.t.exampleCnie },
    ];
  }

  private scrollToBottom(): void {
    this.changeDetectorRef.detectChanges();
    const container = this.messagesContainer?.nativeElement;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }

  sendMessage(): void {
    const text = this.question.trim();
    if (!text || text.length > 2000 || this.loading()) {
      return;
    }

    this.messages.update((messages) => [
      ...messages,
      { id: this.nextId++, role: 'user', content: text },
    ]);
    this.question = '';
    this.error.set(null);
    this.loading.set(true);
    this.sourcesSheetOpen.set(false);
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
              sources: response.sources ?? [],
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
        message.id === 1 && message.role === 'assistant' && messages.length === 1
          ? { ...message, content: CHAT_TRANSLATIONS[language].welcome }
          : message,
      ),
    );
    if (this.error()) {
      this.error.set(CHAT_TRANSLATIONS[language].error);
    }
  }

  selectExample(question: string): void {
    if (this.loading()) {
      return;
    }
    this.question = question;
    this.sendMessage();
  }

  newConversation(): void {
    this.nextId = 2;
    this.question = '';
    this.error.set(null);
    this.loading.set(false);
    this.sourcesSheetOpen.set(false);
    this.messages.set([this.welcomeMessage()]);
    this.guideOpen.set(true);
  }

  toggleHelp(): void {
    this.helpOpen.update((open) => !open);
  }

  closeHelp(): void {
    this.helpOpen.set(false);
  }

  closeGuide(): void {
    this.guideOpen.set(false);
  }

  reopenGuide(): void {
    this.guideOpen.set(true);
    this.helpOpen.set(false);
  }

  toggleSources(): void {
    this.sourcesSheetOpen.update((open) => !open);
  }
}
