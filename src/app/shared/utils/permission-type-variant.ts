import { RolePermissionType } from '@domain/enums/role-permission-type';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';

/**
 * Chip tone for a role's `permission_type`.
 *
 * **Why this lives in `shared/` rather than in each roles feature.** There are
 * three separately generated enums for the same concept — `RolePermissionType`
 * (Admin), `TenantRolePermissionType` (Tenant), `VendorRolePermissionType`
 * (Vendor) — and all three are *value-identical* (`ALL: 1`, `CUSTOM: 2`, both
 * int-backed). Three copies of the same two-case switch would be three places
 * to drift. The generated `RolePermissionType` const is imported as the single
 * source of the numbers (CLAUDE.md hard rule 7 — never hand-write an enum
 * value); the parameter is widened to `number | null` so the tenant and vendor
 * unions pass without a cast.
 *
 * **Tones.** `ALL` → `info` (sky) and `CUSTOM` → `neutral` (cobalt). Without an
 * explicit variant the chip's `0|1` heuristic renders `ALL` (value `1`) as
 * *success green*, which reads as "healthy" for the one role that holds every
 * permission — actively misleading. `info` is a label, not a risk alert, so the
 * house `caution` tone (reserved for money-in-motion) is deliberately not used;
 * sky vs cobalt keeps the pair readable in both themes without implying
 * polarity.
 */
export function permissionTypeVariant(
  permissionType: number | null | undefined,
): StatusChipVariant {
  return permissionType === RolePermissionType.ALL ? 'info' : 'neutral';
}
