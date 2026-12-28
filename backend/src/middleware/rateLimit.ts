import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

// Generous for one person (a page load is under 20 requests), but stops a
// flood of bad tokens turning into a flood of Supabase Auth calls.
export const rateLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Railway's proxy sets X-Real-IP to the client's address. req.ip would be the
  // proxy itself, which would put every client in one bucket.
  keyGenerator: (req) => ipKeyGenerator(req.get('x-real-ip') ?? req.ip ?? 'unknown'),
  message: { error: 'Too many requests' },
});
