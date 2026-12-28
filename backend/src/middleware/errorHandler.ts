import type { Request, Response, NextFunction } from 'express';

// Express's own errors (malformed JSON, body too large) carry a 4xx status.
function clientErrorStatus(err: unknown): number | null {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : null;
}

// Details go to the server log only: messages can name tables, columns and
// upstream services.
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const status = clientErrorStatus(err);
  if (status !== null) {
    // Don't log the error itself: body-parser attaches the raw request body.
    console.warn(`Rejected request: ${req.method} ${req.path} (${status})`);
    res.status(status).json({ error: 'Invalid request' });
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
