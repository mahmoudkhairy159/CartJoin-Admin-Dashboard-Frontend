import { I18nService } from '@core/i18n/i18n.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { vendorRoleLabel, vendorRoleOptions, vendorRolePermissionLabel } from './vendor-role-label';

/** Echoes the key and appends the params, so both halves are observable. */
const i18n = {
  instant: (key: string, params?: Record<string, unknown>) =>
    params ? `${key}(${JSON.stringify(params)})` : key,
} as unknown as I18nService;

describe('vendorRoleLabel', () => {
  it('prefers the localized name from the API', () => {
    expect(
      vendorRoleLabel(
        { id: 4, name: 'Operations Staff', permission_type: VendorRolePermissionType.CUSTOM },
        i18n,
      ),
    ).toBe('Operations Staff');
  });

  it('falls back to id and access level when name is missing', () => {
    expect(
      vendorRoleLabel(
        { id: 4, name: '', permission_type: VendorRolePermissionType.CUSTOM },
        i18n,
      ),
    ).toBe(
      'vendorAdmins.role.label({"id":4,"permissionType":"vendorAdmins.role.permissionType.CUSTOM"})',
    );
  });

  it('distinguishes the two permission types from the generated enum, never a literal', () => {
    expect(vendorRolePermissionLabel(VendorRolePermissionType.ALL, i18n)).toBe(
      'vendorAdmins.role.permissionType.ALL',
    );
    expect(vendorRolePermissionLabel(VendorRolePermissionType.CUSTOM, i18n)).toBe(
      'vendorAdmins.role.permissionType.CUSTOM',
    );
  });

  it('maps role rows to dropdown options whose name is the localized label', () => {
    const options = vendorRoleOptions(
      [
        { id: 1, name: 'Owner', permission_type: VendorRolePermissionType.ALL },
        { id: 2, name: 'Catalog Manager', permission_type: VendorRolePermissionType.CUSTOM },
      ],
      i18n,
    );

    expect(options.map((option) => option.id)).toEqual([1, 2]);
    expect(options[0]?.name).toBe('Owner');
    expect(options[1]?.name).toBe('Catalog Manager');
    options.forEach((option) => expect(option.name).not.toContain('undefined'));
  });

  it('produces a distinct label per role so two roles are never indistinguishable', () => {
    const [first, second] = vendorRoleOptions(
      [
        { id: 1, name: 'Owner', permission_type: VendorRolePermissionType.CUSTOM },
        { id: 2, name: 'Finance Viewer', permission_type: VendorRolePermissionType.CUSTOM },
      ],
      i18n,
    );

    expect(first?.name).not.toBe(second?.name);
  });
});
