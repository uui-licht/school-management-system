// School theme (Settings → Design Center): colours + logo, applied as CSS variables used by Tailwind's brand colours.
// The last theme is cached so pages open in the school's colours without a flash of the default blue.
export const DEFAULT_THEME = { primary: '#1F4FD6', accent: '#F2B01E', navy: '#0B1B3F', logo: null };
const KEY = 'school-theme';

const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (rgb, to, t) => rgb.map((v, i) => Math.round(v + (to[i] - v) * t));
const css = (rgb) => rgb.join(' ');
export const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** WCAG relative luminance and contrast against white (used to warn about too-light colours). */
export function contrastWithWhite(hex) {
  const lin = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return 1.05 / (L + 0.05);
}

let current = (() => { try { return { ...DEFAULT_THEME, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULT_THEME; } })();
export const currentTheme = () => current;

export function applyTheme(t, { save = true } = {}) {
  const th = { ...DEFAULT_THEME, ...Object.fromEntries(Object.entries(t || {}).filter(([, v]) => v !== undefined)) };
  if (!isHex(th.primary)) th.primary = DEFAULT_THEME.primary;
  if (!isHex(th.accent)) th.accent = DEFAULT_THEME.accent;
  if (!isHex(th.navy)) th.navy = DEFAULT_THEME.navy;
  const p = hexToRgb(th.primary);
  const root = document.documentElement.style;
  root.setProperty('--c-brand', css(p));
  root.setProperty('--c-brand-light', css(mix(p, [255, 255, 255], 0.18)));
  root.setProperty('--c-brand-dark', css(mix(p, [0, 0, 0], 0.22)));
  root.setProperty('--c-accent', css(hexToRgb(th.accent)));
  root.setProperty('--c-navy', css(hexToRgb(th.navy)));
  current = th;
  if (save) { try { localStorage.setItem(KEY, JSON.stringify(th)); } catch { /* ignore */ } }
  return th;
}

// Apply the cached theme as soon as the app loads.
if (typeof document !== 'undefined') applyTheme(current, { save: false });
