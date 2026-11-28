import { describe, it, expect } from 'vitest';
import { encryptJSON, decryptJSON, WrongPasswordError, unb64, ITERATIONS } from '../../src/storage/crypto';
import { makeBackup, readBackup, mergeData } from '../../src/storage/backup';
import { sampleData } from '../../src/model/sample';

describe('암호화', () => {
  it('왕복 일치', async () => {
    const v = { a: '한글 ㉠', n: [1, 2, 3] };
    const env = await encryptJSON(v, '비밀번호123');
    expect(env.enc.iter).toBe(ITERATIONS);
    expect(unb64(env.enc.salt).length).toBe(16);
    expect(unb64(env.enc.iv).length).toBe(12);
    expect(JSON.stringify(env)).not.toContain('한글');
    expect((await decryptJSON(env, '비밀번호123')).value).toEqual(v);
  });
  it('틀린 비밀번호 실패', async () => {
    const env = await encryptJSON({ a: 1 }, 'right');
    await expect(decryptJSON(env, 'wrong')).rejects.toBeInstanceOf(WrongPasswordError);
  });
  it('매번 새 솔트·IV', async () => {
    const a = await encryptJSON({ a: 1 }, 'pw');
    const b = await encryptJSON({ a: 1 }, 'pw');
    expect(a.enc.salt).not.toBe(b.enc.salt);
    expect(a.enc.iv).not.toBe(b.enc.iv);
  });
  it('변조되면 실패', async () => {
    const env = await encryptJSON({ a: 1 }, 'pw');
    const bytes = unb64(env.data);
    bytes[0] ^= 1;
    env.data = btoa(String.fromCharCode(...bytes));
    await expect(decryptJSON(env, 'pw')).rejects.toBeInstanceOf(WrongPasswordError);
  });
  it('백업 파일 왕복', async () => {
    const d = sampleData();
    const blob = await makeBackup(d, 'pw');
    const text = await blob.text();
    expect(await readBackup(text)).toEqual({ kind: 'needPassword' });
    const r = await readBackup(text, 'pw');
    expect(r.kind === 'ok' && Object.keys(r.data.items).length).toBe(4);
    await expect(readBackup(text, 'nope')).rejects.toBeInstanceOf(WrongPasswordError);
    const plain = await readBackup(await (await makeBackup(d, '')).text());
    expect(plain.kind).toBe('ok');
  });
  it('합치기: 겹치는 id는 새 id', () => {
    const a = sampleData();
    const m = mergeData(a, sampleData());
    expect(Object.keys(m.items).length).toBe(8);
    expect(m.exams.length).toBe(2);
    const second = m.exams[1];
    expect(second.list.every((id) => m.items[id] && !id.startsWith('sample-'))).toBe(true);
  });
});
