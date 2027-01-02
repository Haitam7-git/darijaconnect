import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  ViewChild,
  HostListener,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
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

const EXAMPLES = {
  fr: [
    {
      icon: 'description',
      title: 'Acte de naissance',
      question: 'Comment obtenir mon acte de naissance ?',
    },
    {
      icon: 'flight_takeoff',
      title: 'Passeport biométrique',
      question: 'Quels documents faut-il pour un passeport biométrique marocain ?',
    },
    {
      icon: 'location_city',
      title: 'Lieu de dépôt',
      question: 'Où effectuer une démarche administrative ?',
    },
    {
      icon: 'badge',
      title: 'Carte nationale (CNIE)',
      question: "Comment renouveler ma carte nationale d'identité ?",
    },
  ],
  ar: [
    { icon: 'description', title: 'عقد الازدياد', question: 'كيفاش نحصل على عقد الازدياد ديالي؟' },
    {
      icon: 'flight_takeoff',
      title: 'جواز السفر البيومتري',
      question: 'شنو خاصني باش ندير الباسبور المغربي؟',
    },
    {
      icon: 'location_city',
      title: 'فين نمشي؟',
      question: 'فين خاصني نمشي باش نقضي الغرض الإداري؟',
    },
    { icon: 'badge', title: 'البطاقة الوطنية', question: 'كيفاش نجدد البطاقة الوطنية للتعريف؟' },
  ],
  darija: [
    {
      icon: 'description',
      title: "3aqd l'izdiad",
      question: "Kifach nakhod 3aqd l'izdiad dyali?",
    },
    {
      icon: 'flight_takeoff',
      title: 'Passport biométrique',
      question: 'Chno khasni bach ndir passport marocain?',
    },
    {
      icon: 'location_city',
      title: 'Fin nemchi?',
      question: 'Fin khasni nemchi bach nqdi gharad idari?',
    },
    {
      icon: 'badge',
      title: 'Carte nationale (CNIE)',
      question: 'Kifach njedded la carte nationale dyali?',
    },
  ],
} as const;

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
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private nextId = 2;
  private conversationVersion = 0;

  question = '';
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly language = signal<ChatLanguage>('fr');
  readonly translations = CHAT_TRANSLATIONS;
  readonly messages = signal<ChatMessage[]>([
    { id: 1, role: 'assistant', content: CHAT_TRANSLATIONS.fr.welcome },
  ]);
  readonly guideVisible = signal(true);
  readonly helpOpen = signal(false);
  readonly sidebarOpen = signal(false);
  readonly mobileSourcesOpen = signal(false);
  readonly sourcesExplanationOpen = signal(false);
  readonly latestSources = signal<ChatSource[]>([]);

  @ViewChild('messagesContainer')
  private messagesContainer?: ElementRef<HTMLElement>;

  @ViewChild('helpDialog')
  private helpDialog?: ElementRef<HTMLElement>;

  private helpTrigger?: HTMLButtonElement;

  constructor() {
    // Route is optional to preserve isolated component tests that do not provide a router.
    this.route?.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const lang = params.get('lang');
      if (lang === 'ar' || lang === 'fr' || lang === 'darija') {
        this.setLanguage(lang);
      }
      const prefill = params.get('question');
      if (prefill && prefill.length <= 2000) this.question = prefill;
    });
  }

  private scrollToBottom(): void {
    this.changeDetectorRef.detectChanges();
    const container = this.messagesContainer?.nativeElement;
    if (container) container.scrollTop = container.scrollHeight;
  }

  get t() {
    return this.translations[this.language()];
  }
  get direction(): 'rtl' | 'ltr' {
    return this.language() === 'ar' ? 'rtl' : 'ltr';
  }
  get examples() {
    return EXAMPLES[this.language()];
  }
  get hasConversation(): boolean {
    return this.messages().length > 1;
  }

  chooseExample(text: string): void {
    this.question = text;
    this.sidebarOpen.set(false);
    // The question is a suggestion only. It is never submitted automatically.
  }

  newConversation(): void {
    ++this.conversationVersion;
    this.messages.set([
      { id: this.nextId++, role: 'assistant', content: this.translations[this.language()].welcome },
    ]);
    this.latestSources.set([]);
    this.error.set(null);
    this.loading.set(false);
    this.question = '';
    this.mobileSourcesOpen.set(false);
    this.sidebarOpen.set(false);
    this.guideVisible.set(true);
  }

  sendMessage(): void {
    const text = this.question.trim();
    if (!text || text.length > 2000 || this.loading()) return;
    const version = this.conversationVersion;
    this.messages.update((messages) => [
      ...messages,
      { id: this.nextId++, role: 'user', content: text },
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
          if (version !== this.conversationVersion) return;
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
          this.latestSources.set(response.sources ?? []);
          this.loading.set(false);
          this.scrollToBottom();
        },
        error: () => {
          if (version !== this.conversationVersion) return;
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
          ? { ...message, content: CHAT_TRANSLATIONS[language].welcome }
          : message,
      ),
    );
    // After 'new conversation' the welcome id is not necessarily 1.
    if (this.messages().length === 1) {
      this.messages.update((messages) =>
        messages.map((message) => ({ ...message, content: CHAT_TRANSLATIONS[language].welcome })),
      );
    }
    if (this.error()) this.error.set(CHAT_TRANSLATIONS[language].error);
    if (this.router && this.route && this.route.snapshot.queryParamMap.get('lang') !== language) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { lang: language },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.helpOpen()) {
      this.closeHelp();
      return;
    }

    if (this.mobileSourcesOpen()) {
      this.mobileSourcesOpen.set(false);
      return;
    }

    if (this.sidebarOpen()) {
      this.sidebarOpen.set(false);
    }
  }

  openHelp(trigger: HTMLButtonElement): void {
    this.helpTrigger = trigger;
    this.helpOpen.set(true);

    this.changeDetectorRef.detectChanges();

    this.helpDialog?.nativeElement.querySelector<HTMLButtonElement>('button')?.focus();
  }

  closeHelp(): void {
    this.helpOpen.set(false);
    this.helpTrigger?.focus();
  }

  @HostListener('document:keydown.tab', ['$event'])
  onDialogTab(event: Event): void {
    if (!this.helpOpen() || !this.helpDialog) return;

    const keyboardEvent = event as KeyboardEvent;

    const buttons = Array.from(
      this.helpDialog.nativeElement.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
    );

    if (!buttons.length) return;

    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const active = document.activeElement;

    if (
      keyboardEvent.shiftKey &&
      (active === first || !this.helpDialog.nativeElement.contains(active))
    ) {
      keyboardEvent.preventDefault();
      last.focus();
    } else if (
      !keyboardEvent.shiftKey &&
      (active === last || !this.helpDialog.nativeElement.contains(active))
    ) {
      keyboardEvent.preventDefault();
      first.focus();
    }
  }
}
