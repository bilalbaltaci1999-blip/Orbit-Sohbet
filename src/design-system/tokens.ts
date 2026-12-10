/**
 * Orbit Tasarım Sistemi — Tek Doğruluk Kaynağı (Aşama 1.1)
 *
 * Katman 1 (RAW_PALETTE): Ham renk ölçekleri. Bileşenler doğrudan buraya erişmez.
 * Katman 2 (SEMANTIC_THEMES): Anlamsal token haritası. CSS değişkenleri üzerinden bileşenlere sunulur.
 */

export const RAW_PALETTE = {
  neutral: {
    0: '#FFFFFF',
    50: '#F8FAFC',
    100: '#F2F3F5',
    150: '#EBEDEF',
    200: '#E3E5E8',
    300: '#C2C7D0',
    350: '#A8B0BA',
    400: '#98A0AA',
    450: '#7C8087',
    500: '#4E5058',
    600: '#383A40',
    650: '#313338',
    700: '#2B2D31',
    750: '#232428',
    800: '#1E1F22',
    825: '#1A1C23',
    850: '#14151A',
    875: '#111216',
    900: '#0B0C0E',
    950: '#000000',
  },
  blurple: {
    200: '#C7D2FE',
    300: '#A5B4FC',
    400: '#818CF8',
    500: '#5865F2',
    600: '#4752C4',
    700: '#3C45A5',
    800: '#31388A',
  },
  green: {
    300: '#86EFAC',
    400: '#4ADE80',
    500: '#23A55A',
    600: '#15803D',
    700: '#166534',
  },
  amber: {
    200: '#FDE68A',
    400: '#FBBF24',
    500: '#F59E0B',
    700: '#B45309',
    800: '#92400E',
  },
  red: {
    300: '#FDA4AF',
    400: '#FB7185',
    500: '#DA373C',
    600: '#B91C1C',
    700: '#991B1B',
  },
  blue: {
    300: '#93C5FD',
    400: '#60A5FA',
    500: '#38BDF8',
    600: '#0284C7',
    700: '#0369A1',
  },
} as const;

export type OrbitTokenThemeKey = 'dark' | 'midnight' | 'light';

export interface SemanticColorTokens {
  bgPrimary: string;
  bgSurface: string;
  bgElevated: string;
  bgRail: string;
  bgSidebar: string;
  bgDock: string;
  bgInput: string;
  textPrimary: string;
  textMuted: string;
  textSubtle: string;
  textOnAccent: string;
  textOnDanger: string;
  textOnSuccess: string;
  borderStrong: string;
  accent: string;
  accentHover: string;
  accentText: string;
  focusRing: string;
  success: string;
  successText: string;
  warning: string;
  warningText: string;
  danger: string;
  dangerHover: string;
  dangerText: string;
  info: string;
  infoText: string;
}

