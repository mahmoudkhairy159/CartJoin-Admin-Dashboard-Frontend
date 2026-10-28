import { I18nService } from '@core/i18n/i18n.service';
import { SearchQueryLog } from '@domain/models/search-query-log.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { TenantLookup } from '@shared/utils/tenant-lookup';

/** One decoded `filters_json` entry, flattened for chip rendering. */
export interface SearchFilterChip {
  key: string;
  label: string;
  value: string;
}

/** One row of the client-side, page-scoped "top queries" summary. */
export interface TopQueryRow {
  query: string;
  occurrences: number;
  zeroResults: number;
}

export function searchQueryLogColumns(
  i18n: I18nService,
  locale: string,
  tenantLookup: TenantLookup,
): readonly DataTableColumn<SearchQueryLog>[] {
  const dash = i18n.instant('searchQueryLog.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'created_at',
      header: i18n.instant('searchQueryLog.columns.searchedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    {
      key: 'query',
      header: i18n.instant('searchQueryLog.columns.query'),
      // Raw shopper input. The cell template renders it inside
      // `<bdi dir="auto">` with plain interpolation — never `innerHTML`.
      cell: (row) => row.query,
    },
    {
      key: 'result_count',
      header: i18n.instant('searchQueryLog.columns.resultCount'),
      align: 'end',
      cell: (row) => row.result_count,
    },
    {
      key: 'filters',
      header: i18n.instant('searchQueryLog.columns.filters'),
    },
    {
      // `SearchQueryLogResource` embeds no tenant object, so the cached
      // session-wide dropdown lookup is the only name source.
      reference: (row) => ({ type: 'tenant' as const, id: row.tenant_id }),
      key: 'tenant_name',
      header: i18n.instant('searchQueryLog.columns.tenant'),
      cell: (row) => tenantLookup.nameFor(row.tenant_id) ?? `#${row.tenant_id}`,
    },
  ];
}

/**
 * The tenant picker is the only filter the bar renders.
 *
 * `zeroResultsOnly` is the operational core of this screen — it is the view a
 * merchandiser actually works from — so it sits on the toolbar as a one-click
 * toggle rather than buried in the popover (the same treatment the payout
 * reconciliation presets get). `dateRange` rides here as a text pair.
 */
export function searchQueryLogFilters(
  i18n: I18nService,
  sources: { tenant: EntitySelectSource },
): readonly FilterDefinition[] {
  return [
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('searchQueryLog.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('searchQueryLog.filters.dateRange'),
      placeholder: i18n.instant('searchQueryLog.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

/**
 * Flattens the decoded `filters_json` into display chips.
 *
 * The column is a free-form JSON blob written by the storefront search, so the
 * only safe reading is a tolerant one: a plain object becomes one chip per
 * key, an array becomes positional chips, and a bare scalar becomes a single
 * chip. Nested values are JSON-serialized rather than dropped. Nothing here
 * assumes a schema, and nothing throws on an unexpected shape.
 */
export function searchFilterChips(
  i18n: I18nService,
  filters: unknown,
): readonly SearchFilterChip[] {
  if (filters === null || filters === undefined || filters === '') {
    return [];
  }

  if (Array.isArray(filters)) {
    return filters.map((value, index) => ({
      key: String(index),
      label: `#${index + 1}`,
      value: stringifyChipValue(value),
    }));
  }

  if (typeof filters === 'object') {
    return Object.entries(filters as Record<string, unknown>).map(([key, value]) => ({
      key,
      label: humanizeKey(key),
      value: stringifyChipValue(value),
    }));
  }

  return [
    {
      key: 'value',
      label: i18n.instant('searchQueryLog.filterChips.value'),
      value: String(filters),
    },
  ];
}

/**
 * "Top queries **on this page**" — computed entirely in the browser from the
 * rows currently rendered.
 *
 * The API exposes no aggregate endpoint of any kind (the Search module has one
 * admin route), so a platform-wide ranking cannot be built. Everything about
 * this summary's copy says "this page" for exactly that reason: it is a
 * reading aid over the visible rows, never a statistic.
 *
 * Grouping is case-insensitive on the trimmed query so `Shoes` and `shoes`
 * count once; the displayed label is the first spelling encountered, because
 * normalizing shopper input for display would misrepresent it.
 */
export function topQueriesOnPage(
  rows: readonly SearchQueryLog[],
  limit: number,
): readonly TopQueryRow[] {
  const buckets = new Map<string, TopQueryRow>();

  rows.forEach((row) => {
    const display = row.query?.trim() ?? '';
    if (!display) {
      return;
    }

    const key = display.toLocaleLowerCase();
    const bucket = buckets.get(key) ?? { query: display, occurrences: 0, zeroResults: 0 };
    bucket.occurrences += 1;
    if (row.result_count === 0) {
      bucket.zeroResults += 1;
    }
    buckets.set(key, bucket);
  });

  return [...buckets.values()]
    .sort((left, right) => right.occurrences - left.occurrences)
    .slice(0, limit);
}

function stringifyChipValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      // A circular payload must not break a table cell.
      return '—';
    }
  }
  return String(value);
}

function humanizeKey(key: string): string {
  return key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}
