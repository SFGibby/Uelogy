// Big Board design tokens
// Extracted from:
//   - booking report V2.html (WIN card mock, BCC r22 light tokens)
//   - win-sales-bookings-vs-forecast-r4_2026-11-20.html (same token set, r4)
//   - sales-blitz-planner 2026-11-17.html (Colten's design system, --slot-* vars)
//
// Where the two mocks differ, the blitz planner takes precedence for accent/status.
// The WIN card takes precedence for paper/grid/page-bg (they are identical anyway).

export const BIGBOARD = {
  // Page and surface
  paper:        '#F5F6F8',  // --page-bg: body / page background (neutral warm-leaning light gray)
  surface:      '#FFFFFF',  // --slot-paper: card / panel background
  surfaceSub:   '#EEF0F3',  // --box-sub: total rows, alternate fill, light panel tint

  // Ink / text
  ink:          '#0B1220',  // --slot-ink: primary text (WIN card value; blitz is #1a202c -- same family)
  inkBody:      '#3C4A63',  // --slot-body: secondary text (WIN card; blitz uses #64748b)
  inkSubtle:    '#6B7A99',  // between the two mocks' secondary values; used for tertiary text
  inkMuted:     '#8A94A6',  // muted values inline in tables

  // Borders / grid
  line:         '#D9DEE7',  // --slot-grid: hairline borders, table row dividers
  lineHi:       '#C4CEDE',  // emphasis border, card border
  lineLight:    '#E8ECF2',  // very light internal dividers

  // Accent
  accent:       '#0056B8',  // --slot-accent: WIN card blue (primary interactive accent)
  accentAlt:    '#2e9bd6',  // --slot-accent from blitz planner (lighter blue, used for secondary chips)
  accentHi:     '#004494',  // darker for hover/active states
  accentBg:     'rgba(0,86,184,0.10)', // tinted bg for active segment buttons

  // Status
  good:         '#2E7D32',  // --slot-good: WIN card green (positive variance, up trend)
  goodAlt:      '#70ad47',  // blitz planner green (brighter, used in chip bg mixes)
  warn:         '#E8A317',  // --slot-warn: amber warning
  warnAlt:      '#ed7d31',  // blitz planner warn (deeper orange)
  bad:          '#C62828',  // --slot-bad: red negative

  // Chip backgrounds and text (derived via color-mix pattern from blitz planner)
  chipBg: {
    good:  '#D4EDDA',  // color-mix(green 26%, white)
    warn:  '#FDEFC8',  // color-mix(amber 24%, white)
    bad:   '#F9D1D1',  // color-mix(red 14%, white)
    mute:  '#EEF0F3',  // neutral muted = box-sub
    acc:   '#D6E8F7',  // color-mix(accent-alt 18%, white)
  },
  chipText: {
    good:  '#1B5E20',
    warn:  '#7B4F00',
    bad:   '#7B1A1A',
    mute:  '#3C4A63',
    acc:   '#003A7A',
  },

  // Lane accent colors (from chart lines in WIN card)
  lnDirect:     '#0B2E59',  // --ln-direct
  lnSunder:     '#00897B',  // --ln-sunder (3rd party / teal)
  lnSolrite:    '#C2185B',  // Solrite line in trend chart
  lnHvac:       '#6D7F99',  // HVAC line
  lnBattery:    '#B45309',  // Battery Only lane (warm amber)

  // Typography
  fontSans:     'Arial, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
  fontMono:     'ui-monospace, SF Mono, Menlo, Consolas, monospace',

  // Shape
  radius:       4,   // small elements: chips, inputs
  radiusCard:   6,   // cards
  radiusMini:   8,   // section cards (matches .seg border-radius from blitz)
  radiusDrawer: 10,  // drawers / modals

  // Shadow
  shadowCard:   '0 1px 3px rgba(22,34,65,0.12)',
  shadowDrawer: '0 4px 24px rgba(11,18,32,0.18)',

  // Spacing constants used across components
  cardPad:      '16px 20px',
  contentMaxW:  1400,
} as const;

export type BigBoardChipVariant = 'good' | 'warn' | 'bad' | 'mute' | 'acc';
export type BigBoardButtonVariant = 'primary' | 'ghost' | 'destructive';

