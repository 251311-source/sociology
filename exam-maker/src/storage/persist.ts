import { idbDel, idbGet, idbSet } from './idb';
import { decryptJSON, deriveKey, encryptWithKey, isEnvelope, randomBytes, FORMAT, type Envelope } from './crypto';
import { parseData, type AppData } from '../model/types';

const KEY = 'data';

export type Loaded =
  | { kind: 'none' }
  | { kind: 'plain'; data: AppData }
  | { kind: 'locked'; env: Envelope }
  | { kind: 'broken' };

let lockKey: { key: CryptoKey; salt: Uint8Array<ArrayBuffer> } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let pending: AppData | null = null;
let listeners: ((s: SaveState) => void)[] = [];

export type SaveState = { status: 'saved' | 'saving' | 'off' | 'error'; at: number };
let state: SaveState = { status: 'saved', at: Date.now() };

function emit(s: SaveState) {
  state = s;
  for (const l of listeners) l(s);
}
export function onSaveState(fn: (s: SaveState) => void) {
  listeners.push(fn);
  fn(state);
  return () => {
    listeners = listeners.filter((x) => x !== fn);
  };
}

export async function loadStored(): Promise<Loaded> {
  let raw: unknown;
  try {
    raw = await idbGet(KEY);
  } catch {
    return { kind: 'none' };
  }
  if (raw == null) return { kind: 'none' };
  if (isEnvelope(raw)) return { kind: 'locked', env: raw };
  try {
    const r = raw as { format?: string; data?: unknown };
    if (r.format !== FORMAT) return { kind: 'broken' };
    return { kind: 'plain', data: parseData(r.data) };
  } catch {
    return { kind: 'broken' };
  }
}

/** 앱 잠금 해제: 맞으면 데이터를 돌려주고 키를 메모리에만 들고 있는다 */
export async function unlockStored(env: Envelope, password: string): Promise<AppData> {
  const { value, key, salt } = await decryptJSON(env, password);
  const data = parseData(value);
  lockKey = { key, salt };
  return data;
}

export function isLockEnabled() {
  return lockKey !== null;
}

async function write(data: AppData) {
  if (lockKey) await idbSet(KEY, await encryptWithKey(lockKey.key, lockKey.salt, data));
  else await idbSet(KEY, { format: FORMAT, v: 1, data });
}

export function scheduleSave(data: AppData, enabled: boolean) {
  if (!enabled) {
    emit({ status: 'off', at: Date.now() });
    return;
  }
  pending = data;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flushSave, 400);
}

export async function flushSave() {
  if (timer) clearTimeout(timer);
  timer = null;
  const d = pending;
  pending = null;
  if (!d) return;
  emit({ status: 'saving', at: state.at });
  try {
    await write(d);
    emit({ status: 'saved', at: Date.now() });
  } catch {
    emit({ status: 'error', at: Date.now() });
  }
}

/** 자동 저장 끄기: 기기 저장본을 즉시 지운다 */
export async function clearStored() {
  if (timer) clearTimeout(timer);
  timer = null;
  pending = null;
  lockKey = null;
  await idbDel(KEY);
  emit({ status: 'off', at: Date.now() });
}

export async function enableLock(password: string, data: AppData) {
  const salt = randomBytes(16);
  lockKey = { key: await deriveKey(password, salt), salt };
  await write(data);
  emit({ status: 'saved', at: Date.now() });
}

export async function disableLock(data: AppData) {
  lockKey = null;
  await write(data);
  emit({ status: 'saved', at: Date.now() });
}

/** 자동 잠금: 남은 저장을 끝내고 메모리의 키를 버린다 */
export async function lockNow() {
  await flushSave();
  lockKey = null;
}
