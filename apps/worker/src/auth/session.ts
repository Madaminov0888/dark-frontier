import { personSchema } from '@dark-frontier/shared-contracts';
import { z } from 'zod';
import { hmac, sameBytes } from './hmac';
import type { Identity } from './telegram';

const LIFETIME_SECONDS = 7 * 24 * 60 * 60;
const claimsSchema = personSchema.extend({ exp: z.int() });

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const decode = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const sign = async (secret: string, body: string) =>
  new Uint8Array(await hmac(new TextEncoder().encode(secret), body));

/** A signed session. Its characters are all allowed in a WebSocket subprotocol. */
export async function createSession(
  identity: Identity,
  secret: string,
  nowSeconds: number,
): Promise<string> {
  const claims = { ...identity, exp: Math.floor(nowSeconds) + LIFETIME_SECONDS };
  const body = encode(new TextEncoder().encode(JSON.stringify(claims)));
  return `${body}.${encode(await sign(secret, body))}`;
}

export async function readSession(
  token: string,
  secret: string,
  nowSeconds: number,
): Promise<Identity | null> {
  try {
    const [body = '', signature = ''] = token.split('.');
    if (!sameBytes(await sign(secret, body), decode(signature))) return null;
    const claims = claimsSchema.parse(JSON.parse(new TextDecoder().decode(decode(body))));
    const { exp, ...identity } = claims;
    return exp > nowSeconds ? identity : null;
  } catch {
    return null;
  }
}
