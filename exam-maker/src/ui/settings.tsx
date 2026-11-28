import { useState } from 'react';
import { openDialog, infoDialog } from './dialogs';
import { actions, useStore } from './store';
import { prefs, setPref } from './prefs';
import { files } from '../storage/files';
import { makeBackup, readBackup, mergeData, BadFileError } from '../storage/backup';
import { WrongPasswordError } from '../storage/crypto';
import { clearStored, disableLock, enableLock, isLockEnabled, scheduleSave, flushSave } from '../storage/persist';
import { toast } from './toast';
import type { AppData } from '../model/types';
import { applyTheme } from './theme';

export async function doBackup() {
  const r = await openDialog({
    title: '백업 저장',
    body: <p>모든 보관함·시험지를 .json 파일 하나로 저장해요. 비밀번호를 넣으면 암호화돼요(AES-256). 비밀번호는 어디에도 남지 않으니 잊지 마세요.</p>,
    input: { label: '비밀번호(선택)', type: 'password', confirm: true, optional: true },
    actions: [{ label: '취소', value: 'cancel', kind: 'ghost' }, { label: '저장', value: 'ok', kind: 'primary' }],
  });
  if (r?.action !== 'ok') return;
  const d = useStore.getState().data!;
  const blob = await makeBackup(d, r.value);
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  if (await files().save(`시험지-백업-${day}.json`, blob)) toast(r.value ? '암호화한 백업을 저장했어요.' : '백업을 저장했어요.');
}

export async function doImport() {
  const f = await files().open('.json,application/json');
  if (!f) return;
  let data: AppData;
  try {
    let res = await readBackup(f.text);
    if (res.kind === 'needPassword') {
      let got: AppData | null = null;
      const r = await openDialog({
        title: '암호화된 백업',
        body: <p>이 파일은 비밀번호로 잠겨 있어요.</p>,
        input: { label: '비밀번호', type: 'password' },
        validate: async (pw) => {
          try {
            const x = await readBackup(f.text, pw);
            if (x.kind === 'ok') got = x.data;
            return null;
          } catch (e) {
            return e instanceof WrongPasswordError ? '비밀번호가 맞지 않아요. 백업할 때 쓴 비밀번호를 다시 입력해 주세요.' : (e as Error).message;
          }
        },
        actions: [{ label: '취소', value: 'cancel', kind: 'ghost' }, { label: '열기', value: 'ok', kind: 'primary' }],
      });
      if (r?.action !== 'ok' || !got) return;
      res = { kind: 'ok', data: got };
    }
    data = res.data;
  } catch (e) {
    await infoDialog('불러오지 못했어요', e instanceof BadFileError ? e.message : '파일을 읽지 못했어요. 백업 저장으로 만든 .json 파일인지 확인해 주세요.');
    return;
  }
  const n = Object.keys(data.items).length;
  const r = await openDialog({
    title: '불러오기',
    body: <p>문항·지문 {n}개, 시험지 {data.exams.length}개가 들어 있어요. 어떻게 할까요?</p>,
    actions: [
      { label: '취소', value: 'cancel', kind: 'ghost' },
      { label: '전체 바꾸기', value: 'replace' },
      { label: '보관함에 합치기', value: 'merge', kind: 'primary' },
    ],
  });
  if (!r || r.action === 'cancel') return;
  if (r.action === 'replace') useStore.getState().apply(() => data);
  else useStore.getState().apply((d) => mergeData(d, data));
  useStore.getState().setEditing(null);
  toast(r.action === 'replace' ? '불러온 내용으로 바꿨어요' : `${n}개를 보관함에 합쳤어요`, { label: '되돌리기', run: () => useStore.getState().undo() });
}

export function openShortcuts() {
  const rows: [string, string][] = [
    ['Ctrl+Z', '되돌리기'], ['Ctrl+Shift+Z / Ctrl+Y', '다시 실행'], ['Ctrl+U', '밑줄'], ['Ctrl+B', '굵게'],
    ['글자 끌어 선택', '서식 메뉴(밑줄·㉠·ⓐ·[A]·네모)'], ['선지에서 Enter', '다음 선지 / 마지막이면 새 선지'],
    ['빈 선지에서 Backspace', '선지 지우기'], ['선지에서 ↑ ↓', '선지 사이 이동'], ['Ctrl/Shift + 카드 클릭', '여러 개 선택'],
    ['Ctrl+휠', '미리보기 확대/축소'], ['Alt+1 · 2 · 3', '보관함 · 제작 · 시험지로 이동'], ['?', '이 목록'], ['Esc', '대화상자·전체 화면 닫기'],
  ];
  infoDialog('단축키', <div className="shortcuts">{rows.flatMap(([k, v]) => [<kbd key={`k${k}`}>{k}</kbd>, <span key={`v${k}`}>{v}</span>])}</div>);
}

export function openSettings() {
  openDialog({ title: '설정', actions: [], wide: true, content: (close) => <SettingsPanel close={() => close(null)} /> });
}

