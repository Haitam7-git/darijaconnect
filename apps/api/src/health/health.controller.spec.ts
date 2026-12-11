import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('reports an ok status without sensitive fields', () => {
    const result = new HealthController().check();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('darijaconnect-api');
    expect(Object.keys(result).sort()).toEqual(['service', 'status', 'timestamp', 'uptimeSeconds']);
  });
});
