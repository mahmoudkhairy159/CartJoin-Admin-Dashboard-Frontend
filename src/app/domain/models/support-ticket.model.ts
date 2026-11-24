import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { SupportTicketTopic } from '@domain/enums/support-ticket-topic';
import { User } from '@domain/models/user.model';

/**
 * `Modules/SupportTicket/App/resources/Admin/SupportTicket/SupportTicketResource.php`.
 *
 * List and detail share **one** Resource (support-tickets.md Constraint 4), so
 * there is a single interface here — no `SupportTicketListItem` split. Every
 * `whenLoaded` key is satisfied on both endpoints (`indexWith()` / `showWith()`
 * both eager-load `tenant`, `creator`, `assigned`, `reviewedBy`).
 *
 * Deliberately absent: `messages`, `attachments` and `links`. The models,
 * tables and (for two of them) the eager-loads exist, but the Resource
 * serializes **no key** for any of them (Constraint 6) — so there is nothing to
 * type and no thread UI to build.
 */

/** `{ id, type: class_basename }` — the shape every non-`User` morph collapses to. */
interface SupportTicketActorStub {
  id: number | null;
  type: string | null;
  name?: string | null;
}

/**
 * The `User` branch of the union. It is the same `UserResource` the Users
 * feature renders, but the ticket controller does **not** eager-load
 * `tenant`/`created_by`/`updated_by` on it, so every key beyond `id`/`name` is
 * optional here rather than assumed present.
 */
export type SupportTicketUserCreator = Omit<Partial<User>, 'id' | 'name'> & {
  id: number;
  name: string;
};

/**
 * A `User` creator is serialized as a **full `UserResource`** (~19 keys,
 * including the customer's `email`, `phone` and login-security fields); any
 * other `creator_type` collapses to a two-key stub; an absent creator is
 * `null` (Constraint 5).
 *
 * Discriminate on the presence of `name` — a stub has only `id`/`type`. Never
 * assume `creator.name`, and never dump the object into the DOM.
 */
export type SupportTicketCreator = SupportTicketUserCreator | SupportTicketActorStub;

/** Narrows the `creator` union to the full user branch. */
export function isSupportTicketUserCreator(
  creator: SupportTicketCreator | null | undefined,
): creator is SupportTicketUserCreator {
  const name = (creator as Partial<SupportTicketUserCreator> | null | undefined)?.name;
  return typeof name === 'string' && name.trim().length > 0;
}

/**
 * `reviewed_by` is `{id, name}` with **no type**: the relation is a plain
 * `belongsTo(Admin::class)`, so a reviewer is always a platform admin
 * (Constraint 5). Assignees, by contrast, can be any morph.
 */
interface SupportTicketReviewer {
  id: number | null;
  name?: string | null;
  type?: string | null;
}

export interface SupportTicketAttachment {
  id: number;
  file_name: string;
  visibility: number;
}

export interface SupportTicketMessage {
  id: number;
  body: string;
  visibility: number;
  author?: { type: string; id: number; name?: string | null } | null;
  created_at: string | null;
  attachments?: SupportTicketAttachment[];
}

export interface SupportTicketHistoryEntry {
  id: number;
  type: string;
  type_code: number;
  details?: { from?: number; to?: number; reason?: string | null } | null;
  actor?: { type: string; id: number; name?: string | null } | null;
  created_at: string | null;
}

export interface SupportTicket {
  unread?: boolean;
  latest_message_id?: number | null;
  id: number;
  /** **Nullable** FK (migration `:17`). `null` means a platform-level ticket — Constraint 2. */
  tenant_id: number | null;
  /** Present on both endpoints (`tenant` is eager-loaded); translatable, follows the active locale. */
  tenant_name?: string | null;
  subject: string;
  description: string | null;
  /**
   * A **temporary signed S3 URL** appended by the model, or `null` when the
   * customer attached nothing or the link could not be generated (Constraint
   * 8). Read-only, never cached past the current screen session.
   */
  image_url: string | null;
  status: SupportTicketStatus | null;
  /** Server-localized fallback label; the generated enum + `status-chip` win. */
  status_label?: string | null;
  priority: SupportTicketPriority | null;
  priority_label?: string | null;
  response: string | null;
  creator?: SupportTicketCreator | null;
  assigned?: SupportTicketActorStub | null;
  reviewed_by?: SupportTicketReviewer | null;
  reviewed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  version?: number;
  order_id?: number | null;
  topic?: SupportTicketTopic;
  parent_ticket_id?: number | null;
  first_response_due_at?: string | null;
  first_responded_at?: string | null;
  resolution_due_at?: string | null;
  resolved_at?: string | null;
  closed_at?: string | null;
  escalated_at?: string | null;
  sla_overdue?: boolean;
  allowed_statuses?: SupportTicketStatus[];
  messages?: SupportTicketMessage[];
  attachments?: SupportTicketAttachment[];
  history?: SupportTicketHistoryEntry[];
}
