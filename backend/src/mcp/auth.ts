import type { Express, Request, Response, NextFunction } from 'express';
import { supabase } from '../db/supabase.js';

// OAuth 2.1 for the MCP endpoint. Supabase Auth is the authorization server
// (Authentication → OAuth Server); this process is only the resource server:
//   1. unauthenticated /mcp calls get a 401 pointing at our protected-resource metadata
//   2. that metadata names Supabase as the authorization server
//   3. the MCP client runs the OAuth flow there (consent UI: <frontend>/oauth/consent)
//   4. it then calls /mcp with the Supabase-issued access token, which we verify here

const METADATA_PATH = '/.well-known/oauth-protected-resource';

function publicBaseUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0] ?? req.protocol;
  return `${proto}://${req.get('host')}`;
}

function authServerIssuer(): string {
  return `${process.env.SUPABASE_URL!.replace(/\/+$/, '')}/auth/v1`;
}

function unauthorised(req: Request, res: Response, description: string): void {
  res
    .status(401)
    .set(
      'WWW-Authenticate',
      `Bearer error="invalid_token", error_description="${description}", resource_metadata="${publicBaseUrl(req)}${METADATA_PATH}/mcp"`,
    )
    .json({ error: 'Unauthorised' });
}

// RFC 9728 protected resource metadata. Served at both the root and the
// path-suffixed form, since clients try the one that matches the resource URL.
export function mountMcpOAuthMetadata(app: Express): void {
  const handler = (req: Request, res: Response) => {
    res.json({
      resource: `${publicBaseUrl(req)}/mcp`,
      authorization_servers: [authServerIssuer()],
      bearer_methods_supported: ['header'],
    });
  };
  app.get(METADATA_PATH, handler);
  app.get(`${METADATA_PATH}/mcp`, handler);
}

export async function mcpAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Single-user app: fail closed if the owner has not been configured.
  const allowedUserId = process.env.ALLOWED_USER_ID;
  if (!allowedUserId) {
    console.error('ALLOWED_USER_ID is not set — refusing all MCP requests');
    res.status(503).json({ error: 'MCP access is not configured' });
    return;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    console.warn(`MCP auth rejected: no bearer token (${req.method}, authorization header ${header ? 'present but not Bearer' : 'absent'})`);
    unauthorised(req, res, 'Missing bearer token');
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(header.slice(7));
    if (error || !data.user) {
      console.warn(`MCP auth rejected: token verification failed (${error?.status ?? 'no status'}: ${error?.message ?? 'no user returned'})`);
      unauthorised(req, res, 'Invalid or expired token');
      return;
    }
    if (data.user.id !== allowedUserId) {
      console.warn('MCP auth rejected: token belongs to a different user');
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  } catch (err) {
    console.error('MCP token verification failed:', err);
    res.status(500).json({ error: 'Authentication failed' });
  }
}
