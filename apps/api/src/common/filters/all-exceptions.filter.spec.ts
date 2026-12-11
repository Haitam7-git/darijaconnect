import { BadRequestException, HttpException, Logger, type ArgumentsHost } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function buildHost() {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ id: 'req-12345678', method: 'GET', originalUrl: '/api/v1/x' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('answers with exactly code, message and requestId (L2 contract)', () => {
    const { host, status, json } = buildHost();

    filter.catch(new BadRequestException('bad input'), host);

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      requestId: 'req-12345678',
      code: 'BAD_REQUEST',
      message: 'bad input',
    });
  });

  it('joins validation message arrays into one string', () => {
    const { host, json } = buildHost();

    filter.catch(new BadRequestException(['a must be a string', 'b is required']), host);

    expect(json.mock.calls[0]![0]).toMatchObject({ message: 'a must be a string; b is required' });
  });

  it('keeps a domain code when one is provided', () => {
    const { host, json } = buildHost();

    filter.catch(
      new HttpException(
        { code: 'INVALID_QUESTION', message: 'La question ne doit pas etre vide.' },
        400,
      ),
      host,
    );

    expect(json).toHaveBeenCalledWith({
      requestId: 'req-12345678',
      code: 'INVALID_QUESTION',
      message: 'La question ne doit pas etre vide.',
    });
  });

  it('hides the details of unexpected errors', () => {
    const { host, status, json } = buildHost();

    filter.catch(new Error('secret db password leaked'), host);

    expect(status).toHaveBeenCalledWith(500);
    const body = json.mock.calls[0]![0] as { message: string; code: string };
    expect(body.code).toBe('INTERNAL_SERVER_ERROR');
    expect(body.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});
