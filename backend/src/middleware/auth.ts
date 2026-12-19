import type { Request, Response, NextFunction } from 'express';
import { supabase } from '../db/supabase.js';

// Verifies the Supabase session JWT the frontend sends. Single-user app: only
// ALLOWED_USER_ID may use the API, so an open sign-up can't expose the data.
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const allowedUserId = process.env.ALLOWED_USER_ID;
  if (!allowedUserId) {
    console.error('ALLOWED_USER_ID is not set — refusing all API requests');
    res.status(503).json({ error: 'API access is not configured' });
    return;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authorisation header' });
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(header.slice(7));
    if (error || !data.user) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    if (data.user.id !== allowedUserId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(500).json({ error: 'Authentication failed' });
  }
}