export const SEMANTIC_THEMES: Record<OrbitTokenThemeKey, SemanticColorTokens> = {
  dark: {
    bgPrimary: RAW_PALETTE.neutral[800],
    bgSurface: RAW_PALETTE.neutral[700],
    bgElevated: RAW_PALETTE.neutral[650],
    bgRail: RAW_PALETTE.neutral[800],
    bgSidebar: RAW_PALETTE.neutral[700],
    bgDock: RAW_PALETTE.neutral[750],
    bgInput: RAW_PALETTE.neutral[600],
    textPrimary: RAW_PALETTE.neutral[100],
    textMuted: RAW_PALETTE.neutral[350],
    textSubtle: RAW_PALETTE.neutral[400],
    textOnAccent: RAW_PALETTE.neutral[0],
    textOnDanger: RAW_PALETTE.neutral[0],
    textOnSuccess: RAW_PALETTE.neutral[0],
    borderStrong: RAW_PALETTE.neutral[450],
    accent: RAW_PALETTE.blurple[600],
    accentHover: RAW_PALETTE.blurple[700],
    accentText: RAW_PALETTE.blurple[300],
    focusRing: RAW_PALETTE.blurple[400],
    success: RAW_PALETTE.green[600],
    successText: RAW_PALETTE.green[400],
    warning: RAW_PALETTE.amber[700],
    warningText: RAW_PALETTE.amber[400],
    danger: RAW_PALETTE.red[600],
    dangerHover: RAW_PALETTE.red[700],
    dangerText: RAW_PALETTE.red[400],
    info: RAW_PALETTE.blue[700],
    infoText: RAW_PALETTE.blue[400],
  },
  midnight: {
    bgPrimary: RAW_PALETTE.neutral[900],
    bgSurface: RAW_PALETTE.neutral[850],
    bgElevated: RAW_PALETTE.neutral[825],
    bgRail: RAW_PALETTE.neutral[950],
    bgSidebar: RAW_PALETTE.neutral[875],
    bgDock: RAW_PALETTE.neutral[900],
    bgInput: RAW_PALETTE.neutral[825],
    textPrimary: RAW_PALETTE.neutral[100],
    textMuted: RAW_PALETTE.neutral[350],
    textSubtle: RAW_PALETTE.neutral[400],
    textOnAccent: RAW_PALETTE.neutral[0],
    textOnDanger: RAW_PALETTE.neutral[0],
    textOnSuccess: RAW_PALETTE.neutral[0],
    borderStrong: RAW_PALETTE.neutral[450],
    accent: RAW_PALETTE.blurple[600],
    accentHover: RAW_PALETTE.blurple[700],
    accentText: RAW_PALETTE.blurple[300],
    focusRing: RAW_PALETTE.blurple[400],
    success: RAW_PALETTE.green[600],
    successText: RAW_PALETTE.green[400],
    warning: RAW_PALETTE.amber[700],
    warningText: RAW_PALETTE.amber[400],
    danger: RAW_PALETTE.red[600],
    dangerHover: RAW_PALETTE.red[700],
    dangerText: RAW_PALETTE.red[400],
    info: RAW_PALETTE.blue[700],
    infoText: RAW_PALETTE.blue[400],
  },
  light: {
    bgPrimary: RAW_PALETTE.neutral[0],
    bgSurface: RAW_PALETTE.neutral[100],
    bgElevated: RAW_PALETTE.neutral[0],
    bgRail: RAW_PALETTE.neutral[200],
    bgSidebar: RAW_PALETTE.neutral[100],
    bgDock: RAW_PALETTE.neutral[150],
    bgInput: RAW_PALETTE.neutral[150],
    textPrimary: RAW_PALETTE.neutral[900],
    textMuted: RAW_PALETTE.neutral[500],
    textSubtle: RAW_PALETTE.neutral[500],
    textOnAccent: RAW_PALETTE.neutral[0],
    textOnDanger: RAW_PALETTE.neutral[0],
    textOnSuccess: RAW_PALETTE.neutral[0],
    borderStrong: RAW_PALETTE.neutral[450],
    accent: RAW_PALETTE.blurple[600],
    accentHover: RAW_PALETTE.blurple[700],
    accentText: RAW_PALETTE.blurple[700],
    focusRing: RAW_PALETTE.blurple[600],
    success: RAW_PALETTE.green[600],
    successText: RAW_PALETTE.green[700],
    warning: RAW_PALETTE.amber[700],
    warningText: RAW_PALETTE.amber[800],
    danger: RAW_PALETTE.red[600],
    dangerHover: RAW_PALETTE.red[700],
    dangerText: RAW_PALETTE.red[600],
    info: RAW_PALETTE.blue[700],
    infoText: RAW_PALETTE.blue[700],
  },
};

export const TYPOGRAPHY_TOKENS = {
  families: {
    display: '"Outfit", "Plus Jakarta Sans", system-ui, sans-serif',
    sans: '"Plus Jakarta Sans", system-ui, sans-serif',
    mono: '"JetBrains Mono", ui-monospace, monospace',
  },
  sizes: {
    xs: { size: '12px', rem: '0.75rem', lineHeight: '16px', letterSpacing: '0.01em' },
    sm: { size: '14px', rem: '0.875rem', lineHeight: '20px', letterSpacing: '0em' },
    base: { size: '16px', rem: '1rem', lineHeight: '24px', letterSpacing: '0em' },
    lg: { size: '20px', rem: '1.25rem', lineHeight: '28px', letterSpacing: '-0.01em' },
    xl: { size: '24px', rem: '1.5rem', lineHeight: '32px', letterSpacing: '-0.015em' },
    '2xl': { size: '32px', rem: '2rem', lineHeight: '40px', letterSpacing: '-0.02em' },
  },
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
  roles: {
    displayTitle: 'font-display text-[2rem] leading-[2.5rem] font-bold tracking-[-0.02em]',
    heading: 'font-display text-2xl leading-8 font-bold tracking-[-0.015em]',
    subheading: 'font-display text-xl leading-7 font-semibold tracking-[-0.01em]',
    title: 'font-display text-base leading-6 font-semibold',
    body: 'font-sans text-sm leading-5 font-normal',
    bodyComfortable: 'font-sans text-base leading-6 font-normal',
    label: 'font-sans text-xs leading-4 font-semibold tracking-[0.01em]',
    caption: 'font-sans text-xs leading-4 font-normal',
    code: 'font-mono text-xs leading-4 font-medium tabular-nums',
  },
} as const;

export const SPACING_SCALE = {
  0: '0px',
  1: '4px',
  2: '8px',
  3: '12px',
  4: '16px',
  6: '24px',
  8: '32px',
  12: '48px',
  16: '64px',
} as const;

export const RADII_SCALE = {
  none: '0px',
  sm: '6px',
  md: '8px',
  lg: '12px',
  xl: '16px',
  '2xl': '24px',
  full: '9999px',
} as const;

export const BORDER_WIDTHS = {
  thin: '1px',
  thick: '2px',
} as const;