// Dark-surface design tokens for the Gibson-style Sales Ops shell.
// Used by PrimaryNav, Map, Scorecard (HubGibson), and Resources -- the
// "action" surfaces -- while BIGBOARD covers the data-paper Reporting tab.
// Keep hex drift out: every one of these colors used to be redeclared in
// five different files. Import GIBSON from here instead.
export const GIBSON = {
  // Base surfaces
  ink:       '#0D1023',                  // page background / darkest ink
  surface:   '#171B38',                  // card / panel
  surfaceHi: '#242A58',                  // elevated panel / hover
  // Lines
  line:      'rgba(255,255,255,0.08)',   // hairline dividers
  lineHi:    'rgba(255,255,255,0.15)',   // emphasis borders, pill borders
  // Ink
  text:      '#FFFFFF',                  // primary text
  subtle:    '#CED3E8',                  // secondary text, chip interior
  muted:     '#8B91B5',                  // tertiary text, kickers
  // Accent
  sun:       '#FAD646',                  // SunPower yellow, active/selected
  // Status (dark-surface variants, brighter than BIGBOARD for readability on ink)
  good:      '#5EE493',
  watch:     '#FFD54F',
  behind:    '#FF5E7A',
  // Typography (CSS variables set by the fonts layout in Sales Ops layout.tsx)
  fontSans:    'var(--font-gibson-sans), -apple-system, system-ui, sans-serif',
  fontDisplay: 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif',
  fontMono:    'var(--font-gibson-mono), ui-monospace, monospace',
  // Shape scale for dark surfaces (per designer): small inline card = 8,
  // panel or accordion = 10, modal / drawer = 12, pill = 999.
  radiusChip:   999, // pills, tabs, chip buttons
  radiusInline: 8,   // inline tiles, small cards inside a grid
  radiusPanel:  10,  // panels, accordions, big articles
  radiusModal:  12,  // modals, drawers, overlays
} as const;

// Field Desk tokens. Same keys Field Desk used from BIGBOARD, mapped onto the
// dark Gibson palette so Field Desk sits next to Map, Scorecard and Resources.
// accentInk is the text color to use on a filled accent (sun) background.
export const FIELD = {
  paper:      GIBSON.ink,
  surface:    GIBSON.surface,
  surfaceSub: '#1E2346',
  surfaceHi:  GIBSON.surfaceHi,

  ink:        GIBSON.text,
  inkBody:    GIBSON.subtle,
  inkSubtle:  '#A9AECB',
  inkMuted:   GIBSON.muted,

  line:       GIBSON.line,
  lineHi:     GIBSON.lineHi,
  lineLight:  'rgba(255,255,255,0.05)',

  accent:     GIBSON.sun,
  accentAlt:  '#7FB4FF',
  accentHi:   '#FFE17A',
  accentBg:   'rgba(250,214,70,0.12)',
  accentInk:  GIBSON.ink,

  good:       GIBSON.good,
  goodAlt:    GIBSON.good,
  warn:       '#FFB547',
  warnAlt:    '#FF8A4C',
  bad:        GIBSON.behind,

  chipBg: {
    good: 'rgba(94,228,147,0.14)',
    warn: 'rgba(255,181,71,0.15)',
    bad:  'rgba(255,94,122,0.15)',
    mute: 'rgba(255,255,255,0.07)',
    acc:  'rgba(127,180,255,0.15)',
  },
  chipText: {
    good: '#7CF0AA',
    warn: '#FFC876',
    bad:  '#FF8FA3',
    mute: GIBSON.subtle,
    acc:  '#A8CBFF',
  },

  // Plot (Theodolite): IBM Plex Sans Condensed for words, Plex Mono for
  // numbers, hard edges. The Plot layout sets the --plot-* variables; anywhere
  // else these fall back to the Gibson faces.
  fontSans:    `var(--plot-sans, ${GIBSON.fontSans})`,
  fontDisplay: `var(--plot-sans, ${GIBSON.fontDisplay})`,
  fontMono:    `var(--plot-mono, ${GIBSON.fontMono})`,

  radius:       2,
  radiusCard:   0,
  radiusMini:   2,
  radiusDrawer: 0,

  shadowCard:   'none',
  shadowDrawer: '0 12px 48px rgba(0,0,0,0.55)',

  cardPad:      '16px 20px',
  contentMaxW:  1400,
} as const;
