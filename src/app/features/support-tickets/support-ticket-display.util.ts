import { withEnumColors } from '@shared/components/status-chip/enum-chip-colors';
import { I18nService } from '@core/i18n/i18n.service';
import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';
import {
  SupportTicket,
  SupportTicketCreator,
  isSupportTicketUserCreator,
} from '@domain/models/support-ticket.model';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { MorphActorKind, morphActorKind } from '@shared/utils/morph-actor';

/**
 * Chip labels built from the **generated** int-backed enums.
 *
 * `status_label`/`priority_label` on the wire *are* genuinely localized here —
 * both `label()` methods resolve real translation keys against
 * `Accept-Language` — but colour and wording stay under frontend control, so
 * the generated enum plus these maps are authoritative and the `_label` fields
 * are a fallback only.
 */
export function supportTicketStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(SupportTicketStatus, {
    [SupportTicketStatus.SUBMITTED]: i18n.instant('supportTickets.status.submitted'),
    [SupportTicketStatus.REVIEWING]: i18n.instant('supportTickets.status.reviewing'),
    [SupportTicketStatus.RESOLVED]: i18n.instant('supportTickets.status.resolved'),
    [SupportTicketStatus.REJECTED]: i18n.instant('supportTickets.status.rejected'),
    [SupportTicketStatus.WAITING_ON_CUSTOMER]: i18n.instant('supportTickets.workflow.waiting'),
    [SupportTicketStatus.CLOSED]: i18n.instant('supportTickets.workflow.closed'),
  });
}

export function supportTicketPriorityLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return withEnumColors(SupportTicketPriority, {
    [SupportTicketPriority.LOW]: i18n.instant('supportTickets.priority.low'),
    [SupportTicketPriority.NORMAL]: i18n.instant('supportTickets.priority.normal'),
    [SupportTicketPriority.HIGH]: i18n.instant('supportTickets.priority.high'),
    [SupportTicketPriority.URGENT]: i18n.instant('supportTickets.priority.urgent'),
  });
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function supportTicketStatusVariant(
  status: SupportTicketStatus | null | undefined,
): StatusChipVariant {
  switch (status) {
    case SupportTicketStatus.SUBMITTED:
      return 'warning';
    case SupportTicketStatus.REVIEWING:
      return 'warning';
    case SupportTicketStatus.RESOLVED:
    case SupportTicketStatus.CLOSED:
      return 'success';
    case SupportTicketStatus.REJECTED:
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Status tones express positive, negative, attention or neutral meaning. */
export function supportTicketPriorityVariant(
  priority: SupportTicketPriority | null | undefined,
): StatusChipVariant {
  switch (priority) {
    case SupportTicketPriority.LOW:
      return 'muted';
    case SupportTicketPriority.NORMAL:
      return 'neutral';
    case SupportTicketPriority.HIGH:
      return 'warning';
    case SupportTicketPriority.URGENT:
      return 'danger';
    default:
      return 'neutral';
  }
}

/**
 * Label for the `creator` union without ever assuming `creator.name` and
 * without ever echoing a raw class name (Constraint 5).
 *
 * Three branches, matching the three shapes the Resource can emit:
 * a full `UserResource` (use the customer's name), a `{id, type}` stub (a
 * translated kind plus the id), and `null`.
 */
export function supportTicketCreatorLabel(
  creator: SupportTicketCreator | null | undefined,
  i18n: I18nService,
): string {
  if (!creator) {
    return i18n.instant('supportTickets.creator.none');
  }

  if (isSupportTicketUserCreator(creator)) {
    return creator.name;
  }

  const kind = morphActorKind(creator.type);
  const kindLabel = kind
    ? i18n.instant(`supportTickets.actors.${kind}`)
    : i18n.instant('supportTickets.actors.unknown');

  return creator.id ? `${kindLabel} #${creator.id}` : kindLabel;
}

/** The morph kind of a creator, for an `app-entity-link` destination. */
export function supportTicketCreatorKind(
  creator: SupportTicketCreator | null | undefined,
): MorphActorKind | null {
  if (!creator) {
    return null;
  }
  return isSupportTicketUserCreator(creator) ? 'user' : morphActorKind(creator.type);
}

/** The creator's id, whichever branch of the union it came from. */
export function supportTicketCreatorId(
  creator: SupportTicketCreator | null | undefined,
): number | null {
  return creator?.id ?? null;
}

/**
 * `assigned` is always the `{id, type}` stub. An unrecognised morph is
 * possible in the data — nothing validates the column (Constraint 7) — and is
 * rendered as a neutral "unknown" rather than as the stored class name.
 */
export function supportTicketAssigneeLabel(ticket: SupportTicket, i18n: I18nService): string {
  const assigned = ticket.assigned;
  if (!assigned || assigned.id === null || assigned.id === undefined) {
    return i18n.instant('supportTickets.assignee.unassigned');
  }

  const kind = morphActorKind(assigned.type);
  const kindLabel = kind
    ? i18n.instant(`supportTickets.actors.${kind}`)
    : i18n.instant('supportTickets.actors.unknown');

  return `${kindLabel} #${assigned.id}`;
}

/**
 * The owning-tenant cell. `tenant_id` is **nullable**, so a missing tenant is a
 * real, meaningful state — a platform-level ticket — and gets an explicit
 * label, never an empty cell (Constraint 2).
 */
export function supportTicketTenantLabel(
  ticket: SupportTicket,
  i18n: I18nService,
  tenantName: (id: number) => string | undefined,
): string {
  if (ticket.tenant_id === null || ticket.tenant_id === undefined) {
    return i18n.instant('supportTickets.tenant.platform');
  }

  return ticket.tenant_name?.trim() || tenantName(ticket.tenant_id) || `#${ticket.tenant_id}`;
}
export function supportTicketTopicLabel(topic: SupportTicketTopic, i18n: I18nService): string {
  const label = Object.keys(SupportTicketTopic)
    .find((key) => SupportTicketTopic[key as keyof typeof SupportTicketTopic] === topic)
    ?.toLowerCase();
  return i18n.instant(`supportTickets.workflow.topics.${label ?? 'general'}`);
}