function SettingsPanel({ close }: { close: () => void }) {
  const [auto, setAuto] = useState(prefs().autosave !== false);
  const [locked, setLocked] = useState(isLockEnabled());
  const [idle, setIdle] = useState(prefs().idleMin ?? 10);
  const [theme, setTheme] = useState(prefs().theme ?? 'auto');
  const phrases = useStore((s) => s.data!.phrases);
  const [np, setNp] = useState('');

  const toggleAuto = async (on: boolean) => {
    setAuto(on);
    setPref('autosave', on);
    if (!on) {
      await clearStored();
      setLocked(false);
      toast('자동 저장을 끄고 기기 저장본을 지웠어요. 끝내기 전에 백업을 저장하세요.', { label: '다시 켜기', run: () => { setPref('autosave', true); scheduleSave(useStore.getState().data!, true); flushSave(); } });
    } else {
      scheduleSave(useStore.getState().data!, true);
      await flushSave();
    }
  };
  const lockOn = async () => {
    const r = await openDialog({
      title: '앱 잠금 켜기',
      body: <p>이 기기에 저장되는 모든 내용을 비밀번호로 암호화하고, 열 때마다 비밀번호를 물어요. 비밀번호를 잊으면 되찾을 수 없으니 백업을 함께 해 두세요.</p>,
      input: { label: '새 비밀번호(8자 이상 권장)', type: 'password', confirm: true },
      validate: (v) => (v.length < 4 ? '비밀번호를 4자 이상으로 정해 주세요.' : null),
      actions: [{ label: '취소', value: 'cancel', kind: 'ghost' }, { label: '잠금 켜기', value: 'ok', kind: 'primary' }],
    });
    if (r?.action !== 'ok') return;
    await enableLock(r.value, useStore.getState().data!);
    setLocked(true);
    toast('앱 잠금을 켰어요.');
  };
  const lockOff = async () => {
    await disableLock(useStore.getState().data!);
    setLocked(false);
    toast('앱 잠금을 껐어요.');
  };
  const addPhrase = () => {
    const t = np.trim().slice(0, 300);
    if (t && !phrases.includes(t)) actions.setPhrases([...phrases, t]);
    setNp('');
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section style={{ display: 'grid', gap: 4 }}>
        <label className="check"><input type="checkbox" checked={auto} onChange={(e) => toggleAuto(e.target.checked)} />자동 저장(이 기기의 IndexedDB)</label>
        <p style={{ fontSize: 13, margin: 0, color: 'var(--muted)' }}>끄면 기기 저장본을 바로 지워요. 이 프로그램은 어떤 내용도 밖으로 보내지 않아요.</p>
      </section>
      <section style={{ display: 'grid', gap: 8 }}>
        <b>앱 잠금</b>
        {locked ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span>켜짐 · 입력이 없으면 자동 잠금</span>
            <select aria-label="자동 잠금 시간" style={{ width: 'auto' }} value={idle} onChange={(e) => { const v = Number(e.target.value); setIdle(v); setPref('idleMin', v); }}>
              {[5, 10, 30, 60].map((m) => <option key={m} value={m}>{m}분</option>)}
            </select>
            <button className="btn sm" type="button" onClick={lockOff}>잠금 끄기</button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn sm" type="button" disabled={!auto} onClick={lockOn}>잠금 켜기</button>
            {!auto && <span style={{ fontSize: 13, color: 'var(--muted)' }}>자동 저장을 켜야 쓸 수 있어요.</span>}
          </div>
        )}
      </section>
      <section style={{ display: 'grid', gap: 8 }}>
        <b>화면</b>
        <div className="seg" role="group" aria-label="화면 밝기">
          {([['auto', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={theme === k} onClick={() => { setTheme(k); setPref('theme', k); applyTheme(); }}>{l}</button>
          ))}
        </div>
        <p style={{ fontSize: 13, margin: 0, color: 'var(--muted)' }}>어둡게 해도 시험지와 편집 칸은 늘 흰 종이로 보여요.</p>
      </section>
      <section style={{ display: 'grid', gap: 8 }}>
        <b>자주 쓰는 발문</b>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4, maxHeight: 220, overflow: 'auto' }}>
          {phrases.map((p) => (
            <li key={p} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ flex: 1, fontFamily: 'var(--serif)' }}>{p}</span>
              <button type="button" className="btn sm icon ghost" aria-label={`‘${p}’ 지우기`} onClick={() => actions.setPhrases(phrases.filter((x) => x !== p))}>✕</button>
            </li>
          ))}
        </ul>
        <form style={{ display: 'flex', gap: 6 }} onSubmit={(e) => { e.preventDefault(); addPhrase(); }}>
          <input type="text" aria-label="새 발문" placeholder="새 발문 입력" value={np} maxLength={300} onChange={(e) => setNp(e.target.value)} />
          <button className="btn" type="submit">추가</button>
        </form>
      </section>
      <div className="dlg-acts"><button className="btn primary" type="button" autoFocus onClick={close}>닫기</button></div>
    </div>
  );
}
