import { I18nService } from '@core/i18n/i18n.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';

/** Fields a role label may read — nested admin payloads always include `name` now. */
export type VendorRoleLabelSource = Pick<VendorRoleListItem, 'id' | 'permission_type' | 'name'>;

/**
 * Prefer the localized `name` from the API. Fall back to id + permission type only when
 * an incomplete fixture or legacy payload omits the name.
 */
export function vendorRoleLabel(role: VendorRoleLabelSource, i18n: I18nService): string {
  const name = role.name?.trim();
  if (name) {
    return name;
  }

  return i18n.instant('vendorAdmins.role.label', {
    id: role.id,
    permissionType: vendorRolePermissionLabel(role.permission_type, i18n),
  });
}

export function vendorRolePermissionLabel(
  permissionType: VendorRolePermissionType,
  i18n: I18nService,
): string {
  return i18n.instant(
    permissionType === VendorRolePermissionType.ALL
      ? 'vendorAdmins.role.permissionType.ALL'
      : 'vendorAdmins.role.permissionType.CUSTOM',
  );
}

/** Role rows as `entity-select` options, labelled by localized name. */
export function vendorRoleOptions(
  roles: readonly VendorRoleLabelSource[],
  i18n: I18nService,
): DropdownOption[] {
  return roles.map((role) => ({ id: role.id, name: vendorRoleLabel(role, i18n) }));
}
