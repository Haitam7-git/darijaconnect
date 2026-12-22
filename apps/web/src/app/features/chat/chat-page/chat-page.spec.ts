import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatPage } from './chat-page';

describe('ChatPage', () => {
  let component: ChatPage;
  let fixture: ComponentFixture<ChatPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChatPage],
    }).compileComponents();

    fixture = TestBed.createComponent(ChatPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the chat component', () => {
    expect(component).toBeTruthy();
  });

  it('should display the welcome message', () => {
    expect(component.messages()).toHaveLength(1);
    expect(component.messages()[0].role).toBe('assistant');
    expect(component.messages()[0].content).toContain('Bonjour');
  });

  it('should send a valid message', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    expect(component.messages()).toHaveLength(3);
    expect(component.messages()[1].role).toBe('user');
    expect(component.messages()[1].content).toBe('Bonjour');
    expect(component.messages()[2].role).toBe('assistant');
  });

  it('should reject empty messages', () => {
    component.question = '   ';
    component.sendMessage();

    expect(component.messages()).toHaveLength(1);
  });

  it('should reject questions longer than 2000 characters', () => {
    component.question = 'a'.repeat(2001);
    component.sendMessage();

    expect(component.messages()).toHaveLength(1);
  });

  it('should clear the input after sending', () => {
    component.question = 'Bonjour';
    component.sendMessage();

    expect(component.question).toBe('');
  });

  it('should preserve conversation history', () => {
    component.question = 'Question 1';
    component.sendMessage();

    component.question = 'Question 2';
    component.sendMessage();

    expect(component.messages()).toHaveLength(5);
    expect(component.messages()[1].content).toBe('Question 1');
    expect(component.messages()[3].content).toBe('Question 2');
  });
});
