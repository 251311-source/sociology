import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';

/** 앱 안 대화상자: Esc 닫기 · Enter 확인 · 포커스 가두기(모달 dialog). alert/confirm/prompt는 쓰지 않는다. */
export interface Action { label: string; value: string; kind?: 'primary' | 'danger' | 'ghost' }
interface Req {
  id: number;
  title: string;
  body?: ReactNode;
  actions: Action[];
  input?: { label: string; value?: string; type?: 'text' | 'password'; confirm?: boolean; placeholder?: string; optional?: boolean };
  validate?: (v: string) => Promise<string | null> | string | null;
  resolve: (r: { action: string; value: string } | null) => void;
  wide?: boolean;
  content?: (close: (r: { action: string; value: string } | null) => void) => ReactNode;
}
const useDlg = create<{ stack: Req[] }>(() => ({ stack: [] }));
let seq = 0;

export function openDialog(o: Omit<Req, 'id' | 'resolve'>): Promise<{ action: string; value: string } | null> {
  return new Promise((resolve) => useDlg.setState((s) => ({ stack: [...s.stack, { ...o, id: ++seq, resolve }] })));
}

export async function confirmDialog(title: string, body: ReactNode, ok = '확인', kind: Action['kind'] = 'primary') {
  const r = await openDialog({ title, body, actions: [{ label: '취소', value: 'cancel', kind: 'ghost' }, { label: ok, value: 'ok', kind }] });
  return r?.action === 'ok';
}

export async function textDialog(title: string, label: string, value = '', ok = '확인') {
  const r = await openDialog({ title, input: { label, value }, actions: [{ label: '취소', value: 'cancel', kind: 'ghost' }, { label: ok, value: 'ok', kind: 'primary' }] });
  return r?.action === 'ok' ? r.value : null;
}

export function infoDialog(title: string, body: ReactNode) {
  return openDialog({ title, body, actions: [{ label: '확인', value: 'ok', kind: 'primary' }] });
}

export function DialogHost() {
  const stack = useDlg((s) => s.stack);
  return <>{stack.map((r) => <Dlg key={r.id} r={r} />)}</>;
}

function Dlg({ r }: { r: Req }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [v, setV] = useState(r.input?.value ?? '');
  const [v2, setV2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const prevFocus = useRef<Element | null>(null);

  useEffect(() => {
    prevFocus.current = document.activeElement;
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => {
      (prevFocus.current as HTMLElement | null)?.focus?.();
    };
  }, []);

  const close = (res: { action: string; value: string } | null) => {
    useDlg.setState((s) => ({ stack: s.stack.filter((x) => x.id !== r.id) }));
    r.resolve(res);
  };

  const submit = async (action: string) => {
    const isCancel = r.actions.find((a) => a.value === action)?.kind === 'ghost' && action === 'cancel';
    if (!isCancel && r.input) {
      if (!r.input.optional && !v.trim()) return setErr(`${r.input.label}을(를) 입력해 주세요.`);
      if (r.input.confirm && v !== v2) return setErr('두 비밀번호가 달라요. 같은 비밀번호를 두 번 입력해 주세요.');
      if (r.validate) {
        setBusy(true);
        const e = await r.validate(v);
        setBusy(false);
        if (e) return setErr(e);
      }
    }
    close({ action, value: v });
  };
  const primary = r.actions.find((a) => a.kind === 'primary' || a.kind === 'danger') ?? r.actions[r.actions.length - 1];

  return (
    <dialog ref={ref} className="dlg" aria-labelledby={`dlg-${r.id}`} style={r.wide ? { width: 'min(720px, calc(100vw - 24px))' } : undefined}
      onCancel={(e) => { e.preventDefault(); close(null); }}>
      {r.content ? (
        <div className="dlg-in">
          <h2 id={`dlg-${r.id}`}>{r.title}</h2>
          {r.content(close)}
        </div>
      ) : (
        <form className="dlg-in" method="dialog" onSubmit={(e) => { e.preventDefault(); submit(primary.value); }}>
          <h2 id={`dlg-${r.id}`}>{r.title}</h2>
          {typeof r.body === 'string' ? <p>{r.body}</p> : r.body}
          {r.input && (
            <label className="field">{r.input.label}
              <input autoFocus type={r.input.type ?? 'text'} value={v} placeholder={r.input.placeholder}
                autoComplete={r.input.type === 'password' ? 'new-password' : 'off'}
                onChange={(e) => { setV(e.target.value); setErr(null); }} />
            </label>
          )}
          {r.input?.confirm && (
            <label className="field">한 번 더 입력
              <input type="password" value={v2} autoComplete="new-password" onChange={(e) => { setV2(e.target.value); setErr(null); }} />
            </label>
          )}
          {err && <p className="err" role="alert">{err}</p>}
          <div className="dlg-acts">
            {r.actions.map((a, i) => (
              <button key={a.value} type={a === primary ? 'submit' : 'button'} disabled={busy}
                autoFocus={!r.input && i === r.actions.length - 1}
                className={`btn ${a.kind ?? ''}`} onClick={a === primary ? undefined : () => (a.value === 'cancel' ? close(null) : submit(a.value))}>
                {busy && a === primary ? '확인 중…' : a.label}
              </button>
            ))}
          </div>
        </form>
      )}
    </dialog>
  );
}
