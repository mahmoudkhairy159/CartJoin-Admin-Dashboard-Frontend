import { I18nService } from '@core/i18n/i18n.service';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketTopicValues } from '@domain/enums/support-ticket-topic';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicket } from '@domain/models/support-ticket.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import {
  ASSIGNABLE_MORPH_ACTOR_KINDS,
  MORPH_ACTOR_CLASSES,
  MORPH_ACTOR_KINDS,
} from '@shared/utils/morph-actor';
import {
  supportTicketAssigneeLabel,
  supportTicketCreatorLabel,
  supportTicketPriorityLabels,
  supportTicketStatusLabels,
  supportTicketTopicLabel,
  supportTicketTenantLabel,
} from '../support-ticket-display.util';

export {
  supportTicketAssigneeLabel,
  supportTicketCreatorLabel,
  supportTicketPriorityLabels,
  supportTicketPriorityVariant,
  supportTicketStatusLabels,
  supportTicketStatusVariant,
  supportTicketTenantLabel,
} from '../support-ticket-display.util';

export interface SupportTicketColumnContext {
  i18n: I18nService;
  locale: string;
  tenantName: (id: number) => string | undefined;
}

/**
 * The queue's columns.
 *
 * Two contract details are visible here rather than in the template:
 *
 * - the owning-tenant column always renders **something** — `tenant_id` is
 *   nullable, and a platform-level ticket gets an explicit label rather than an
 *   empty cell (Constraint 2);
 * - `status` and `priority` are ordinary columns with **no sort key**. They are
 *   filterable but not sortable (Constraint 3), and the list page passes only
 *   `SUPPORT_TICKET_SORTABLE_COLUMNS` to the table's `sortableColumns`.
 */
export function supportTicketColumns(
  context: SupportTicketColumnContext,
): readonly DataTableColumn<SupportTicket>[] {
  const { i18n, locale, tenantName } = context;
  const dash = i18n.instant('supportTickets.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      key: 'tenant_name',
      header: i18n.instant('supportTickets.columns.tenant'),
      cell: (row) => supportTicketTenantLabel(row, i18n, tenantName),
    },
    {
      key: 'subject',
      header: i18n.instant('supportTickets.columns.subject'),
      cell: (row) => row.subject,
    },
    {
      key: 'creator',
      header: i18n.instant('supportTickets.columns.creator'),
      cell: (row) => supportTicketCreatorLabel(row.creator, i18n),
    },
    { key: 'status', header: i18n.instant('supportTickets.columns.status') },
    { key: 'priority', header: i18n.instant('supportTickets.columns.priority') },
    {
      key: 'topic',
      header: i18n.instant('supportTickets.workflow.topic'),
      cell: (row) => (row.topic ? supportTicketTopicLabel(row.topic, i18n) : dash),
    },
    {
      key: 'sla_overdue',
      header: i18n.instant('supportTickets.workflow.sla'),
      cell: (row) => (row.sla_overdue ? i18n.instant('supportTickets.workflow.overdue') : dash),
    },
    {
      key: 'assigned',
      header: i18n.instant('supportTickets.columns.assignee'),
      cell: (row) => supportTicketAssigneeLabel(row, i18n),
    },
    {
      key: 'created_at',
      header: i18n.instant('supportTickets.columns.createdAt'),
      cell: (row) =>
        row.created_at ? formatBackendUtcDateTime(row.created_at, locale, 'medium', dash) : dash,
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export interface SupportTicketFilterSources {
  tenant: EntitySelectSource;
}

/**
 * All ten whitelisted filters are implemented server-side, but only the ones
 * with an honest control are surfaced here.
 *
 * `creatorType`/`assignedType` send a **fully-qualified class name** while the
 * option label is the short kind — the asymmetry Constraint 3 warns about,
 * resolved through the single `MORPH_ACTOR_CLASSES` constant so no namespace
 * string is ever spelled in a template.
 *
 * `creatorId`, `assignedId` and `reviewedBy` are deliberately absent: each
 * would need a picker scoped to whichever morph the sibling select happens to
 * hold, and a bare numeric id box is not a filter an operator can use. They
 * remain reachable as relationship-scope keys.
 *
 * `dateRange` is likewise absent: the shared URL pipeline carries scalars, and
 * the backend silently ignores anything that is not a genuine two-element
 * array — the same decision every earlier feature made for range filters.
 */
export function supportTicketFilters(
  i18n: I18nService,
  sources: SupportTicketFilterSources,
): readonly FilterDefinition[] {
  const statusLabels = supportTicketStatusLabels(i18n);
  const priorityLabels = supportTicketPriorityLabels(i18n);
  const assignable: readonly string[] = ASSIGNABLE_MORPH_ACTOR_KINDS;

  return [
    {
      kind: 'entity',
      key: 'tenantId',
      // The copy carries Constraint 2: filtering by tenant cannot surface the
      // platform-level (null-tenant) tickets, so a filtered view is not a
      // partition of the unfiltered list.
      label: i18n.instant('supportTickets.filters.tenant'),
      placeholder: i18n.instant('supportTickets.filters.tenantHint'),
      source: sources.tenant,
    },
    {
      key: 'status',
      label: i18n.instant('supportTickets.filters.status'),
      options: Object.values(SupportTicketStatus).map((value) => ({
        label: statusLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'priority',
      label: i18n.instant('supportTickets.filters.priority'),
      options: Object.values(SupportTicketPriority).map((value) => ({
        label: priorityLabels[value] ?? String(value),
        value,
      })),
    },
    {
      key: 'topic',
      label: i18n.instant('supportTickets.workflow.topic'),
      options: SupportTicketTopicValues.map((value) => ({
        value,
        label: supportTicketTopicLabel(value, i18n),
      })),
    },
    {
      key: 'unassigned',
      label: i18n.instant('supportTickets.workflow.owner'),
      options: [{ value: 1, label: i18n.instant('supportTickets.workflow.unassigned') }],
    },
    {
      key: 'mine',
      label: i18n.instant('supportTickets.workflow.myQueue'),
      options: [{ value: 1, label: i18n.instant('supportTickets.workflow.assignedToMe') }],
    },
    {
      key: 'slaOverdue',
      label: i18n.instant('supportTickets.workflow.sla'),
      options: [{ value: 1, label: i18n.instant('supportTickets.workflow.overdue') }],
    },
    {
      key: 'unrouted',
      label: i18n.instant('supportTickets.workflow.routing'),
      options: [{ value: 1, label: i18n.instant('supportTickets.workflow.unrouted') }],
    },
    {
      key: 'creatorType',
      label: i18n.instant('supportTickets.filters.creatorType'),
      options: MORPH_ACTOR_KINDS.map((kind) => ({
        label: i18n.instant(`supportTickets.actors.${kind}`),
        value: MORPH_ACTOR_CLASSES[kind],
      })),
    },
    {
      key: 'assignedType',
      label: i18n.instant('supportTickets.filters.assignedType'),
      // A customer is a creator, never an assignee — the migration's own
      // comment names the three assignable morphs.
      options: MORPH_ACTOR_KINDS.filter((kind) => assignable.includes(kind)).map((kind) => ({
        label: i18n.instant(`supportTickets.actors.${kind}`),
        value: MORPH_ACTOR_CLASSES[kind],
      })),
    },
  ];
}
