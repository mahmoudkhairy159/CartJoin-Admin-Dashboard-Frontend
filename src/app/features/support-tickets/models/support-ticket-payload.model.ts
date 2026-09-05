import { SupportTicketPriority } from '@domain/enums/support-ticket-priority';
import { SupportTicketStatus } from '@domain/enums/support-ticket-status';
import { MorphActorClass } from '@shared/utils/morph-actor';

/**
 * The **only** write on this surface — `PUT /support-tickets/{id}`.
 *
 * Exactly the six keys `UpdateSupportTicketRequest::rules()` accepts
 * (`:19-26`). Everything else the model marks `$fillable` — `tenant_id`,
 * `description`, `image`, `creator_*`, `reviewed_by`, `reviewed_at` — is
 * stripped by `$request->validated()` and must never be sent.
 *
 * Note the rule asymmetry: `subject`/`response`/`status`/`priority` are
 * `sometimes` (omit the key to leave the field alone) while
 * `assigned_id`/`assigned_type` are `nullable` (send `null` to clear the
 * assignee). Only the `nullable` pair can be cleared — `response` can be
 * overwritten but never retracted.
 *
 * Sent as **JSON, never `FormData`** (Constraint 9): the repository would
 * happily upload an unvalidated `image` file, but PHP populates no `$_FILES`
 * for a `PUT` body and there is no `POST /support-tickets/{id}` route to
 * `_method`-spoof against — a spoofed `POST` is a 405.
 */
export interface SupportTicketUpdatePayload {
  subject?: string;
  response?: string;
  status?: SupportTicketStatus;
  priority?: SupportTicketPriority;
  assigned_id?: number | null;
  assigned_type?: MorphActorClass | null;
}

/** What the inline moderation form holds. `subject` is intentionally absent. */
export interface SupportTicketModerationFormValue {
  response: string;
  status: SupportTicketStatus | null;
  priority: SupportTicketPriority | null;
  assigned_id: number | null;
  assigned_type: MorphActorClass | null;
}

/**
 * Builds the smallest honest payload for the form's current value.
 *
 * `subject` is never included. The backend accepts it, but a platform operator
 * silently rewriting the customer's own wording — with no audit trail beyond
 * `updated_at` — is an integrity risk the feature doc explicitly recommends
 * against, so the control is not built and the key is not sent (Known
 * Limitations).
 *
 * `response` is omitted when blank rather than sent as `''`: the rule is
 * `sometimes|string`, not `nullable`, so an empty string is a *value*, not a
 * clear — and sending it would stamp `reviewed_by`/`reviewed_at` for no reason.
 *
 * The assignee pair is always sent, including as an explicit `null` pair, since
 * `nullable` is the only way this contract can clear an assignee.
 */
export function toSupportTicketUpdatePayload(
  value: SupportTicketModerationFormValue,
): SupportTicketUpdatePayload {
  const payload: SupportTicketUpdatePayload = {};

  const response = value.response.trim();
  if (response) {
    payload.response = response;
  }

  if (value.status !== null) {
    payload.status = value.status;
  }

  if (value.priority !== null) {
    payload.priority = value.priority;
  }

  // A type with no id (or an id with no type) would persist half a morph and
  // break the next `show`, so the pair is normalized to all-or-nothing.
  const paired = value.assigned_type !== null && value.assigned_id !== null;
  payload.assigned_type = paired ? value.assigned_type : null;
  payload.assigned_id = paired ? value.assigned_id : null;

  return payload;
}
