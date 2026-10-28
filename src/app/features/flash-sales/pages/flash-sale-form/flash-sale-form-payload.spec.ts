import { describe, expect, it } from 'vitest';

import { toFlashSaleUpdatePayload } from './flash-sale-form-payload';

describe('toFlashSaleUpdatePayload', () => {
  it('sends each locale bag in the {locale}.{field} shape with the name required', () => {
    const payload = toFlashSaleUpdatePayload(
      {
        starts_at_date: '2026-09-10',
        starts_at_time: '09:00',
        ends_at_date: '2026-09-12',
        ends_at_time: '09:00',
        en: { name: ' Weekend Beauty Flash ', description: 'Beauty picks.' },
        ar: { name: 'عرض الجمال', description: '' },
      },
      null,
    );

    expect(payload.en).toEqual({ name: 'Weekend Beauty Flash', description: 'Beauty picks.' });
    expect(payload.ar).toEqual({ name: 'عرض الجمال', description: null });
    expect(payload.starts_at).toBe('2026-09-10T09:00:00.000Z');
    expect(payload.ends_at).toBe('2026-09-12T09:00:00.000Z');
    expect(payload.image).toBeUndefined();
  });

  it('sends null timestamps when a picker half is missing', () => {
    const payload = toFlashSaleUpdatePayload(
      {
        starts_at_date: '2026-09-10',
        starts_at_time: '',
        ends_at_date: '',
        ends_at_time: '09:00',
        en: { name: 'Weekend Beauty Flash', description: '' },
        ar: { name: '   ', description: 'leftover' },
      },
      null,
    );

    expect(payload.starts_at).toBeNull();
    expect(payload.ends_at).toBeNull();
    expect(payload.en).toBeDefined();
    expect(payload.ar).toBeUndefined();
  });

  it('carries the image file through for the multipart branch', () => {
    const file = new File(['x'], 'sale.png', { type: 'image/png' });
    const payload = toFlashSaleUpdatePayload(
      {
        starts_at_date: '2026-09-10',
        starts_at_time: '09:00',
        ends_at_date: '2026-09-11',
        ends_at_time: '09:00',
        en: { name: 'Sale', description: '' },
        ar: { name: 'عرض', description: '' },
      },
      file,
    );

    expect(payload.image).toBe(file);
  });
});
