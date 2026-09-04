import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Invoice/config/acl.php` — two keys, and unusually **both** are
 * reachable on the admin guard, gating different controllers:
 *
 * - `invoices.show` → `Admin\InvoiceController::{index,show}`
 * - `invoices.export` → `Admin\InvoiceSequenceController::integrity`
 *
 * `invoices.export` is therefore **not** an export button here: the admin
 * guard has no `/export` route at all (export is tenant-only). The key is
 * reused as the gate on the numbering-integrity diagnostics report, which is
 * why it is named `sequenceIntegrity` rather than `export` — naming it after
 * the ACL key would imply a download this surface cannot perform.
 *
 * The feature does not use `createCrudRoutes`: there is no create, update,
 * destroy, cancel, PDF or toggle route on this guard (the controller docblock
 * is explicit that no admin surface issues or cancels an invoice).
 */
export const INVOICE_PERMISSIONS = {
  show: 'invoices.show',
  sequenceIntegrity: 'invoices.export',
} as const satisfies Record<string, PermissionKey>;
