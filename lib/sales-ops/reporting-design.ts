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
