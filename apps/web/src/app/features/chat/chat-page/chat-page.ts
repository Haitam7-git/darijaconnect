import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chat-page.html',
  styleUrl: './chat-page.scss',
})
export class ChatPage {
  question = '';

  readonly messages = signal<ChatMessage[]>([
    {
      id: 1,
      role: 'assistant',
      content: 'Bonjour ! Je suis DarijaConnect. Comment puis-je vous aider ?',
    },
  ]);

  sendMessage(): void {
    const text = this.question.trim();

    if (!text || text.length > 2000) {
      return;
    }

    this.messages.update((messages) => [
      ...messages,
      {
        id: Date.now(),
        role: 'user',
        content: text,
      },
      {
        id: Date.now() + 1,
        role: 'assistant',
        content: 'Votre question a été reçue. Le service de réponse sera connecté prochainement.',
      },
    ]);

    this.question = '';
  }
}
