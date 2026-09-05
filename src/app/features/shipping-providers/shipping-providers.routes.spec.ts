import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { SHIPPING_PROVIDER_PERMISSIONS } from './shipping-providers.permissions';
import { shippingProvidersRoutes } from './shipping-providers.routes';

describe('shippingProvidersRoutes', () => {
  it('declares the standard four CRUD routes', () => {
    expect(shippingProvidersRoutes.map((route) => route.path)).toEqual([
      '',
      'new',
      ':id',
      ':id/edit',
    ]);
  });

  it('guards every route with permissionGuard and the shipping-providers allowlist', () => {
    const expected = {
      '': SHIPPING_PROVIDER_PERMISSIONS.show,
      new: SHIPPING_PROVIDER_PERMISSIONS.create,
      ':id': SHIPPING_PROVIDER_PERMISSIONS.show,
      ':id/edit': SHIPPING_PROVIDER_PERMISSIONS.update,
    } as const;

    for (const [path, permission] of Object.entries(expected)) {
      const route = shippingProvidersRoutes.find((candidate) => candidate.path === path)!;
      expect(route.canMatch).toEqual([permissionGuard]);
      expect(route.data?.['permission']).toBe(permission);
    }
  });

  it('protects both form routes with unsavedChangesGuard', () => {
    expect(shippingProvidersRoutes.find((route) => route.path === 'new')?.canDeactivate).toEqual([
      unsavedChangesGuard,
    ]);
    expect(
      shippingProvidersRoutes.find((route) => route.path === ':id/edit')?.canDeactivate,
    ).toEqual([unsavedChangesGuard]);
  });

  it('carries a title and breadcrumb on every route', () => {
    shippingProvidersRoutes.forEach((route) => {
      expect(route.data?.['title']).toBeTruthy();
      expect(route.data?.['breadcrumb']).toBeTruthy();
    });
  });
});
