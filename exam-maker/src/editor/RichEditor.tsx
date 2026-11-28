import { useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { buildExtensions, editorProps, type EditorKind } from './extensions';
import type { Doc } from '../model/types';
import { docIsEmpty } from '../model/sanitize';
import { bump, registry, setLastRich, useActive } from './active';

interface Props {
  ekey: string;
  value: Doc;
  onChange: (d: Doc) => void;
  kind?: EditorKind;
  label: string;
  placeholder?: string;
  className?: string;
  onKeyDown?: (e: KeyboardEvent, editor: Editor) => boolean;
}

export function RichEditor({ ekey, value, onChange, kind = 'inline', label, placeholder, className, onKeyDown }: Props) {
  const last = useRef<Doc>(value);
  const cb = useRef({ onChange, onKeyDown });
  cb.current = { onChange, onKeyDown };

  const editor = useEditor({
    extensions: buildExtensions(kind),
    content: value,
    shouldRerenderOnTransaction: false,
    injectCSS: false,
    editorProps: {
      ...editorProps,
      attributes: { class: 'pm', 'aria-label': label, role: 'textbox', 'aria-multiline': 'true', spellcheck: 'false' },
      handleKeyDown: (_view, e) => (cb.current.onKeyDown && editorRef.current ? cb.current.onKeyDown(e, editorRef.current) : false),
    },
    onUpdate: ({ editor }) => {
      const j = editor.getJSON() as Doc;
      last.current = j;
      cb.current.onChange(j);
    },
    onSelectionUpdate: ({ editor }) => bump(editor, ekey),
    onFocus: ({ editor }) => {
      bump(editor, ekey);
      if (kind === 'rich') setLastRich({ key: ekey, editor });
    },
    onBlur: ({ editor }) => {
      setTimeout(() => {
        if (useActive.getState().editor === editor && !editor.isFocused) bump(null, null);
      }, 120);
    },
  }, [kind]);
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  useEffect(() => {
    if (!editor) return;
    registry.set(ekey, editor);
    return () => {
      if (registry.get(ekey) === editor) registry.delete(ekey);
      if (useActive.getState().editor === editor) bump(null, null);
    };
  }, [editor, ekey]);

  // 되돌리기·다른 곳에서 바뀐 내용 반영
  useEffect(() => {
    if (!editor || value === last.current) return;
    last.current = value;
    const { from, to } = editor.state.selection;
    editor.commands.setContent(value, { emitUpdate: false });
    const max = editor.state.doc.content.size;
    try {
      editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) });
    } catch { /* 위치가 사라졌으면 그대로 */ }
  }, [value, editor]);

  const empty = docIsEmpty(value);
  return (
    <div className={`ed ${className ?? ''} ${empty ? 'is-empty' : ''}`} data-placeholder={placeholder} data-ekey={ekey}>
      <EditorContent editor={editor} />
    </div>
  );
}
