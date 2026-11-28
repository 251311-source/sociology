import { create } from 'zustand';
import type { AppData, Exam, Item, Question, Passage } from '../model/types';
import { newPassage, newQuestion, newExam, cloneItem } from '../model/items';
import { currentExam, moveIds } from '../model/exam';

const LIMIT = 200;
const COALESCE_MS = 1200;

export interface Store {
  data: AppData | null;
  past: AppData[];
  future: AppData[];
  lastKey: string | null;
  lastAt: number;
  editingId: string | null;
  /** 데이터 변경(되돌리기 단위). key가 같고 가까운 시간이면 한 단계로 묶는다 */
  apply: (fn: (d: AppData) => AppData, key?: string) => void;
  load: (d: AppData | null) => void;
  undo: () => void;
  redo: () => void;
  setEditing: (id: string | null) => void;
}

export const useStore = create<Store>((set, get) => ({
  data: null,
  past: [],
  future: [],
  lastKey: null,
  lastAt: 0,
  editingId: null,
  apply(fn, key) {
    const { data, past, lastKey, lastAt } = get();
    if (!data) return;
    const next = fn(data);
    if (next === data) return;
    const now = Date.now();
    const merge = key != null && key === lastKey && now - lastAt < COALESCE_MS;
    set({
      data: next,
      past: merge ? past : [...past.slice(-(LIMIT - 1)), data],
      future: [],
      lastKey: key ?? null,
      lastAt: now,
    });
  },
  load(d) {
    set({ data: d, past: [], future: [], lastKey: null, editingId: d ? get().editingId : null });
  },
  undo() {
    const { data, past, future } = get();
    if (!data || !past.length) return;
    const prev = past[past.length - 1];
    set({ data: prev, past: past.slice(0, -1), future: [data, ...future].slice(0, LIMIT), lastKey: null });
    fixEditing();
  },
  redo() {
    const { data, past, future } = get();
    if (!data || !future.length) return;
    set({ data: future[0], past: [...past, data], future: future.slice(1), lastKey: null });
    fixEditing();
  },
  setEditing(id) {
    set({ editingId: id });
  },
}));

function fixEditing() {
  const { data, editingId } = useStore.getState();
  if (editingId && data && !data.items[editingId]) useStore.setState({ editingId: null });
}

const apply = (fn: (d: AppData) => AppData, key?: string) => useStore.getState().apply(fn, key);
const touch = <T extends Item>(it: T): T => ({ ...it, mtime: Date.now() });

function mapExam(d: AppData, fn: (e: Exam) => Exam, id = d.cur): AppData {
  return { ...d, exams: d.exams.map((e) => (e.id === id ? fn(e) : e)) };
}

export const actions = {
  addItem(kind: 'p' | 'q', afterId?: string | null): string {
    const it = kind === 'p' ? newPassage() : newQuestion();
    apply((d) => {
      const order = [...d.order];
      const at = afterId ? order.indexOf(afterId) + 1 : 0;
      order.splice(at > 0 ? at : 0, 0, it.id);
      return { ...d, items: { ...d.items, [it.id]: it }, order };
    });
    useStore.getState().setEditing(it.id);
    return it.id;
  },
  updateItem<T extends Item>(id: string, fn: (it: T) => T, key?: string) {
    apply((d) => {
      const it = d.items[id] as T | undefined;
      if (!it) return d;
      const next = fn(it);
      if (next === it) return d;
      return { ...d, items: { ...d.items, [id]: touch(next) } };
    }, key);
  },
  updateQuestion(id: string, fn: (q: Question) => Question, key?: string) {
    actions.updateItem<Question>(id, (q) => (q.type === 'q' ? fn(q) : q), key);
  },
  updatePassage(id: string, fn: (p: Passage) => Passage, key?: string) {
    actions.updateItem<Passage>(id, (p) => (p.type === 'p' ? fn(p) : p), key);
  },
  duplicate(id: string): string | null {
    const d = useStore.getState().data;
    const src = d?.items[id];
    if (!src) return null;
    const copy = cloneItem(src);
    apply((d) => {
      const order = [...d.order];
      order.splice(order.indexOf(id) + 1, 0, copy.id);
      return { ...d, items: { ...d.items, [copy.id]: copy }, order };
    });
    useStore.getState().setEditing(copy.id);
    return copy.id;
  },
  /** 보관함과 모든 시험지에서 지움(되돌리기 가능) */
  deleteItems(ids: string[]) {
    const set = new Set(ids);
    apply((d) => {
      const items = { ...d.items };
      for (const id of ids) delete items[id];
      return {
        ...d, items,
        order: d.order.filter((x) => !set.has(x)),
        exams: d.exams.map((e) => ({ ...e, list: e.list.filter((x) => !set.has(x)) })),
      };
    });
    const { editingId } = useStore.getState();
    if (editingId && set.has(editingId)) useStore.getState().setEditing(null);
  },
  addTags(ids: string[], tag: string) {
    const t = tag.trim().slice(0, 40);
    if (!t) return;
    apply((d) => {
      const items = { ...d.items };
      for (const id of ids) {
        const it = items[id];
        if (it && !it.tags.includes(t)) items[id] = touch({ ...it, tags: [...it.tags, t] });
      }
      return { ...d, items };
    });
  },
  /** 시험지에 넣기: beforeId 앞(없으면 끝). 이미 들어 있으면 그 위치로 옮긴다 */
  placeInExam(ids: string[], beforeId: string | null = null) {
    apply((d) => mapExam(d, (e) => ({ ...e, list: moveIds(e.list, ids.filter((i) => d.items[i]), beforeId) })));
  },
  addToExam(ids: string[]) {
    apply((d) => mapExam(d, (e) => ({ ...e, list: [...e.list, ...ids.filter((i) => d.items[i] && !e.list.includes(i))] })));
  },
  removeFromExam(ids: string[]) {
    const s = new Set(ids);
    apply((d) => mapExam(d, (e) => ({ ...e, list: e.list.filter((x) => !s.has(x)) })));
  },
  moveInExam(id: string, delta: number) {
    apply((d) => mapExam(d, (e) => {
      const i = e.list.indexOf(id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= e.list.length) return e;
      const list = [...e.list];
      [list[i], list[j]] = [list[j], list[i]];
      return { ...e, list };
    }));
  },
  setExam(patch: Partial<Exam>, key?: string) {
    apply((d) => mapExam(d, (e) => ({ ...e, ...patch })), key);
  },
  newExam(): void {
    const e = newExam();
    apply((d) => ({ ...d, exams: [...d.exams, e], cur: e.id }));
  },
  selectExam(id: string) {
    apply((d) => (d.exams.some((e) => e.id === id) ? { ...d, cur: id } : d));
  },
  deleteExam(id: string) {
    apply((d) => {
      let exams = d.exams.filter((e) => e.id !== id);
      if (!exams.length) exams = [newExam()];
      return { ...d, exams, cur: d.cur === id ? exams[0].id : d.cur };
    });
  },
  setPhrases(phrases: string[]) {
    apply((d) => ({ ...d, phrases }));
  },
};

export function useData<T>(sel: (d: AppData) => T): T {
  return useStore((s) => sel(s.data!));
}
export function useExam(): Exam {
  return useStore((s) => currentExam(s.data!));
}
