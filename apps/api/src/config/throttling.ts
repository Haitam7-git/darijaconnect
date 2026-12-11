import type { ThrottlerModuleOptions } from '@nestjs/throttler';

/**
 * Default global rate limit (L2 section 5.5: 429 when exceeded).
 * Values are provisional and must be tuned with the latency/usage measurements (L2 section 7.4).
 */
export const THROTTLER_OPTIONS: ThrottlerModuleOptions = [
  { name: 'default', ttl: 60_000, limit: 60 },
];
