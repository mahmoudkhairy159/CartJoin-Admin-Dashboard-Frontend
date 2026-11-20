/**
 * Status chips map every value to one of five semantic tones (DESIGN.md §2):
 * success · warning · danger · info · neutral. Unmapped values are neutral —
 * never a rotating categorical hue — so colour always carries meaning.
 */
export type ChipTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export type EnumDefinition = Readonly<Record<string, string | number>>;
export type ChipLabels = Readonly<Record<string | number, string>>;

const definitions = new WeakMap<ChipLabels, EnumDefinition>();

/** Keep the generated enum identity alongside translated labels, without changing their public shape. */
export function withEnumColors<T extends ChipLabels>(definition: EnumDefinition, labels: T): T {
  definitions.set(labels, definition);
  return labels;
}

export function semanticTone(name: string): ChipTone | undefined {
  const key = name.toLowerCase().replace(/[ -]/g, '_');
  if (
    /^(failed|failure|cancelled|canceled|rejected|disputed|blocked|error|declined|voided|suspended|banned|lost|damaged|overdue|out_of_stock)$/.test(
      key,
    )
  )
    return 'danger';
  if (
    /^(pending|awaiting.*|under_review|queued|on_hold|unpaid|partially.*|low_stock|requested|review|in_review)$/.test(
      key,
    )
  )
    return 'warning';
  if (
    /^(success|successful|succeeded|paid|active|enabled|delivered|completed|approved|verified|published|ready|resolved|settled|captured|received|returned)$/.test(
      key,
    )
  )
    return 'success';
  if (
    /^(processing|shipped|in_transit|out_for_delivery|scheduled|refunded|open|in_progress|picked_up|dispatched|sent)$/.test(
      key,
    )
  )
    return 'info';
  if (/^(draft|disabled|inactive|archived|expired|none|unknown|closed)$/.test(key))
    return 'neutral';
  return undefined;
}

/** Tone per enum value: the semantic tone of its key, else neutral. */
export function enumTones(definition: EnumDefinition): Readonly<Record<string, ChipTone>> {
  const result: Record<string, ChipTone> = {};
  for (const [name, value] of Object.entries(definition)) {
    result[String(value)] = semanticTone(name) ?? 'neutral';
  }
  return result;
}

const variantTones: Record<string, ChipTone> = {
  success: 'success',
  danger: 'danger',
  warning: 'warning',
  caution: 'warning',
  info: 'info',
  progress: 'info',
  muted: 'neutral',
  neutral: 'neutral',
};

export function chipTone(
  value: string | number,
  labels: ChipLabels,
  variant: string | null,
): ChipTone {
  const definition = definitions.get(labels);
  if (definition) return enumTones(definition)[String(value)] ?? 'neutral';
  // Boolean flags are not backed enums. Their inverted meanings remain explicit at the caller.
  if (variant) return variantTones[variant] ?? 'neutral';
  return semanticTone(String(value)) ?? (value === 1 ? 'success' : 'neutral');
}
