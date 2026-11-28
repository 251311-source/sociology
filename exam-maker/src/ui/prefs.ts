/** 기기에만 남는 화면 설정(민감하지 않은 값만): 칸 너비, 보기 방식 등 */
const KEY = 'exam-maker:prefs';
export interface Prefs {
  autosave?: boolean;
  libW?: number;
  editW?: number;
  libCollapsed?: boolean;
  fmtOrder?: string[];
  toured?: boolean;
  view?: 'single' | 'spread' | 'scroll';
  zoom?: number;
  thumbs?: boolean;
  theme?: 'auto' | 'light' | 'dark';
  idleMin?: number;
  compOpen?: boolean;
}
let cache: Prefs | null = null;
export function prefs(): Prefs {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    cache = typeof v === 'object' && v ? v : {};
  } catch {
    cache = {};
  }
  return cache!;
}
export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  cache = { ...prefs(), [k]: v };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch { /* 저장 불가 환경 */ }
}
