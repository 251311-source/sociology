import { useEffect, useState } from 'react';
import { actions, useStore } from './store';
import { MenuButton } from './Menu';
import { onSaveState, type SaveState } from '../storage/persist';
import { exportAs } from '../export';
import { textDialog, confirmDialog } from './dialogs';
import { doBackup, doImport, openSettings, openShortcuts } from './settings';
import { startTour } from './Tour';
import { toast } from './toast';

function ago(t: number, now: number) {
  const s = Math.round((now - t) / 1000);
  if (s < 10) return '방금';
  if (s < 60) return `${s}초 전`;
  if (s < 3600) return `${Math.round(s / 60)}분 전`;
  return new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function SaveStatus() {
  const [s, setS] = useState<SaveState>({ status: 'saved', at: Date.now() });
  const [now, setNow] = useState(Date.now());
  useEffect(() => onSaveState(setS), []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);
  const text = s.status === 'off' ? '자동 저장 꺼짐 · 백업으로 보관하세요'
    : s.status === 'error' ? '저장 못 함 · 백업 저장을 눌러 주세요'
      : `저장됨 · ${ago(s.at, now)}`;
  return <span className={`save ${s.status === 'error' ? 'err' : ''}`} data-testid="save-status">{text}</span>;
}

export function TopBar() {
  const exams = useStore((s) => s.data!.exams);
  const cur = useStore((s) => s.data!.cur);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const exam = exams.find((e) => e.id === cur)!;

  const rename = async () => {
    const v = await textDialog('시험지 이름 바꾸기', '영역명', exam.title, '바꾸기');
    if (v != null && v.trim()) actions.setExam({ title: v.trim().slice(0, 100) });
  };
  const del = async () => {
    if (await confirmDialog('시험지 삭제', `‘${[exam.sub, exam.title].filter(Boolean).join(' ')}’ 시험지를 지울까요? 보관함의 문항은 그대로 남아요.`, '삭제', 'danger')) {
      actions.deleteExam(exam.id);
      toast('시험지를 지웠어요', { label: '되돌리기', run: () => useStore.getState().undo() });
    }
  };

  return (
    <header className="top">
      <div className="top-l">
        <h1 className="brand">국어 시험지</h1>
        <select className="exam-sel" aria-label="시험지 선택" value={cur}
          onChange={(e) => (e.target.value === '__new' ? actions.newExam() : actions.selectExam(e.target.value))}>
          {exams.map((e) => <option key={e.id} value={e.id}>{[e.sub, e.title].filter(Boolean).join(' ') || '이름 없는 시험지'}</option>)}
          <option value="__new">＋ 새 시험지</option>
        </select>
        <MenuButton label="시험지 메뉴" className="btn icon ghost wide-only" title="시험지: 새로 만들기·이름 바꾸기·삭제" items={[
          { label: '새 시험지', run: () => actions.newExam() },
          { label: '이름 바꾸기', run: rename },
          { label: '이 시험지 삭제', run: del },
        ]}>⋯</MenuButton>
      </div>
      <div className="top-c" aria-live="off">
        <SaveStatus />
        <span className="note">외부 전송 없음 · 이 기기에만 보관</span>
      </div>
      <div className="top-r">
        <button className="btn icon ghost" type="button" disabled={!canUndo} title="되돌리기 (Ctrl+Z)" aria-label="되돌리기" aria-keyshortcuts="Control+Z" onClick={() => useStore.getState().undo()}>↶</button>
        <button className="btn icon ghost" type="button" disabled={!canRedo} title="다시 실행 (Ctrl+Shift+Z)" aria-label="다시 실행" aria-keyshortcuts="Control+Shift+Z" onClick={() => useStore.getState().redo()}>↷</button>
 <MenuButton label="내보내기" className="btn primary export-btn" title="한글·Word·PDF로 저장하거나 복사" items={[
          { label: '한글로 저장', hint: '.hwpx', run: () => exportAs('hwpx', 'exam') },
          { label: 'Word로 저장', hint: '.docx', run: () => exportAs('docx', 'exam') },
          { label: 'PDF로 저장', hint: '인쇄', run: () => exportAs('pdf', 'exam') },
          { label: '복사', hint: '붙여넣기용', run: () => exportAs('copy', 'exam') },
          { sep: true, label: '', run: () => {} },
          { label: '정답지 한글로', hint: '_정답.hwpx', run: () => exportAs('hwpx', 'key') },
          { label: '정답지 Word로', hint: '_정답.docx', run: () => exportAs('docx', 'key') },
          { label: '정답지 PDF로', run: () => exportAs('pdf', 'key') },
          { label: '정답지 복사', run: () => exportAs('copy', 'key') },
        ]}>내보내기 ▾</MenuButton>
        <MenuButton label="더보기" className="btn icon ghost" title="불러오기·백업·설정·도움말" items={[
          { label: '불러오기', hint: '.json', run: doImport },
          { label: '백업 저장', hint: '.json', run: doBackup },
          { label: '설정', run: openSettings },
          { sep: true, label: '', run: () => {} },
          { label: '시험지 이름 바꾸기', run: rename },
          { label: '이 시험지 삭제', run: del },
          { sep: true, label: '', run: () => {} },
          { label: '처음 안내 다시 보기', run: startTour },
          { label: '단축키', hint: '?', run: openShortcuts },
        ]}>☰</MenuButton>
      </div>
    </header>
  );
}
