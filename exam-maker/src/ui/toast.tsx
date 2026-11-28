import { create } from 'zustand';

interface Toast { id: number; msg: string; action?: { label: string; run: () => void }; ms: number }
const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }));
let seq = 0;

export function toast(msg: string, action?: Toast['action'], ms = 6000) {
  const id = ++seq;
  useToasts.setState((s) => ({ list: [...s.list.slice(-2), { id, msg, action, ms }] }));
  setTimeout(() => dismiss(id), ms);
}
function dismiss(id: number) {
  useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) }));
}

export function ToastHost() {
  const list = useToasts((s) => s.list);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className="toast">
          <span className="msg">{t.msg}</span>
          {t.action && <button type="button" onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>}
          <button type="button" aria-label="알림 닫기" onClick={() => dismiss(t.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}
