import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { CHAT_TRANSLATIONS } from '../models/chat-language.model';
import { ChatPage } from './chat-page';
import { ChatApi } from '../../../core/services/chat-api';
import { ChatResponse } from '../models/chat-api.model';

describe('ChatPage', () => {
  let component: ChatPage;
  let fixture: ComponentFixture<ChatPage>;

  let askSpy: ReturnType<typeof vi.fn>;
  let pendingResponses: Subject<ChatResponse>[];

  const mockResponse: ChatResponse = {
    requestId: 'test-request-1',
    status: 'answered',
    language: 'fr',
    answer: 'Voici une réponse de test.',
    sources: [],
  };

  beforeEach(async () => {
    pendingResponses = [];

    askSpy = vi.fn(() => {
      const response$ = new Subject<ChatResponse>();
      pendingResponses.push(response$);
      return response$.asObservable();
    });

    await TestBed.configureTestingModule({
      imports: [ChatPage],
      providers: [
        {
          provide: ChatApi,
          useValue: {
            ask: askSpy,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function respond(response: ChatResponse = mockResponse, index = 0): void {
    pendingResponses[index].next(response);
    pendingResponses[index].complete();
    fixture.detectChanges();
  }

  it('should create the chat component', () => {
    expect(component).toBeTruthy();
  });

  it('should display the welcome message', () => {
    expect(component.messages()).toHaveLength(1);
    expect(component.messages()[0].role).toBe('assistant');

    expect(component.messages()[0].content).toContain('Bonjour');
  });

  it('should send a valid message through ChatApi', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    expect(askSpy).toHaveBeenCalledWith({
      question: 'Bonjour',
    });

    expect(component.messages()).toHaveLength(2);
    expect(component.messages()[1].role).toBe('user');
    expect(component.messages()[1].content).toBe('Bonjour');

    respond();

    expect(component.messages()).toHaveLength(3);
    expect(component.messages()[2].role).toBe('assistant');
    expect(component.messages()[2].content).toBe(mockResponse.answer);
  });

  it('should reject empty messages', () => {
    component.question = '   ';
    component.sendMessage();

    expect(askSpy).not.toHaveBeenCalled();
    expect(component.messages()).toHaveLength(1);
  });

  it('should reject questions longer than 2000 characters', () => {
    component.question = 'a'.repeat(2001);
    component.sendMessage();

    expect(askSpy).not.toHaveBeenCalled();
    expect(component.messages()).toHaveLength(1);
  });

  it('should trim the question before sending', () => {
    component.question = '  Bonjour  ';
    component.sendMessage();

    expect(askSpy).toHaveBeenCalledWith({
      question: 'Bonjour',
    });

    expect(component.messages()[1].content).toBe('Bonjour');
  });

  it('should clear the input after sending', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    expect(component.question).toBe('');
  });

  it('should display loading while waiting for a response', () => {
    component.question = 'Question de test';
    component.sendMessage();

    expect(component.loading()).toBe(true);

    fixture.detectChanges();

    const loadingElement: HTMLElement | null =
      fixture.nativeElement.querySelector('.loading-message');

    expect(loadingElement).not.toBeNull();

    respond();

    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.querySelector('.loading-message')).toBeNull();
  });

  it('should prevent sending another message while loading', () => {
    component.question = 'Question 1';
    component.sendMessage();

    component.question = 'Question 2';
    component.sendMessage();

    expect(askSpy).toHaveBeenCalledTimes(1);
    expect(component.messages()).toHaveLength(2);

    respond();
  });

  it('should preserve conversation history', () => {
    component.question = 'Question 1';
    component.sendMessage();

    respond(mockResponse, 0);

    component.question = 'Question 2';
    component.sendMessage();

    respond(
      {
        ...mockResponse,
        requestId: 'test-request-2',
        answer: 'Réponse 2',
      },
      1,
    );

    expect(component.messages()).toHaveLength(5);

    expect(component.messages()[1].content).toBe('Question 1');
    expect(component.messages()[2].content).toBe(mockResponse.answer);

    expect(component.messages()[3].content).toBe('Question 2');
    expect(component.messages()[4].content).toBe('Réponse 2');
  });

  it('should display an error when ChatApi fails', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    pendingResponses[0].error(new Error('Network error'));
    fixture.detectChanges();

    expect(component.loading()).toBe(false);
    expect(component.error()).toContain('erreur');

    const errorElement: HTMLElement | null = fixture.nativeElement.querySelector('.error-message');

    expect(errorElement).not.toBeNull();
  });

  it('should allow retrying after an error', () => {
    component.question = 'Première tentative';
    component.sendMessage();

    pendingResponses[0].error(new Error('Network error'));

    component.question = 'Deuxième tentative';
    component.sendMessage();

    expect(askSpy).toHaveBeenCalledTimes(2);
    expect(component.error()).toBeNull();

    respond(mockResponse, 1);

    expect(component.loading()).toBe(false);
  });

  it('should display source citations when provided', () => {
    component.question = 'Documents nécessaires';
    component.sendMessage();

    respond({
      ...mockResponse,
      sources: [
        {
          documentId: 'DOC-001',
          passageId: 'PASS-001',
          title: 'Document de test',
          url: 'https://example.com/document',
        },
      ],
    });

    const sourceLink: HTMLAnchorElement | null = fixture.nativeElement.querySelector('.sources a');

    expect(sourceLink).not.toBeNull();
    expect(sourceLink?.textContent).toContain('Document de test');
    expect(sourceLink?.href).toBe('https://example.com/document');
  });

  it('should not display citations when no sources exist', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    respond({
      ...mockResponse,
      status: 'insufficient_sources',
      sources: [],
    });

    expect(fixture.nativeElement.querySelector('.sources')).toBeNull();
  });
  it('should use French by default', () => {
    expect(component.language()).toBe('fr');
    expect(component.t.send).toBe('Envoyer');
  });

  it('should switch the interface to Arabic', () => {
    component.setLanguage('ar');
    fixture.detectChanges();

    expect(component.language()).toBe('ar');
    expect(component.t.send).toBe('إرسال');

    const container: HTMLElement = fixture.nativeElement.querySelector('.chat-container');

    expect(container.getAttribute('dir')).toBe('rtl');
    expect(container.getAttribute('lang')).toBe('ar');
  });

  it('should switch back to French', () => {
    component.setLanguage('ar');
    component.setLanguage('fr');
    fixture.detectChanges();

    expect(component.language()).toBe('fr');

    const container: HTMLElement = fixture.nativeElement.querySelector('.chat-container');

    expect(container.getAttribute('dir')).toBe('ltr');
  });

  it('should preserve messages when switching languages', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    component.setLanguage('ar');

    expect(component.messages()[1].content).toBe('Bonjour');
    expect(component.messages()).toHaveLength(2);
  });
  it('should translate the welcome message when switching languages', () => {
    component.setLanguage('ar');

    expect(component.messages()[0].content).toBe(CHAT_TRANSLATIONS.ar.welcome);

    component.setLanguage('fr');

    expect(component.messages()[0].content).toContain('Bonjour');
  });

  it('should display answered status', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    respond({
      ...mockResponse,
      status: 'answered',
    });

    const status = fixture.nativeElement.querySelector('.status-answered');

    expect(status).not.toBeNull();
    expect(status.textContent).toContain('Réponse disponible');
  });

  it('should display clarification status', () => {
    component.question = 'Question administrative';
    component.sendMessage();

    respond({
      ...mockResponse,
      status: 'clarification_needed',
    });

    const status = fixture.nativeElement.querySelector('.status-clarification');

    expect(status).not.toBeNull();
    expect(status.textContent).toContain('Précisions nécessaires');
  });

  it('should display insufficient sources status', () => {
    component.question = 'Question sans sources';
    component.sendMessage();

    respond({
      ...mockResponse,
      status: 'insufficient_sources',
      sources: [],
    });

    const status = fixture.nativeElement.querySelector('.status-insufficient');

    expect(status).not.toBeNull();
    expect(status.textContent).toContain('Sources fiables insuffisantes');
  });

  it('should translate response status into Arabic', () => {
    component.setLanguage('ar');
    component.question = 'شنو الوثائق المطلوبة؟';
    component.sendMessage();

    respond({
      ...mockResponse,
      status: 'clarification_needed',
    });

    const status = fixture.nativeElement.querySelector('.status-clarification');

    expect(status.textContent).toContain('نحتاج إلى توضيحات إضافية');
  });
  it('should automatically scroll when new messages arrive', () => {
    const container = fixture.nativeElement.querySelector('.chat-messages') as HTMLElement;

    Object.defineProperty(container, 'scrollHeight', {
      configurable: true,
      value: 500,
    });

    component.question = 'Bonjour';
    component.sendMessage();

    fixture.detectChanges();

    expect(container.scrollTop).toBe(500);

    Object.defineProperty(container, 'scrollHeight', {
      configurable: true,
      value: 700,
    });

    respond();

    // Allow Angular to render the assistant response.
    fixture.detectChanges();

    expect(container.scrollTop).toBe(700);
  });
  it('should switch the interface to Darija', () => {
    component.setLanguage('darija');

    expect(component.language()).toBe('darija');
    expect(component.messages()[0].content).toBe(CHAT_TRANSLATIONS.darija.welcome);
    expect(component.direction).toBe('ltr');
    expect(component.examples.length).toBeGreaterThan(0);
  });
  it('should display a Darija language selector', () => {
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    );

    const darijaButton = buttons.find((button) => button.textContent?.trim() === 'Darija');

    expect(darijaButton).toBeDefined();

    darijaButton?.click();
    fixture.detectChanges();

    expect(component.language()).toBe('darija');
    expect(darijaButton?.getAttribute('aria-pressed')).toBe('true');
  });
  it('should activate Darija from the inline language selector', () => {
    const buttons: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.inline-lang button'),
    );

    const darijaButton = buttons.find((button) => button.textContent?.trim() === 'الدارجة');

    expect(darijaButton).toBeDefined();

    darijaButton?.click();
    fixture.detectChanges();

    expect(component.language()).toBe('darija');
    expect(darijaButton?.getAttribute('aria-pressed')).toBe('true');

    const container: HTMLElement = fixture.nativeElement.querySelector('.chat-container');

    expect(container.getAttribute('dir')).toBe('ltr');
    expect(container.getAttribute('lang')).toBe('darija');
  });
  it('should close the help dialog when Escape is pressed', () => {
    component.helpOpen.set(true);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    fixture.detectChanges();

    expect(component.helpOpen()).toBe(false);
  });

  it('should close the mobile sources panel when Escape is pressed', () => {
    component.mobileSourcesOpen.set(true);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    fixture.detectChanges();

    expect(component.mobileSourcesOpen()).toBe(false);
  });

  it('should close the mobile sidebar when Escape is pressed', () => {
    component.sidebarOpen.set(true);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    fixture.detectChanges();

    expect(component.sidebarOpen()).toBe(false);
  });
  it('should focus the help dialog and restore focus on close', () => {
    const helpButton = fixture.nativeElement.querySelector(
      '.chat-header-actions button',
    ) as HTMLButtonElement;

    helpButton.click();
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector('.help-modal') as HTMLElement;

    expect(component.helpOpen()).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);

    component.closeHelp();
    fixture.detectChanges();

    expect(document.activeElement).toBe(helpButton);
  });

  it('should trap Tab navigation inside the help dialog', () => {
    const helpButton = fixture.nativeElement.querySelector(
      '.chat-header-actions button',
    ) as HTMLButtonElement;

    helpButton.click();
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('.help-modal button'),
    ) as HTMLButtonElement[];

    const last = buttons[buttons.length - 1];
    last.focus();

    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });

    document.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(buttons[0]);
  });
});
