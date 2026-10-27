import { relatedDetailTabs } from './related-detail-tabs';
import { EntityType } from '@shared/utils/entity-destinations';

describe('relatedDetailTabs', () => {
  it('uses fixed ids and whitelisted filters for every dynamic relationship', () => {
    const types: EntityType[] = [
      'tenant',
      'vendor',
      'country',
      'brand',
      'category',
      'currency',
      'tenant-role',
      'vendor-role',
      'coupon',
      'order',
      'payment',
      'invoice',
      'user',
      'product',
    ];
    for (const type of types) {
      const tabs = relatedDetailTabs(type, 37);
      expect(new Set(tabs.map((tab) => tab.id)).size).toBe(tabs.length);
      for (const tab of tabs)
        for (const [key, value] of Object.entries(tab.scope)) {
          expect(key in tab.filters).toBe(true);
          expect(value).toBe(37);
        }
    }
  });
  it('maps category children and products to different relationship filters', () => {
    const tabs = relatedDetailTabs('category', 12);
    expect(tabs.find((tab) => tab.id === 'children')?.scope).toEqual({ parentId: 12 });
    expect(tabs.find((tab) => tab.id === 'products')?.scope).toEqual({ categoryId: 12 });
  });
  /**
   * 079-multi-vendor-checkout. `PaymentFilter::invoiceId()` is the only
   * verified invoice relationship: `OrderFilter` and `RefundFilter` implement
   * no `invoiceId()` method, so an invoice's child orders come from the show
   * response's embedded `orders[]` and must never be faked as a paged tab.
   */
  /** InvoiceFilter::tenantId() — added by the 2026-09-10 backend pass (INV-OPEN-1). */
  it('registers an invoices tab on tenant, scoped by tenantId', () => {
    expect(relatedDetailTabs('tenant', 4).find((tab) => tab.id === 'invoices')?.scope).toEqual({
      tenantId: 4,
    });
  });

  it('gives an invoice only its payments tab, scoped by invoiceId', () => {
    const tabs = relatedDetailTabs('invoice', 501);
    expect(tabs.map((tab) => tab.id)).toEqual(['payments']);
    expect(tabs[0]?.scope).toEqual({ invoiceId: 501 });
  });
  /**
   * `ReturnRequestFilter` implements `tenantId()`, `userId()` and `orderId()`
   * (`returns.md`), so a Returns tab is registered wherever an owning
   * relationship exists — mirroring the Refunds registration on the same
   * three parents.
   */
  it('registers a returns tab on tenant, user and order, scoped by the right key', () => {
    expect(relatedDetailTabs('tenant', 4).find((tab) => tab.id === 'returns')?.scope).toEqual({
      tenantId: 4,
    });
    expect(relatedDetailTabs('user', 118).find((tab) => tab.id === 'returns')?.scope).toEqual({
      userId: 118,
    });
    expect(relatedDetailTabs('order', 9001).find((tab) => tab.id === 'returns')?.scope).toEqual({
      orderId: 9001,
    });
  });
  /** `orders.vendor_id` is a real FK matched by `OrderFilter::vendorId()`. */
  it('gives a vendor an orders tab scoped by vendorId', () => {
    expect(relatedDetailTabs('vendor', 7).find((tab) => tab.id === 'orders')?.scope).toEqual({
      vendorId: 7,
    });
  });
  /** No `vendorId` filter exists on `ReturnRequestFilter` — never register a Returns tab there. */
  it('gives a vendor no returns tab', () => {
    expect(relatedDetailTabs('vendor', 7).some((tab) => tab.id === 'returns')).toBe(false);
  });
  /**
   * `InventoryBalanceFilter::tenantId()` is the only viable relationship for
   * this feature — no product-variant or inventory-location list feature
   * exists on this admin surface to embed the other two scope keys onto, so
   * the tab is registered on tenant only.
   */
  it('registers inventory-balances on tenant, vendor and product with the matching scope key', () => {
    expect(
      relatedDetailTabs('tenant', 4).find((tab) => tab.id === 'inventory-balances')?.scope,
    ).toEqual({ tenantId: 4 });
    expect(
      relatedDetailTabs('vendor', 7).find((tab) => tab.id === 'inventory-balances')?.scope,
    ).toEqual({ vendorId: 7 });
    expect(
      relatedDetailTabs('product', 11).find((tab) => tab.id === 'inventory-balances')?.scope,
    ).toEqual({ productId: 11 });
    expect(relatedDetailTabs('user', 118).some((tab) => tab.id === 'inventory-balances')).toBe(
      false,
    );
    expect(relatedDetailTabs('order', 9001).some((tab) => tab.id === 'inventory-balances')).toBe(
      false,
    );
  });

  /**
   * `ShipmentController::indexFilters()` whitelists `orderId`/`vendorId`
   * since 2026-09-11 (SHIP-OPEN-4 closed), so shipments hang off tenant,
   * order and vendor — never a customer.
   */
  it('registers a shipments tab on tenant, order and vendor, scoped by the right key', () => {
    expect(relatedDetailTabs('tenant', 4).find((tab) => tab.id === 'shipments')?.scope).toEqual({
      tenantId: 4,
    });
    expect(relatedDetailTabs('order', 9001).find((tab) => tab.id === 'shipments')?.scope).toEqual({
      orderId: 9001,
    });
    expect(relatedDetailTabs('vendor', 7).find((tab) => tab.id === 'shipments')?.scope).toEqual({
      vendorId: 7,
    });
    expect(relatedDetailTabs('user', 118).some((tab) => tab.id === 'shipments')).toBe(false);
  });
  it('does not create tabs or requests for an unloaded or invalid parent', () => {
    for (const id of [null, undefined, -1, 0, 1.5])
      expect(relatedDetailTabs('tenant', id)).toEqual([]);
  });
  /**
   * Detail pages recompute descriptors on every parent reload; a fresh array
   * would change the `[tab]` input identity and remount the open related list.
   */
  it('returns a referentially stable result per parent so reloads do not remount tabs', () => {
    expect(relatedDetailTabs('brand', 9)).toBe(relatedDetailTabs('brand', 9));
    expect(relatedDetailTabs('tenant', null)).toBe(relatedDetailTabs('vendor', undefined));
    expect(relatedDetailTabs('brand', 9)).not.toBe(relatedDetailTabs('brand', 10));
  });
  it('gives a vendor the finance, inventory, shipment and tenant tabs scoped by vendorId', () => {
    const ids = relatedDetailTabs('vendor', 52).map((tab) => tab.id);
    for (const id of [
      'tenants',
      'inventory-balances',
      'shipments',
      'commissions',
      'settlements',
      'payouts',
    ]) {
      expect(ids).toContain(id);
    }
    expect(relatedDetailTabs('vendor', 52).find((tab) => tab.id === 'tenants')?.scope).toEqual({
      vendorId: 52,
    });
  });

  it('gives a product orders, inventory and reviews scoped by productId', () => {
    expect(relatedDetailTabs('product', 1113).map((tab) => tab.id)).toEqual([
      'orders',
      'inventory-balances',
      'reviews',
    ]);
  });

  it('gives an order its payments and shipments as well as refunds and returns', () => {
    const ids = relatedDetailTabs('order', 9).map((tab) => tab.id);
    expect(ids).toEqual(expect.arrayContaining(['payments', 'refunds', 'returns', 'shipments']));
    expect(relatedDetailTabs('order', 9).find((tab) => tab.id === 'shipments')?.scope).toEqual({
      orderId: 9,
    });
  });
});
