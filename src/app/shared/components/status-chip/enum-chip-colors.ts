export type ChipHue = 'green' | 'rose' | 'amber' | 'grey' | 'blue' | 'teal' | 'violet' | 'clay';
export type EnumDefinition = Readonly<Record<string, string | number>>;
export type ChipLabels = Readonly<Record<string | number, string>>;

const definitions = new WeakMap<ChipLabels, EnumDefinition>();
const hues: readonly ChipHue[] = [
  'blue',
  'teal',
  'violet',
  'clay',
  'amber',
  'green',
  'rose',
  'grey',
];
const tokens: Record<ChipHue, string> = {
  green: '--appEnumGreen',
  rose: '--appEnumRose',
  amber: '--appEnumAmber',
  grey: '--appEnumGrey',
  blue: '--appEnumBlue',
  teal: '--appEnumTeal',
  violet: '--appEnumViolet',
  clay: '--appEnumClay',
};

/** Keep the generated enum identity alongside translated labels, without changing their public shape. */
export function withEnumColors<T extends ChipLabels>(definition: EnumDefinition, labels: T): T {
  definitions.set(labels, definition);
  return labels;
}

function semanticHue(name: string): ChipHue | undefined {
  const key = name.toLowerCase().replace(/[ -]/g, '_');
  if (/^(draft|disabled|inactive|archived|expired|none|unknown)$/.test(key)) return 'grey';
  if (
    /^(failed|failure|cancelled|canceled|rejected|disputed|blocked|error|declined|voided)$/.test(
      key,
    )
  )
    return 'rose';
  if (/^(pending|awaiting.*|under_review|queued|processing|on_hold|unpaid)$/.test(key))
    return 'amber';
  if (
    /^(success|successful|succeeded|paid|active|enabled|delivered|completed|approved|verified|published|ready|resolved)$/.test(
      key,
    )
  )
    return 'green';
  return undefined;
}

/** Semantic hues first; categorical values use the unused hues in stable enum-key order.
 * Larger enums and repeated semantic roles receive distinct shades of the same muted hue.
 * Neither the translated label nor the current subset of API rows affects the assignment.
 */
export function enumColors(definition: EnumDefinition): Readonly<Record<string, string>> {
  const entries = Object.entries(definition).sort(([a], [b]) => a.localeCompare(b, 'en'));
  const uses = new Map<ChipHue, number>();
  const result: Record<string, string> = {};
  const assign = (value: string | number, hue: ChipHue) => {
    const count = uses.get(hue) ?? 0;
    uses.set(hue, count + 1);
    const color = `var(${tokens[hue]})`;
    result[String(value)] =
      count === 0
        ? color
        : `color-mix(in srgb, ${color} ${(100 / (1 + count * 0.18)).toFixed(3)}%, var(--appHeadingColor))`;
  };
  for (const [name, value] of entries) {
    const hue = semanticHue(name);
    if (hue) assign(value, hue);
  }
  for (const [, value] of entries) {
    if (result[String(value)]) continue;
    const hue =
      hues.find((candidate) => !uses.has(candidate)) ??
      hues.reduce((a, b) => ((uses.get(a) ?? 0) <= (uses.get(b) ?? 0) ? a : b));
    assign(value, hue);
  }
  return result;
}

export function chipColor(
  value: string | number,
  labels: ChipLabels,
  variant: string | null,
): string {
  const definition = definitions.get(labels);
  if (definition) return enumColors(definition)[String(value)] ?? 'var(--appEnumGrey)';
  // Boolean flags are not backed enums. Their inverted meanings remain explicit at the caller.
  const explicit: Record<string, ChipHue> = {
    success: 'green',
    danger: 'rose',
    warning: 'amber',
    caution: 'clay',
    info: 'blue',
    progress: 'teal',
    muted: 'grey',
    neutral: 'grey',
  };
  const keys = Object.keys(labels);
  if (keys.length > 1 && !keys.every((key) => key === '0' || key === '1')) {
    return (
      enumColors(Object.fromEntries(keys.map((key) => [key, key])))[String(value)] ??
      'var(--appEnumGrey)'
    );
  }
  const hue = variant
    ? explicit[variant]
    : (semanticHue(String(value)) ?? (value === 1 ? 'green' : 'grey'));
  return `var(${tokens[hue ?? 'grey']})`;
}
