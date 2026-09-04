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
  it('gives an invoice only its payments tab, scoped by invoiceId', () => {
    const tabs = relatedDetailTabs('invoice', 501);
    expect(tabs.map((tab) => tab.id)).toEqual(['payments']);
    expect(tabs[0]?.scope).toEqual({ invoiceId: 501 });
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
});
