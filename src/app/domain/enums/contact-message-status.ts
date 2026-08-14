// ---------------------------------------------------------------------------
// GENERATED FILE — DO NOT EDIT.
// Source: Laravel backend (Modules/**). Regenerate with:
//   node scripts/generate-backend-types.mjs
// ---------------------------------------------------------------------------
// Source: Modules/ContactMessage/App/Enums/ContactMessageStatus.php  (backed by int)

export const ContactMessageStatus = {
  NEW: 1,
  IN_REVIEW: 2,
  REPLIED: 3,
  CLOSED: 4,
} as const;

export type ContactMessageStatus = (typeof ContactMessageStatus)[keyof typeof ContactMessageStatus];

export const ContactMessageStatusValues: readonly ContactMessageStatus[] = Object.values(ContactMessageStatus);

/**
 * Fallback display labels. The backend's label() returns translation keys, not
 * text, so labels are owned here. Wire these through the i18n service for ar.
 */
export const ContactMessageStatusLabels: Record<ContactMessageStatus, string> = {
  [ContactMessageStatus.NEW]: 'New',
  [ContactMessageStatus.IN_REVIEW]: 'In Review',
  [ContactMessageStatus.REPLIED]: 'Replied',
  [ContactMessageStatus.CLOSED]: 'Closed',
};

export function isContactMessageStatus(value: unknown): value is ContactMessageStatus {
  return (ContactMessageStatusValues as readonly unknown[]).includes(value);
}
