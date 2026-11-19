import { expect, it } from 'vitest';
import { bannerModerationFlag } from './banner-list-view';

it('uses published activation for moderation when an edit has a different draft value', () => {
  expect(bannerModerationFlag({ is_active: 1, published_is_active: false })).toBe(0);
  expect(bannerModerationFlag({ is_active: 0, published_is_active: true })).toBe(1);
});

it('uses editable activation for drafts and older responses without a published flag', () => {
  expect(bannerModerationFlag({ is_active: 1, published_is_active: null })).toBe(1);
  expect(bannerModerationFlag({ is_active: 0 })).toBe(0);
});
