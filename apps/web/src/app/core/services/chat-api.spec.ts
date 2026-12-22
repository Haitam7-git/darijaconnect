import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ChatApi } from './chat-api';

describe('ChatApi', () => {
  let service: ChatApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ChatApi);
  });

  it('should create the service', () => {
    expect(service).toBeTruthy();
  });

  it('should return a mock response for a valid question', async () => {
    const response = await firstValueFrom(service.ask({ question: 'Bonjour' }));

    expect(response.status).toBe('insufficient_sources');
    expect(response.language).toBe('fr');
    expect(response.sources).toEqual([]);
    expect(response.answer).toContain('Votre question');
    expect(response.requestId).toBeTruthy();
  });

  it('should reject an empty question', () => {
    expect(() => service.ask({ question: '' })).toThrow();
  });

  it('should reject whitespace-only questions', () => {
    expect(() => service.ask({ question: '   ' })).toThrow();
  });

  it('should reject questions longer than 2000 characters', () => {
    expect(() => service.ask({ question: 'a'.repeat(2001) })).toThrow();
  });

  it('should accept a question of exactly 2000 characters', async () => {
    const response = await firstValueFrom(service.ask({ question: 'a'.repeat(2000) }));

    expect(response.status).toBe('insufficient_sources');
  });

  it('should not return fabricated source citations', async () => {
    const response = await firstValueFrom(
      service.ask({ question: 'Quels documents sont nécessaires ?' }),
    );

    expect(response.sources).toHaveLength(0);
  });
});
