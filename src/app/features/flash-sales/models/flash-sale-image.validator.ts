/**
 * Backend rule: `image`, `mimes:jpeg,png,jpg,webp`, `max:5000` (KB). This is
 * the one upload with an explicit server-side max — mirror it exactly.
 */
export const FLASH_SALE_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

/** 5000 KB, matching the backend `max:5000` rule. */
export const FLASH_SALE_IMAGE_MAX_BYTES = 5000 * 1024;

export function validateFlashSaleImage(file: File): string | null {
  if (!FLASH_SALE_IMAGE_TYPES.includes(file.type as (typeof FLASH_SALE_IMAGE_TYPES)[number])) {
    return 'flashSales.form.imageInvalidType';
  }
  if (file.size > FLASH_SALE_IMAGE_MAX_BYTES) {
    return 'flashSales.form.imageTooLarge';
  }
  return null;
}

export const FLASH_SALE_IMAGE_ACCEPT = [...FLASH_SALE_IMAGE_TYPES].join(',');