export const ELEVATION_SCALE = {
  0: { name: 'Düz (Flat)', cssVar: 'var(--orb-shadow-0)', value: 'none' },
  1: { name: 'Yüzey (Surface)', cssVar: 'var(--orb-shadow-1)', value: '0 1px 2px rgba(0, 0, 0, 0.24)' },
  2: { name: 'Kart / Menü (Raised)', cssVar: 'var(--orb-shadow-2)', value: '0 6px 16px -4px rgba(0, 0, 0, 0.36)' },
  3: { name: 'Açılır Panel (Floating)', cssVar: 'var(--orb-shadow-3)', value: '0 12px 28px -6px rgba(0, 0, 0, 0.45)' },
  4: { name: 'Modal / Komut (Overlay)', cssVar: 'var(--orb-shadow-4)', value: '0 24px 48px -12px rgba(0, 0, 0, 0.6)' },
} as const;

export const Z_INDEX_LAYERS = {
  base: 0,
  sticky: 10,
  dropdown: 20,
  drawer: 30,
  modal: 40,
  popover: 50,
  toast: 60,
  tooltip: 70,
} as const;

/** Aşama 1.3 Hareket Sistemi için ayrılmış yer tutucu token'ları */
export const MOTION_TOKENS = {
  durations: {
    instant: '80ms',
    fast: '140ms',
    normal: '200ms',
    slow: '320ms',
  },
  easings: {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    emphasized: 'cubic-bezier(0.16, 1, 0.3, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
  },
} as const;

export const BREAKPOINTS = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export const LAYOUT_CONSTANTS = {
  serverRailWidthPx: 72,
  channelSidebarWidthPx: 240,
  memberPanelWidthPx: 240,
  threadDrawerWidthPx: 320,
  topBarHeightPx: 48,
  minTouchTargetPx: 44,
} as const;

function hexToRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const parts = expanded.match(/.{2}/g);
  if (!parts || parts.length < 3) return 0;
  const [r, g, b] = parts.slice(0, 3).map((part) => {
    const c = parseInt(part, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = hexToRelativeLuminance(foregroundHex);
  const l2 = hexToRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastAuditPair {
  id: string;
  label: string;
  fg: string;
  bg: string;
  minRatio: number;
  ratio: number;
  passes: boolean;
}

export function auditThemeContrast(themeKey: OrbitTokenThemeKey = 'dark'): ContrastAuditPair[] {
  const t = SEMANTIC_THEMES[themeKey];
  const specs: Array<{ id: string; label: string; fg: string; bg: string; minRatio: number }> = [
    { id: 'text-on-primary', label: 'text-primary / bg-primary', fg: t.textPrimary, bg: t.bgPrimary, minRatio: 4.5 },
    { id: 'text-on-surface', label: 'text-primary / bg-surface', fg: t.textPrimary, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'text-on-elevated', label: 'text-primary / bg-elevated', fg: t.textPrimary, bg: t.bgElevated, minRatio: 4.5 },
    { id: 'text-on-input', label: 'text-primary / bg-input', fg: t.textPrimary, bg: t.bgInput, minRatio: 4.5 },
    { id: 'muted-on-surface', label: 'text-muted / bg-surface', fg: t.textMuted, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'muted-on-elevated', label: 'text-muted / bg-elevated', fg: t.textMuted, bg: t.bgElevated, minRatio: 4.5 },
    { id: 'subtle-on-surface', label: 'text-subtle / bg-surface', fg: t.textSubtle, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'subtle-on-elevated', label: 'text-subtle / bg-elevated', fg: t.textSubtle, bg: t.bgElevated, minRatio: 4.5 },
    { id: 'on-accent', label: 'text-on-accent / accent', fg: t.textOnAccent, bg: t.accent, minRatio: 4.5 },
    { id: 'on-accent-hover', label: 'text-on-accent / accent-hover', fg: t.textOnAccent, bg: t.accentHover, minRatio: 4.5 },
    { id: 'on-danger', label: 'text-on-danger / danger', fg: t.textOnDanger, bg: t.danger, minRatio: 4.5 },
    { id: 'on-success', label: 'text-on-success / success', fg: t.textOnSuccess, bg: t.success, minRatio: 4.5 },
    { id: 'accent-text-surface', label: 'accent-text / bg-surface', fg: t.accentText, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'success-text-surface', label: 'success-text / bg-surface', fg: t.successText, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'warning-text-surface', label: 'warning-text / bg-surface', fg: t.warningText, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'danger-text-surface', label: 'danger-text / bg-surface', fg: t.dangerText, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'info-text-surface', label: 'info-text / bg-surface', fg: t.infoText, bg: t.bgSurface, minRatio: 4.5 },
    { id: 'border-strong-ui', label: 'border-strong / bg-elevated (UI 3:1)', fg: t.borderStrong, bg: t.bgElevated, minRatio: 3.0 },
  ];

  return specs.map((s) => {
    const ratio = computeContrastRatio(s.fg, s.bg);
    return { ...s, ratio, passes: ratio >= s.minRatio };
  });
}
