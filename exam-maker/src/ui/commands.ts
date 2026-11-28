import { actions, useStore } from './store';
import { useUI, requestScroll } from './uiState';
import { toast } from './toast';
import { itemTitle } from '../model/items';
import type { AppData } from '../model/types';

export function openItem(id: string) {
  useStore.getState().setEditing(id);
  const narrow = !matchMedia('(min-width: 1000px)').matches;
  useUI.setState((s) => ({ tab: narrow ? 'edit' : s.tab, drawer: false }));
  requestScroll(id);
}

function insertAt(list: string[], id: string, idx: number) {
  if (list.includes(id)) return list;
  const out = [...list];
  out.splice(Math.min(idx, out.length), 0, id);
  return out;
}

/** 지운 항목을 원래 자리로(그 사이 다른 작업이 있어도 그 작업은 지키며) */
function restoreFrom(before: AppData, ids: string[], itemsToo: boolean) {
  useStore.getState().apply((d) => {
    const items = { ...d.items };
    let order = d.order;
    if (itemsToo) {
      for (const id of ids) {
        if (!before.items[id] || items[id]) continue;
        items[id] = before.items[id];
        order = insertAt(order, id, before.order.indexOf(id));
      }
    }
    const exams = d.exams.map((e) => {
      const old = before.exams.find((x) => x.id === e.id);
      if (!old) return e;
      let list = e.list;
      for (const id of old.list) if (ids.includes(id) && items[id]) list = insertAt(list, id, old.list.indexOf(id));
      return list === e.list ? e : { ...e, list };
    });
    return { ...d, items, order, exams };
  });
}

/** 삭제는 확인 대신 “삭제했어요 · 되돌리기” 알림으로 */
export function deleteWithUndo(ids: string[]) {
  const before = useStore.getState().data!;
  const name = ids.length === 1 && before.items[ids[0]] ? `‘${itemTitle(before.items[ids[0]]).slice(0, 20)}’ ` : `${ids.length}개 항목을 `;
  actions.deleteItems(ids);
  toast(`${name}삭제했어요`, { label: '되돌리기', run: () => restoreFrom(before, ids, true) });
}

export function removeFromExamWithUndo(ids: string[]) {
  const before = useStore.getState().data!;
  actions.removeFromExam(ids);
  toast(ids.length > 1 ? `${ids.length}개를 시험지에서 뺐어요` : '시험지에서 뺐어요', { label: '되돌리기', run: () => restoreFrom(before, ids, false) });
}
