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
      input.onchange = async () => {
        const f = input.files?.[0];
        if (!f) return resolve(null);
        if (f.size > 50 * 1024 * 1024) return resolve(null);
        resolve({ name: f.name, text: await f.text() });
      };
      input.addEventListener('cancel', () => resolve(null));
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

export function files(): FileAdapter {
  const t = tauri();
  return t ? tauriAdapter(t) : webAdapter;
}
