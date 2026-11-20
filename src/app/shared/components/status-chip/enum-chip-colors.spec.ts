import * as generated from '@domain/enums';
import { CouponType, ProductStatus } from '@domain/enums';
import { ChipTone, chipTone, enumTones, EnumDefinition, withEnumColors } from './enum-chip-colors';

const TONES: readonly ChipTone[] = ['success', 'warning', 'danger', 'info', 'neutral'];

describe('shared enum chip tones', () => {
  it('maps every value of every generated enum to one of the five semantic tones', () => {
    const definitions = Object.entries(generated).filter(
      ([name, value]) =>
        !name.endsWith('Labels') &&
        !name.endsWith('Values') &&
        typeof value === 'object' &&
        !Array.isArray(value),
    );
    expect(definitions.length).toBeGreaterThan(120);
    for (const [name, definition] of definitions) {
      for (const tone of Object.values(enumTones(definition as EnumDefinition))) {
        expect(TONES, name).toContain(tone);
      }
    }
  });

  it('maps semantic statuses and keeps draft and inactive neutral', () => {
    const tones = enumTones(ProductStatus);
    expect(tones[ProductStatus.ACTIVE]).toBe('success');
    expect(tones[ProductStatus.DRAFT]).toBe('neutral');
    expect(tones[ProductStatus.INACTIVE]).toBe('neutral');
  });

  it('gives unmapped categorical values the neutral tone, stable across translations', () => {
    const english = withEnumColors(CouponType, { [CouponType.FIXED]: 'Fixed' });
    const arabic = withEnumColors(CouponType, { [CouponType.FIXED]: 'ثابت' });
    expect(chipTone(CouponType.FIXED, english, 'success')).toBe('neutral');
    expect(chipTone(CouponType.FIXED, arabic, null)).toBe('neutral');
  });

  it('keeps disabled flags neutral and explicit blocked flags negative', () => {
    expect(chipTone(0, { 0: 'Disabled', 1: 'Enabled' }, null)).toBe('neutral');
    expect(chipTone(1, { 0: 'Disabled', 1: 'Enabled' }, null)).toBe('success');
    expect(chipTone(1, { 0: 'Clear', 1: 'Blocked' }, 'danger')).toBe('danger');
    expect(chipTone('x', {}, 'progress')).toBe('info');
    expect(chipTone('x', {}, 'caution')).toBe('warning');
  });
});
