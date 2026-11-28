import { encryptJSON, decryptJSON, isEnvelope, FORMAT } from './crypto';
import { parseData, type AppData, type Item } from '../model/types';
import { newId } from '../model/ids';

export async function makeBackup(data: AppData, password: string): Promise<Blob> {
  const body = password ? await encryptJSON(data, password) : { format: FORMAT, v: 1, data };
  return new Blob([JSON.stringify(body)], { type: 'application/json' });
}

export type BackupRead = { kind: 'needPassword' } | { kind: 'ok'; data: AppData };

export class BadFileError extends Error {
  constructor() {
    super('이 프로그램의 백업 파일이 아니에요. 백업 저장으로 만든 .json 파일을 골라 주세요.');
  }
}

export async function readBackup(text: string, password?: string): Promise<BackupRead> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BadFileError();
  }
  if (isEnvelope(raw)) {
    if (!password) return { kind: 'needPassword' };
    const { value } = await decryptJSON(raw, password);
    return { kind: 'ok', data: safeParse(value) };
  }
  const r = raw as { format?: unknown; data?: unknown } | null;
  if (!r || r.format !== FORMAT) throw new BadFileError();
  return { kind: 'ok', data: safeParse(r.data) };
}

function safeParse(v: unknown): AppData {
  try {
    return parseData(v);
  } catch {
    throw new BadFileError();
  }
}

/** 보관함에 합치기: 겹치는 id는 새 id로 바꾸고 시험지 참조도 함께 바꾼다 */
export function mergeData(cur: AppData, inc: AppData): AppData {
  const items: Record<string, Item> = { ...cur.items };
  const map = new Map<string, string>();
  const order = [...cur.order];
  for (const id of inc.order) {
    const it = inc.items[id];
    if (!it) continue;
    const nid = items[id] ? newId() : id;
    map.set(id, nid);
    items[nid] = { ...it, id: nid };
    order.push(nid);
  }
  const examIds = new Set(cur.exams.map((e) => e.id));
  const exams = [...cur.exams];
  for (const e of inc.exams) {
    const eid = examIds.has(e.id) ? newId() : e.id;
    exams.push({ ...e, id: eid, list: e.list.map((i) => map.get(i) ?? i).filter((i) => items[i]) });
  }
  const phrases = [...new Set([...cur.phrases, ...inc.phrases])];
  return { ...cur, items, order, exams, phrases };
}
