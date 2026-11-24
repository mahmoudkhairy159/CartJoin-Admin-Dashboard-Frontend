export function localDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function optionalIsoDate(value: string): string | null | undefined {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

export function parseTenantIds(value: string): number[] | null {
  const normalized = value
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0));
  const tokens = normalized ? normalized.split(/[\s,،]+/) : [];
  const ids = tokens.map(Number);
  if (
    tokens.some((token) => !/^\d+$/.test(token)) ||
    ids.some((id) => !Number.isSafeInteger(id) || id < 1)
  ) {
    return null;
  }
  return [...new Set(ids)].sort((left, right) => left - right);
}
