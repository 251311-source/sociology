/**
 * PBKDF2(SHA-256, 250,000회) + AES-256-GCM. Web Crypto만 사용한다.
 * 솔트 16바이트, IV 12바이트는 암호화할 때마다 새로 만든다. 비밀번호는 저장하지 않는다.
 */
export const ITERATIONS = 250_000;
export const FORMAT = 'exam-maker';

export interface Envelope {
  format: typeof FORMAT;
  v: 1;
  enc: { alg: 'AES-256-GCM'; kdf: 'PBKDF2-SHA256'; iter: number; salt: string; iv: string };
  data: string;
}

export class WrongPasswordError extends Error {
  constructor() {
    super('비밀번호가 맞지 않아요. 다시 입력해 주세요.');
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iter = ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptWithKey(key: CryptoKey, salt: Uint8Array<ArrayBuffer>, value: unknown): Promise<Envelope> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return {
    format: FORMAT, v: 1,
    enc: { alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iter: ITERATIONS, salt: b64(salt), iv: b64(iv) },
    data: b64(new Uint8Array(ct)),
  };
}

/** 매번 새 솔트·IV로 암호화 */
export async function encryptJSON(value: unknown, password: string): Promise<Envelope> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return encryptWithKey(key, salt, value);
}

export function isEnvelope(v: unknown): v is Envelope {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Record<string, unknown>;
  const en = e.enc as Record<string, unknown> | undefined;
  return e.format === FORMAT && typeof e.data === 'string' && typeof en === 'object' && en !== null
    && en.alg === 'AES-256-GCM' && en.kdf === 'PBKDF2-SHA256' && typeof en.salt === 'string' && typeof en.iv === 'string'
    && typeof en.iter === 'number' && en.iter >= 100_000 && en.iter <= 10_000_000;
}

export async function decryptWithKey(key: CryptoKey, env: Envelope): Promise<unknown> {
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.enc.iv) }, key, unb64(env.data));
    return JSON.parse(dec.decode(pt));
  } catch {
    throw new WrongPasswordError();
  }
}

export async function decryptJSON(env: Envelope, password: string): Promise<{ value: unknown; key: CryptoKey; salt: Uint8Array<ArrayBuffer> }> {
  const salt = unb64(env.enc.salt);
  if (salt.length !== 16 || unb64(env.enc.iv).length !== 12) throw new WrongPasswordError();
  const key = await deriveKey(password, salt, env.enc.iter);
  return { value: await decryptWithKey(key, env), key, salt };
}
