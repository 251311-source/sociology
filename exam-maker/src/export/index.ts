import { useStore } from '../ui/store';
import { useUI } from '../ui/uiState';
import { currentExam, examIssues, ISSUE_LABEL } from '../model/exam';
import { examFileBase, printConfig } from '../model/print';
import { files, inArtifact } from '../storage/files';
import { openDialog } from '../ui/dialogs';
import { toast } from '../ui/toast';
import { createElement } from 'react';

export type Format = 'hwpx' | 'docx' | 'pdf' | 'copy';
export type What = 'exam' | 'key';

/** 내보내기 전 점검: 문제가 있으면 목록을 보여 주고 그래도 내보낼지 묻는다 */
async function precheck(): Promise<boolean> {
  const d = useStore.getState().data!;
  const exam = currentExam(d);
  if (!exam.list.length) {
    toast('시험지가 비어 있어요. 보관함에서 문항을 넣은 뒤 내보내 주세요.');
    return false;
  }
  const issues = examIssues(exam, d.items);
  if (!issues.length) return true;
  const r = await openDialog({
    title: '내보내기 전에 확인해 주세요',
    body: createElement('div', null,
      createElement('p', null, '다음 문항에 빠진 것이 있어요.'),
      createElement('ul', null, ...issues.map((i, k) => createElement('li', { key: k }, `${i.num}번 — ${ISSUE_LABEL[i.kind]}`)))),
    actions: [{ label: '돌아가서 고치기', value: 'cancel', kind: 'ghost' }, { label: '그래도 내보내기', value: 'ok', kind: 'primary' }],
  });
  return r?.action === 'ok';
}

export async function exportAs(fmt: Format, what: What) {
  if (!(await precheck())) return;
  const d = useStore.getState().data!;
  const exam = currentExam(d);
  const c = printConfig(exam);
  const scope = what === 'key' ? 'key' : exam.showKey ? 'both' : 'exam';
  const base = examFileBase(exam) + (what === 'key' ? '_정답' : '');
  try {
    if (fmt === 'pdf' && inArtifact()) {
      toast('이 링크 화면에서는 인쇄(PDF)가 막혀 있어요. Word로 저장한 뒤 Word에서 PDF로 저장해 주세요.');
      return;
    }
    if (fmt === 'pdf') {
      useUI.setState({ printing: scope });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const prev = document.title;
      document.title = base;
      await files().pdf(`${base}.pdf`);
      document.title = prev;
      setTimeout(() => useUI.setState({ printing: null }), 500);
      return;
    }
    const { flatten } = await import('./flatten');
    const f = flatten(exam, d.items);
    if (fmt === 'copy') {
      const h = await import('./html');
      const html = scope === 'key' ? h.keyHtml(f, c) : h.examHtml(f, c) + (scope === 'both' ? h.keyHtml(f, c) : '');
      const text = scope === 'key' ? f.key.map((k) => `${k.num}. ${k.ans} ${k.pts ? `(${k.pts}점)` : ''} ${k.expl}`).join('\n') : h.examPlain(f);
      await h.copyToClipboard(html, text);
      toast('복사했어요. 한글이나 Word에 붙여 넣으세요.');
      return;
    }
    const blob = fmt === 'hwpx'
      ? await (await import('./hwpx')).buildHwpx(f, c, scope)
      : await (await import('./docx')).buildDocx(f, c, scope);
    const ok = await files().save(`${base}.${fmt}`, blob);
    if (ok) toast(fmt === 'hwpx' && inArtifact()
      ? `${base}.hwpx.zip 으로 저장했어요. 파일 이름 끝의 .zip을 지우면 한글에서 열려요.`
      : `${base}.${fmt} 파일을 저장했어요.`, undefined, 9000);
  } catch {
    toast('내보내지 못했어요. 잠시 뒤 다시 눌러 보고, 계속되면 백업 저장 후 새로 고침해 주세요.');
  }
}
