import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';

import { ChatApi } from './chat-api';
import { environment } from '../../../environments/environment';
import { ChatResponse } from '../../features/chat/models/chat-api.model';

describe('ChatApi', () => {
  let service: ChatApi;
  let httpMock: HttpTestingController;
  let originalMockMode: boolean;

  const validResponse: ChatResponse = {
    requestId: 'request-001',
    status: 'answered',
    language: 'fr',
    answer: 'Réponse de test',
    sources: [],
  };

  beforeEach(() => {
    originalMockMode = environment.useMockChat;

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(ChatApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    environment.useMockChat = originalMockMode;
  });

  it('should create the service', () => {
    expect(service).toBeTruthy();
  });

  it('should return a mock response', async () => {
    environment.useMockChat = true;

    const response = await firstValueFrom(service.ask({ question: 'Bonjour' }));

    expect(response.status).toBe('insufficient_sources');
    expect(response.sources).toEqual([]);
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

  it('should accept exactly 2000 characters', async () => {
    environment.useMockChat = true;

    const response = await firstValueFrom(service.ask({ question: 'a'.repeat(2000) }));

    expect(response.status).toBe('insufficient_sources');
  });

  it('should not fabricate citations in mock mode', async () => {
    environment.useMockChat = true;

    const response = await firstValueFrom(service.ask({ question: 'Quels documents ?' }));

    expect(response.sources).toHaveLength(0);
  });

  it('should send an HTTP POST in HTTP mode', () => {
    environment.useMockChat = false;

    let result: ChatResponse | undefined;

    service.ask({ question: 'Bonjour' }).subscribe({
      next: (response) => {
        result = response;
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/chat/query`);

    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      question: 'Bonjour',
    });

    req.flush(validResponse);

    expect(result).toEqual(validResponse);
  });

  it('should trim the question sent to NestJS', () => {
    environment.useMockChat = false;

    service.ask({ question: '  Bonjour  ' }).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/chat/query`);

    expect(req.request.body.question).toBe('Bonjour');

    req.flush(validResponse);
  });

  it('should preserve the session ID', () => {
    environment.useMockChat = false;

    service
      .ask({
        question: 'Bonjour',
        sessionId: 'session-123',
      })
      .subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/chat/query`);

    expect(req.request.body).toEqual({
      question: 'Bonjour',
      sessionId: 'session-123',
    });

    req.flush(validResponse);
  });

  it('should propagate HTTP errors', () => {
    environment.useMockChat = false;

    let receivedStatus: number | undefined;

    service.ask({ question: 'Bonjour' }).subscribe({
      error: (error: { status: number }) => {
        receivedStatus = error.status;
      },
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/chat/query`);

    req.flush(
      { message: 'Service unavailable' },
      {
        status: 503,
        statusText: 'Service Unavailable',
      },
    );

    expect(receivedStatus).toBe(503);
  });
});
