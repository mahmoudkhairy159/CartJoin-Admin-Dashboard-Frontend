import {
  SupportTicketPriority,
  SupportTicketPriorityValues,
} from '@domain/enums/support-ticket-priority';
import {
  SupportTicketStatus,
  SupportTicketStatusValues,
} from '@domain/enums/support-ticket-status';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
  twoElementRangeQueryValue,
} from '@shared/utils/list-query';
import { MorphActorClass, morphActorClassQueryValue } from '@shared/utils/morph-actor';
import { SupportTicketTopic, SupportTicketTopicValues } from '@domain/enums/support-ticket-topic';

/**
 * The ten keys `SupportTicketController::indexFilters()` whitelists
 * (`:52-66`) — and, unusually, **all ten are actually implemented** in
 * `SupportTicketFilter` (`:11-66`). The whitelisted-but-unimplemented trap from
 * `vendor-documents.md` does not occur on this surface
 * (support-tickets.md Constraint 3).
 *
 * Three usage details the shapes below encode:
 *
 * - `creatorType` / `assignedType` compare against the **raw stored morph
 *   string**, i.e. a fully-qualified PHP class name — not the `class_basename`
 *   the Resource returns. The single mapping lives in
 *   `@shared/utils/morph-actor`; nothing here re-spells a namespace.
 * - `dateRange` must be a genuine **two-element array** or the filter method
 *   silently ignores it (`:59-66`).
 * - `status`/`priority` are **int**-backed, so a URL's string form is coerced
 *   before the membership test (`intEnumQueryValue`).
 *
 * `tenantId` cannot express "no tenant": `SupportTicketFilter::tenantId()` is a
 * plain `where('tenant_id', $id)` with no null handling, and `tenant_id` is
 * nullable — so a tenant-filtered view is **not** a partition of the unfiltered
 * list (Constraint 2). The filter bar says so; there is no fake "Platform"
 * option, because the backend cannot serve one.
 */
export interface SupportTicketFilters {
  topic: SupportTicketTopic;
  orderId: number;
  unassigned: 1;
  mine: 1;
  slaOverdue: 1;
  unrouted: 1;
  status: SupportTicketStatus;
  priority: SupportTicketPriority;
  tenantId: number;
  creatorType: MorphActorClass;
  creatorId: number;
  assignedType: MorphActorClass;
  assignedId: number;
  reviewedBy: number;
  dateRange: readonly [string, string];
}

export const SUPPORT_TICKET_FILTER_SPEC: FilterSpec<SupportTicketFilters> = {
  topic: intEnumQueryValue(SupportTicketTopicValues),
  orderId: positiveIntegerQueryValue,
  unassigned: intEnumQueryValue([1] as const),
  mine: intEnumQueryValue([1] as const),
  slaOverdue: intEnumQueryValue([1] as const),
  unrouted: intEnumQueryValue([1] as const),
  status: intEnumQueryValue(SupportTicketStatusValues),
  priority: intEnumQueryValue(SupportTicketPriorityValues),
  tenantId: positiveIntegerQueryValue,
  creatorType: morphActorClassQueryValue,
  creatorId: positiveIntegerQueryValue,
  assignedType: morphActorClassQueryValue,
  assignedId: positiveIntegerQueryValue,
  reviewedBy: positiveIntegerQueryValue,
  dateRange: twoElementRangeQueryValue,
};

export type SupportTicketListQuery = ListQuery<SupportTicketFilters>;

/**
 * **Narrower than the filters.** `indexSortableColumns()` is not overridden, so
 * `BaseController` accepts only these three (`:78-81`); anything else silently
 * falls back to `created_at DESC`.
 *
 * `status` and `priority` are filterable but **not** sortable — the single most
 * requested sort on a ticket queue is the one the backend refuses
 * (Constraint 3). Do not render a sort affordance on either column.
 */
export const SUPPORT_TICKET_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

/** `BaseController.php:176` — `per_page` defaults to **10** on this surface. */
export const SUPPORT_TICKET_PAGE_SIZE = 10;
export const SUPPORT_TICKET_PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50];
