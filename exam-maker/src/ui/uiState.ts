import { create } from 'zustand';
import { prefs } from './prefs';

export type Tab = 'lib' | 'edit' | 'exam';
export type DocKind = 'exam' | 'key' | 'both';
export type ViewMode = 'single' | 'spread' | 'scroll';

interface UI {
  tab: Tab;
  drawer: boolean;
  selected: string[];
  selectMode: boolean;
  doc: DocKind;
  view: ViewMode;
  zoom: number;
  full: boolean;
  thumbs: boolean;
  compOpen: boolean;
  page: number;
  /** 드래그 중 놓을 자리 */
  drop: { id: string | null; before: boolean; zone: 'comp' | 'pv' } | null;
  printing: DocKind | null;
  /** 미리보기에서 그 문항으로 스크롤하라는 요청 */
  scrollReq: { id: string; n: number } | null;
}

export const useUI = create<UI>(() => ({
  tab: 'lib',
  drawer: false,
  selected: [],
  selectMode: false,
  doc: 'exam',
  view: prefs().view ?? 'scroll',
  zoom: prefs().zoom ?? 0,
  full: false,
  thumbs: prefs().thumbs ?? true,
  compOpen: prefs().compOpen ?? (typeof window !== 'undefined' && window.innerWidth >= 1700),
  page: 0,
  drop: null,
  printing: null,
  scrollReq: null,
}));

let n = 0;
export function requestScroll(id: string) {
  useUI.setState({ scrollReq: { id, n: ++n } });
}
