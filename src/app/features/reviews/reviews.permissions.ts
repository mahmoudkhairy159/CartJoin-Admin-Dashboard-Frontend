import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Review/config/acl.php:7-16` — the group declares **exactly two**
 * keys, and `Admin\ReviewController`'s constructor
 * (`ReviewController.php:34-35`) maps them:
 *
 * ```php
 * $this->middleware('permission:reviews.show')->only(['index', 'show']);
 * $this->middleware('permission:reviews.reject')->only(['destroy']);
 * ```
 *
 * `reject` is the ACL key's spelling, but the action it guards is a **hide**:
 * `destroy()` calls `ReviewModerationService::hide()`, which transitions the
 * row to `ReviewStatus::HIDDEN (4)` — a different value from `REJECTED (3)`,
 * which is the tenant's own moderation outcome. The name is the backend's; the
 * behaviour is the takedown.
 *
 * There is no create, update, approve, export or import key here because there
 * is no such route on this surface.
 */
export const REVIEW_PERMISSIONS = {
  show: 'reviews.show',
  hide: 'reviews.reject',
} as const satisfies Record<string, PermissionKey>;
