/**
 * 파일 저장·열기 어댑터. 웹과 Tauri(데스크톱) 구현을 바꿔 끼울 수 있게 분리한다.
 * Tauri 빌드에서는 tauri.conf.json에 "withGlobalTauri": true 와 dialog·fs 플러그인을 켠다.
 */
export interface FileAdapter {
  save(name: string, data: Blob): Promise<boolean>;
  open(accept: string): Promise<{ name: string; text: string } | null>;
  /** PDF: 웹은 인쇄 대화상자, Tauri는 파일로 직접 저장 */
  pdf(name: string): Promise<void>;
}

interface TauriGlobal {
  dialog: { save(o: { defaultPath: string }): Promise<string | null> };
  fs: { writeFile(path: string, data: Uint8Array): Promise<void> };
  core: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
}

function tauri(): TauriGlobal | null {
  const t = (globalThis as unknown as { __TAURI__?: TauriGlobal }).__TAURI__;
  return t && t.dialog && t.fs ? t : null;
}

const webAdapter: FileAdapter = {
  async save(name, data) {
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  },
  open(accept) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.hidden = true;
      document.body.appendChild(input);
      let done = false;
      const finish = (v: { name: string; text: string } | null) => {
        if (done) return;
        done = true;
        input.remove();
        resolve(v);
      };
      input.addEventListener('change', async () => {
        const f = input.files?.[0];
        if (!f || f.size > 50 * 1024 * 1024) return finish(null);
        finish({ name: f.name, text: await f.text() });
      });
      // 취소해도 기다리는 화면이 없으니 그냥 두고, 입력 요소만 나중에 치운다
      input.addEventListener('cancel', () => setTimeout(() => { if (!input.files?.length) input.remove(); }, 60_000));
      input.click();
    });
  },
  async pdf() {
    window.print();
  },
};

const tauriAdapter = (t: TauriGlobal): FileAdapter => ({
  async save(name, data) {
    const path = await t.dialog.save({ defaultPath: name });
    if (!path) return false;
    await t.fs.writeFile(path, new Uint8Array(await data.arrayBuffer()));
    return true;
  },
  open: webAdapter.open,
  async pdf(name) {
    const path = await t.dialog.save({ defaultPath: name });
    if (!path) return;
    // src-tauri 쪽 print_to_pdf 명령(웹뷰 인쇄 → PDF)으로 저장
    await t.core.invoke('print_to_pdf', { path });
  },
});

/* claude.ai 아티팩트 안: 직접 내려받기가 막혀 있어 downloads 기능으로 저장한다 */
interface ClaudeGlobal { use(name: string): Promise<unknown> }
interface Downloads { save(r: { filename: string; data: Blob }): Promise<unknown> }
function claudeHost(): ClaudeGlobal | null {
  const c = (globalThis as unknown as { claude?: ClaudeGlobal }).claude;
  return c && typeof c.use === 'function' ? c : null;
}
export function inArtifact() {
  return !!claudeHost();
}
/** 아티팩트가 허용하는 확장자가 아니면(.hwpx) zip으로 감싸 이름 끝에 .zip을 붙인다 */
const ALLOWED = /\.(docx|pdf|json|html|zip|txt|csv|md)$/i;
const artifactAdapter = (c: ClaudeGlobal): FileAdapter => ({
  async save(name, data) {
    const d = (await c.use('downloads')) as Downloads | null;
    if (!d) throw new Error('downloads');
    const filename = ALLOWED.test(name) ? name : `${name}.zip`;
    try {
      await d.save({ filename, data });
      return true;
    } catch (e) {
      if ((e as { code?: string }).code === 'declined') return false;
      throw e;
    }
  },
  open: webAdapter.open,
  async pdf() {
    throw new Error('pdf');
  },
});

export function files(): FileAdapter {
  const t = tauri();
  if (t) return tauriAdapter(t);
  const c = claudeHost();
  return c ? artifactAdapter(c) : webAdapter;
}
