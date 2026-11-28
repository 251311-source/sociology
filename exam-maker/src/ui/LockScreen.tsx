import { useState } from 'react';
import type { Envelope } from '../storage/crypto';
import { WrongPasswordError } from '../storage/crypto';
import { unlockStored, clearStored } from '../storage/persist';
import type { AppData } from '../model/types';
import { confirmDialog } from './dialogs';

export function LockScreen({ env, onUnlock, onReset }: { env: Envelope; onUnlock: (d: AppData) => void; onReset: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) return setErr('비밀번호를 입력해 주세요.');
    setBusy(true);
    try {
      onUnlock(await unlockStored(env, pw));
    } catch (x) {
      setErr(x instanceof WrongPasswordError ? '비밀번호가 맞지 않아요. 다시 입력해 주세요.' : '저장된 내용을 읽지 못했어요. 백업 파일이 있으면 초기화 후 불러오기 하세요.');
      setPw('');
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (await confirmDialog('모두 지우고 새로 시작', '이 기기에 암호화되어 저장된 내용을 모두 지워요. 백업 파일이 없으면 되찾을 수 없어요.', '모두 지우기', 'danger')) {
      await clearStored();
      onReset();
    }
  };
  return (
    <main className="lock">
      <form onSubmit={submit} aria-labelledby="lock-t">
        <h1 id="lock-t">🔒 잠겨 있어요</h1>
        <p style={{ margin: 0, color: 'var(--ink-2)' }}>앱 잠금 비밀번호를 입력하세요. 내용은 이 기기에만 암호화되어 있어요.</p>
        <label className="field">비밀번호
          <input type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr(''); }} />
        </label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? '여는 중…' : '열기'}</button>
        <button className="btn ghost" type="button" onClick={reset}>비밀번호를 잊었어요 (모두 지우기)</button>
      </form>
    </main>
  );
}
