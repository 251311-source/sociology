import { prefs } from './prefs';
export function applyTheme() {
  const t = prefs().theme ?? 'auto';
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}
