import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { prefs, setPref } from './prefs';
import { useUI } from './uiState';

const useTour = create<{ step: number | null }>(() => ({ step: null }));
export function startTour() {
  useTour.setState({ step: 0 });
}
export function maybeStartTour() {
  if (!prefs().toured) startTour();
}

const STEPS = [
  { sel: '[aria-label="문항 보관함"]', tab: 'lib' as const, title: '1. 보관함', text: '지문과 문항을 모아 두는 곳이에요. ＋ 문항을 누르거나 카드를 눌러 고쳐요.' },
  { sel: '[aria-label="문항 제작"]', tab: 'edit' as const, title: '2. 드래그 서식', text: '글자를 끌어 선택하면 위에 서식 메뉴가 떠요. 밑줄·㉠·ⓐ·[A] 구간·네모를 한 번에 붙여요. 번호는 저절로 매겨져요.' },
  { sel: '[aria-label="시험지"]', tab: 'exam' as const, title: '3. 시험지로 끌기', text: '카드를 시험지 구성으로 끌어 놓거나 [＋ 시험지]를 누르세요. 미리보기가 바로 바뀌고, 내보내기로 한글·Word·PDF를 만들어요.' },
];

export function Tour() {
  const step = useTour((s) => s.step);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step === null) return;
    if (!matchMedia('(min-width: 1000px)').matches) useUI.setState({ tab: STEPS[step].tab });
  }, [step]);
  useLayoutEffect(() => {
    if (step === null) return;
    const place = () => {
      const el = document.querySelector(STEPS[step].sel);
      const w = ref.current?.offsetWidth ?? 340;
      const h = ref.current?.offsetHeight ?? 160;
      const vw = document.documentElement.clientWidth;
      if (!el) return setPos({ x: (vw - w) / 2, y: 80 });
      const r = el.getBoundingClientRect();
      setPos({ x: Math.max(12, Math.min(vw - w - 12, r.left + 16)), y: Math.max(68, Math.min(window.innerHeight - h - 80, r.top + 72)) });
    };
    const t = setTimeout(place, 30);
    window.addEventListener('resize', place);
    return () => { clearTimeout(t); window.removeEventListener('resize', place); };
  }, [step]);
  useEffect(() => {
    if (step === null) return;
    ref.current?.querySelector<HTMLButtonElement>('button.btn:not(.ghost)')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && end();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);
  if (step === null) return null;
  const end = () => {
    setPref('toured', true);
    useTour.setState({ step: null });
  };
  const s = STEPS[step];
  return (
    <div ref={ref} className="tour" role="dialog" aria-modal="false" aria-labelledby="tour-t" style={pos ? { left: pos.x, top: pos.y } : { left: -9999, top: 0 }}>
      <span className="steps">{step + 1} / {STEPS.length}</span>
      <h2 id="tour-t">{s.title}</h2>
      <p>{s.text}</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn ghost" onClick={end}>건너뛰기</button>
        <button type="button" className="btn" onClick={() => (step < STEPS.length - 1 ? useTour.setState({ step: step + 1 }) : end())}>{step < STEPS.length - 1 ? '다음' : '시작하기'}</button>
      </div>
    </div>
  );
}
