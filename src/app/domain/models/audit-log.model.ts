/**
 * `Modules/AuditLog/App/resources/AuditLogResource.php` — the complete field
 * set. The repository eager-loads `subject` and `causer`, but the resource
 * **never serializes them**: only the polymorphic type/id columns cross the
 * wire, so there is no embedded name to render anywhere on this surface.
 *
 * The table is a Spatie `activity_log` clone (`AuditLog extends
 * SpatieActivity`), which is why `log_name`, `event` and `description` are
 * **free strings** rather than backed enums — there is no enum in
 * `Modules/AuditLog/App/Enums` to generate from, and inventing a chip taxonomy
 * from sample data would break the first time a new logger is registered.
 */
export interface AuditLog {
  id: number;
  /**
   * Nullable in the migration (`foreignId('tenant_id')->nullable()`), so a
   * platform-level action carries no owning tenant. The admin controller
   * strips `tenant_id` from the filter payload, so this is a **display**
   * column only — never a filter param on this screen.
   */
  tenant_id: number | null;
  /** Spatie log channel — free string (`'audit'` today, not guaranteed). */
  log_name: string | null;
  /** `description` is `text NOT NULL` in the migration. */
  description: string;
  /** Free string; the service logs `$event` as the description too. */
  event: string | null;
  batch_uuid: string | null;
  /**
   * A raw PHP fully-qualified class name (`Modules\User\App\Models\User`).
   * **Never render it.** Reduce to a basename label through
   * `audit-log-display.util`, exactly as `actor-label.ts` does for the
   * polymorphic actors on Orders/Refunds.
   */
  subject_type: string | null;
  subject_id: number | null;
  /** Also a raw FQCN — same rule as {@link AuditLog.subject_type}. */
  causer_type: string | null;
  causer_id: number | null;
  /**
   * Redacted, untyped JSON (`auditlog.redacted_fields` is applied at write
   * time and the model casts to a `collection`). Its shape varies per event,
   * so it is rendered through the generic `app-json-viewer` and never a fixed
   * field list.
   */
  properties: unknown;
  created_at: string | null;
  updated_at: string | null;
}
