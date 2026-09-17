/**
 * Theme tokens for ApexCharts, read from `_tokens.scss`'s custom properties at
 * runtime so charts follow the active theme (light/dark) instead of a
 * hardcoded palette. Every consumer should read `primary` from here rather
 * than a raw `--heraBlueColor` lookup — the raw token bypasses the
 * `body.dark-theme` overrides in `_tokens.scss` for anything computed from it
 * (which `--heraBlueColor` itself is not, but downstream literals were).
 */
export interface ChartColors {
  readonly primary: string;
  readonly positive: string;
  readonly negative: string;
  readonly info: string;
  readonly warning: string;
  readonly muted: string;
  readonly grid: string;
}

const CHART_FALLBACKS: ChartColors = {
  primary: '#3454d1',
  positive: '#00b69b',
  negative: '#ee368c',
  info: '#2db6f5',
  warning: '#f7931a',
  muted: '#a9a9c8',
  grid: '#edeff5',
};

/** Reads the current theme's chart palette; safe to call outside a browser. */
export function chartColors(): ChartColors {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') {
    return CHART_FALLBACKS;
  }
  const style = getComputedStyle(document.body);
  const read = (name: string, fallback: string): string => style.getPropertyValue(name).trim() || fallback;
  return {
    primary: read('--heraBlueColor', CHART_FALLBACKS.primary),
    positive: read('--appPositiveColor', CHART_FALLBACKS.positive),
    negative: read('--appNegativeColor', CHART_FALLBACKS.negative),
    info: CHART_FALLBACKS.info,
    warning: CHART_FALLBACKS.warning,
    muted: read('--appMutedTextColor', CHART_FALLBACKS.muted),
    grid: read('--appBorderColor', CHART_FALLBACKS.grid),
  };
}
