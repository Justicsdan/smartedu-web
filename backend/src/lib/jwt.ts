import crypto from 'crypto';
import { env } from '../config/env';
import { unauthorized } from './errors';

export type JwtPayload = Record<string, unknown> & {
  iat?: number;
  exp?: number;
};

function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(value: string): Buffer {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

function signInput(input: string): string {
  return base64UrlEncode(
    crypto.createHmac('sha256', env.jwtSecret).update(input).digest(),
  );
}

export function signJwt(payload: JwtPayload, expiresInSeconds = 86400): string {
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };
  const body = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedBody = base64UrlEncode(JSON.stringify(body));
  const input = encodedHeader + '.' + encodedBody;
  return input + '.' + signInput(input);
}

export function verifyJwt(token: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw unauthorized('Invalid token');
  }

  const [encodedHeader, encodedBody, signature] = parts;
  const input = encodedHeader + '.' + encodedBody;
  const expectedSignature = signInput(input);

  const actual = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);

  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    throw unauthorized('Invalid token');
  }

  let header: { alg?: unknown; typ?: unknown };
  let payload: JwtPayload;

  try {
    header = JSON.parse(base64UrlDecode(encodedHeader).toString('utf8')) as {
      alg?: unknown;
      typ?: unknown;
    };
    payload = JSON.parse(base64UrlDecode(encodedBody).toString('utf8')) as JwtPayload;
  } catch {
    throw unauthorized('Invalid token');
  }

  if (header.alg !== 'HS256') {
    throw unauthorized('Invalid token');
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) {
    throw unauthorized('Token expired');
  }

  return payload;
}

export function getBearerToken(authorization: string | undefined): string {
  if (!authorization) {
    throw unauthorized('Missing authorization token');
  }

  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw unauthorized('Invalid authorization header');
  }

  return token;
}
