import { QueryParamValue } from '@core/api/query-params.util';
import { rangeQueryParams } from '@shared/utils/list-query';
import {
  SUPPORT_TICKET_PAGE_SIZE,
  SUPPORT_TICKET_SORTABLE_COLUMNS,
  SupportTicketListQuery,
} from '../models/support-ticket-filters.model';

/**
 * The params `GET /support-tickets` actually reads: paging, the base `search`,
 * the ten whitelisted filters, and a sort **only when the field is one the
 * backend accepts**.
 *
 * Dropping an unsupported `sortBy` is deliberate rather than cosmetic. The
 * backend does not reject it — it silently falls back to `created_at DESC`
 * (`BaseController.php:113-122`), so sending `sortBy=priority` would leave the
 * URL and the table header claiming a sort the server never applied. Nothing
 * outside {@link SUPPORT_TICKET_SORTABLE_COLUMNS} leaves this function.
 *
 * `dateRange` goes out as a real two-element query array (`dateRange[0]` /
 * `dateRange[1]`); a comma-joined scalar fails the filter's
 * `is_array(...) && count(...) === 2` guard and is silently ignored.
 *
 * `creatorType`/`assignedType` are already fully-qualified class names by the
 * time they reach here — the filter spec's `morphActorClassQueryValue` is the
 * only thing that can produce one.
 */
export function supportTicketListParams(
  query: SupportTicketListQuery,
): Record<string, QueryParamValue> {
  const sortable: readonly string[] = SUPPORT_TICKET_SORTABLE_COLUMNS;
  const sort = query.sort && sortable.includes(query.sort.field) ? query.sort : undefined;

  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? SUPPORT_TICKET_PAGE_SIZE,
    search: query.search,
    status: query.status,
    priority: query.priority,
    topic: query.topic,
    orderId: query.orderId,
    unassigned: query.unassigned,
    slaOverdue: query.slaOverdue,
    unrouted: query.unrouted,
    tenantId: query.tenantId,
    creatorType: query.creatorType,
    creatorId: query.creatorId,
    assignedType: query.assignedType,
    assignedId: query.assignedId,
    reviewedBy: query.reviewedBy,
    ...rangeQueryParams('dateRange', query.dateRange),
    sortBy: sort?.field,
    sortDirection: sort?.direction,
  };
}

/**
 * The export re-sends the list's active filters.
 *
 * `handleExport()` uses `exportFilters(request())`, whose base implementation
 * is `$request->all()` and which this controller does not override
 * (Constraint 11) — the server remembers nothing, so anything omitted here
 * silently *widens* the export beyond what the operator is looking at.
 *
 * Paging is dropped (the export streams up to its own 1000-row chunk size, not
 * the visible page) and so is the sort, which the exporter's own query owns.
 */
export function supportTicketExportParams(
  query: SupportTicketListQuery,
): Record<string, QueryParamValue> {
  const {
    page: _page,
    per_page: _perPage,
    sortBy: _sortBy,
    sortDirection: _sortDirection,
    ...filters
  } = supportTicketListParams(query) as Record<string, QueryParamValue>;

  return filters;
}
