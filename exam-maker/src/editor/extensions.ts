import { Mark, Node, mergeAttributes, type Extensions, type Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import { Slice, Fragment } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import { TextSelection } from '@tiptap/pm/state';
import { undo, redo } from '../ui/history';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    examFormat: {
      toggleBox: () => ReturnType;
      symbolUnderline: (kind: 'han' | 'lat') => ReturnType;
      toggleSection: () => ReturnType;
      clearExamFormat: () => ReturnType;
    };
  }
}

/** 네모(글자 테두리) */
export const Box = Mark.create({
  name: 'box',
  parseHTML: () => [{ tag: 'span.box' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'box' }), 0],
  addCommands() {
    return { toggleBox: () => ({ commands }) => commands.toggleMark(this.name) };
  },
});

/**
 * ㉠·ⓐ 기호. 한 덩어리(atom)라 지우면 한 번에 지워진다.
 * 번호는 저장하지 않고 문서 순서로 매긴다(편집 칸은 CSS 카운터, 출력은 Counter).
 */
export const SymbolMark = Node.create({
  name: 'symbolMark',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  addAttributes() {
    return { kind: { default: 'han', parseHTML: (el) => (el.getAttribute('data-kind') === 'lat' ? 'lat' : 'han') } };
  },
  parseHTML: () => [{ tag: 'span.sym' }],
  renderHTML: ({ node }) => ['span', { class: `sym sym-${node.attrs.kind === 'lat' ? 'lat' : 'han'}`, 'data-kind': node.attrs.kind, contenteditable: 'false' }],
  renderText: () => '',
});

/** [A] 구간: 문단들을 감싸고 오른쪽에 ] 괄호와 [A] 표시 */
export const BracketSection = Node.create({
  name: 'bracketSection',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  addAttributes() {
    return { label: { default: null, rendered: false } };
  },
  parseHTML: () => [{ tag: 'div.bsec' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { class: 'bsec' }), 0],
});

const ExamTable = Table.extend({
  addAttributes() {
    return {
      border: {
        default: true,
        parseHTML: (el) => !el.classList.contains('noborder'),
        renderHTML: (a) => ({ class: a.border ? 'tbl' : 'tbl noborder' }),
      },
    };
  },
});

function inSection(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'bracketSection') return { depth: d, node: $from.node(d), pos: $from.before(d) };
  return null;
}

const Formats = Node.create({
  name: 'examFormatCommands',
  addCommands() {
    return {
      symbolUnderline: (kind) => ({ state, dispatch }) => {
        const { from, to, empty } = state.selection;
        if (empty) return false;
        const sym = state.schema.nodes.symbolMark;
        const ul = state.schema.marks.underline;
        if (!sym || !ul) return false;
        if (dispatch) {
          const tr = state.tr;
          tr.addMark(from, to, ul.create());
          tr.insert(from, sym.create({ kind }));
          tr.removeMark(from, from + 1, ul);
          tr.setSelection(TextSelection.create(tr.doc, from + 1, to + 1));
          dispatch(tr.scrollIntoView());
        }
        return true;
      },
      toggleSection: () => ({ editor, commands }) => {
        if (!editor.schema.nodes.bracketSection) return false;
        if (inSection(editor)) return commands.lift('bracketSection');
        return commands.wrapIn('bracketSection');
      },
      clearExamFormat: () => ({ state, dispatch, editor }) => {
        const { from, to } = state.selection;
        const tr = state.tr;
        let changed = false;
        // 기호 지우기(뒤에서부터)
        const syms: number[] = [];
        let hadMarks = false;
        state.doc.nodesBetween(from, to, (n, pos) => {
          if (n.type.name === 'symbolMark') syms.push(pos);
          if (n.isText && n.marks.length) hadMarks = true;
        });
        // 선택 바로 앞의 기호도 함께(㉠ 밑줄을 그대로 다시 선택한 경우)
        const before = state.doc.resolve(from).nodeBefore;
        if (before?.type.name === 'symbolMark') syms.push(from - 1);
        for (const p of [...new Set(syms)].sort((a, b) => b - a)) {
          tr.delete(p, p + 1);
          changed = true;
        }
        const mFrom = tr.mapping.map(from);
        const mTo = tr.mapping.map(to);
        for (const m of Object.values(state.schema.marks)) tr.removeMark(mFrom, mTo, m);
        if (hadMarks) changed = true;
        // [A] 구간: 구간 전체를 골랐거나, 지울 서식이 없으면 구간 해제
        const sec = inSection(editor);
        if (sec) {
          const start = sec.pos + 1;
          const end = sec.pos + sec.node.nodeSize - 1;
          const coversAll = from <= start + 1 && to >= end - 1;
          if (coversAll || !changed) {
            const $a = tr.doc.resolve(tr.mapping.map(start + 1));
            const $b = tr.doc.resolve(tr.mapping.map(end - 1));
            const range = $a.blockRange($b, (n) => n.type.name === 'bracketSection');
            if (range) {
              tr.lift(range, range.depth - 1);
              changed = true;
            }
          }
        }
        if (changed && dispatch) dispatch(tr);
        return changed;
      },
    };
  },
});

/** 붙여넣기는 무조건 서식 없는 텍스트(줄바꿈은 문단으로) */
function plainSlice(view: EditorView, text: string): Slice {
  const { schema } = view.state;
  // eslint-disable-next-line no-control-regex
  const lines = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, '').split('\n');
  const paras = lines.map((l) => schema.nodes.paragraph.create(null, l ? schema.text(l) : null));
  return new Slice(Fragment.from(paras), 1, 1);
}

export const editorProps = {
  handlePaste(view: EditorView, event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (text) view.dispatch(view.state.tr.replaceSelection(plainSlice(view, text)).scrollIntoView());
    return true;
  },
  handleDrop(view: EditorView, event: DragEvent, _slice: Slice, moved: boolean) {
    if (moved) return false; // 편집 칸 안에서 옮기기
    event.preventDefault();
    const text = event.dataTransfer?.getData('text/plain') ?? '';
    const pos = view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (text && pos) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos.pos)).replaceSelection(plainSlice(view, text)));
    return true;
  },
  transformPastedHTML() {
    return '';
  },
};

const AppKeys = Node.create({
  name: 'appKeys',
  addKeyboardShortcuts() {
    return {
      'Mod-z': () => (undo(), true),
      'Mod-Shift-z': () => (redo(), true),
      'Mod-y': () => (redo(), true),
    };
  },
});

export type EditorKind = 'rich' | 'inline';

/** rich: 지문·〈보기〉(구간·표 허용), inline: 발문·선지 */
export function buildExtensions(kind: EditorKind): Extensions {
  const base: Extensions = [
    StarterKit.configure({
      blockquote: false, bulletList: false, code: false, codeBlock: false, heading: false, horizontalRule: false,
      italic: false, listItem: false, listKeymap: false, link: false, orderedList: false, strike: false,
      undoRedo: false, trailingNode: false, dropcursor: false,
    }),
    Box, SymbolMark, Formats, AppKeys,
  ];
  if (kind === 'rich') base.push(BracketSection, ExamTable.configure({ resizable: false }), TableRow, TableCell, TableHeader);
  return base;
}
