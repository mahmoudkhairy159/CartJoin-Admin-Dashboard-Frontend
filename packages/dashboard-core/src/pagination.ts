export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface Pagination {
  mode?: 'offset';
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
  from: number | null;
  to: number | null;
  next_cursor?: null;
  prev_cursor?: null;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
}

export type CursorToken = string | number;

export interface CursorPagination {
  mode: 'cursor';
  per_page: number;
  next_cursor: CursorToken | null;
  prev_cursor: CursorToken | null;
}

export interface CursorPaginated<T> {
  items: T[];
  pagination: CursorPagination;
}

type WireRecord = Record<string, unknown>;

export function offsetPageParams(page = 1, perPage = DEFAULT_PAGE_SIZE) {
  return {
    page: integer(page, 1) ?? 1,
    per_page: Math.min(integer(perPage, 1) ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

/** Normalizes list responses and leaves non-list payloads intact. */
export function normalizePaginationEnvelope(value: unknown): unknown {
  if (!isRecord(value)) return value;

  const page = normalizePage(value);
  if (page) return page;

  const nested = value['data'];
  if (!isRecord(nested)) return value;

  const nestedPage = normalizePage(nested);
  if (!nestedPage) return value;

  const { data: _data, ...sidecars } = value;
  return { ...sidecars, ...nestedPage };
}

function normalizePage(value: WireRecord): WireRecord | null {
  const items = Array.isArray(value['data']) ? value['data'] : value['items'];
  if (!Array.isArray(items)) return null;

  const blocks = [value['pagination'], value['meta'], value];
  for (const block of blocks) {
    if (!isRecord(block)) continue;
    const pagination = readPagination(block, items.length);
    if (pagination) {
      const {
        data: _data,
        items: _items,
        pagination: _pagination,
        meta: _meta,
        ...sidecars
      } = value;
      if (block === value) {
        for (const key of [
          'mode',
          'total',
          'per_page',
          'current_page',
          'last_page',
          'total_pages',
          'from',
          'to',
          'next_cursor',
          'prev_cursor',
          'previous_cursor',
        ]) {
          delete sidecars[key];
        }
      }
      return { ...sidecars, items, pagination };
    }
  }
  return null;
}

function readPagination(block: WireRecord, count: number): Pagination | CursorPagination | null {
  const total = integer(block['total'], 0);
  const currentPage = integer(block['current_page'], 1);
  const lastPage = integer(block['last_page'], 0) ?? integer(block['total_pages'], 0);
  const perPage = integer(block['per_page'], 1) ?? count;

  if (
    block['mode'] !== 'cursor' &&
    total !== undefined &&
    currentPage !== undefined &&
    lastPage !== undefined
  ) {
    return {
      ...(block['mode'] === 'offset'
        ? { mode: 'offset' as const, next_cursor: null, prev_cursor: null }
        : {}),
      total,
      per_page: perPage,
      current_page: currentPage,
      last_page: lastPage,
      from: integer(block['from'], 0) ?? null,
      to: integer(block['to'], 0) ?? null,
    };
  }

  const next = block['next_cursor'];
  const previous = 'prev_cursor' in block ? block['prev_cursor'] : block['previous_cursor'];
  if (
    (block['mode'] === 'cursor' ||
      ('next_cursor' in block && integer(block['per_page'], 1) !== undefined)) &&
    isCursor(next) &&
    (previous === undefined || isCursor(previous))
  ) {
    return {
      mode: 'cursor',
      per_page: perPage,
      next_cursor: next,
      prev_cursor: previous ?? null,
    };
  }
  return null;
}

function isCursor(value: unknown): value is CursorToken | null {
  return (
    value === null ||
    (typeof value === 'string' && value.length > 0) ||
    integer(value, 0) !== undefined
  );
}

function integer(value: unknown, minimum: number): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum
    ? value
    : undefined;
}

function isRecord(value: unknown): value is WireRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
