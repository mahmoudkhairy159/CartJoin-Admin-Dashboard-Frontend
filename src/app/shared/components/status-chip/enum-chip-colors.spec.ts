import * as generated from '@domain/enums';
import { CouponType, ProductStatus } from '@domain/enums';
import { chipColor, enumColors, EnumDefinition, withEnumColors } from './enum-chip-colors';

describe('shared enum chip colors', () => {
  it('assigns a distinct color to every value in every generated enum', () => {
    const definitions = Object.entries(generated).filter(
      ([name, value]) =>
        !name.endsWith('Labels') &&
        !name.endsWith('Values') &&
        typeof value === 'object' &&
        !Array.isArray(value),
    );
    expect(definitions.length).toBeGreaterThan(120);
    for (const [name, definition] of definitions) {
      const colors = Object.values(enumColors(definition as EnumDefinition));
      expect(new Set(colors).size, name).toBe(Object.values(definition).length);
    }
  });

  it('reserves semantic hues and gives draft and inactive distinct neutral shades', () => {
    const colors = enumColors(ProductStatus);
    expect(colors[ProductStatus.ACTIVE]).toBe('var(--appEnumGreen)');
    expect(colors[ProductStatus.DRAFT]).toContain('--appEnumGrey');
    expect(colors[ProductStatus.INACTIVE]).toContain('--appEnumGrey');
    expect(colors[ProductStatus.DRAFT]).not.toBe(colors[ProductStatus.INACTIVE]);
  });

  it('keeps categorical colors stable across translated maps and legacy variants', () => {
    const english = withEnumColors(CouponType, { [CouponType.FIXED]: 'Fixed' });
    const arabic = withEnumColors(CouponType, { [CouponType.FIXED]: '\u062b\u0627\u0628\u062a' });
    expect(chipColor(CouponType.FIXED, english, 'neutral')).toBe(
      chipColor(CouponType.FIXED, arabic, null),
    );
    expect(new Set(Object.values(enumColors(CouponType))).size).toBe(3);
  });

  it('keeps disabled flags neutral and explicit blocked flags negative', () => {
    expect(chipColor(0, { 0: 'Disabled', 1: 'Enabled' }, null)).toBe('var(--appEnumGrey)');
    expect(chipColor(1, { 0: 'Clear', 1: 'Blocked' }, 'danger')).toBe('var(--appEnumRose)');
  });
});
