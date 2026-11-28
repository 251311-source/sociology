import { create } from 'zustand';
import type { Editor } from '@tiptap/core';
import { Selection } from '@tiptap/pm/state';

/** 지금 초점을 가진 편집기(떠 있는 서식 툴바가 따라감) */
export const useActive = create<{ editor: Editor | null; key: string | null; tick: number }>(() => ({ editor: null, key: null, tick: 0 }));
export const registry = new Map<string, Editor>();

export function bump(editor: Editor | null, key: string | null) {
  useActive.setState((s) => ({ editor, key, tick: s.tick + 1 }));
}

/** 마지막으로 쓴 리치 편집기(표 넣기 대상) */
export let lastRich: { key: string; editor: Editor } | null = null;
export function setLastRich(v: { key: string; editor: Editor } | null) {
  lastRich = v;
}

export function focusEditor(key: string, where: 'start' | 'end' = 'end') {
  const run = (tries: number) => {
    const ed = registry.get(key);
    if (ed && !ed.isDestroyed) {
      // 동기적으로 옮겨야 빠르게 이어 치는 글자가 새 칸으로 들어간다
      const { state, view } = ed;
      const sel = where === 'start' ? Selection.atStart(state.doc) : Selection.atEnd(state.doc);
      view.dispatch(state.tr.setSelection(sel).scrollIntoView());
      view.focus();
    }
    else if (tries > 0) requestAnimationFrame(() => run(tries - 1));
  };
  run(10);
}
