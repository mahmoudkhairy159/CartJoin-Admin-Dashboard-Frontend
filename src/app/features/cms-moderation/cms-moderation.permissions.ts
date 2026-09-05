import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Cms/config/acl.php:10-55` — **six** keys, two per resource, and its
 * own header explains the absence of the other four verbs: "Read + moderate
 * only: the platform never authors tenant content, so there are deliberately no
 * create/update/destroy keys here" (`:4-7`).
 *
 * Do not add a `create`/`update`/`destroy`/`export` member to any of these
 * consts. There is no such ACL key, no such route, and inventing one would mean
 * gating on a permission the server never checks (CLAUDE.md hard rule 7).
 *
 * Middleware pairing is declared per action in each controller constructor:
 * `CmsPageController.php:39-40`, `ContentBlockController.php:36-37`,
 * `NavigationMenuController.php:35-36`.
 */
export const CMS_PAGE_PERMISSIONS = {
  show: 'cms-pages.show',
  moderate: 'cms-pages.moderate',
} as const satisfies Record<string, PermissionKey>;

export const NAVIGATION_MENU_PERMISSIONS = {
  show: 'navigation-menus.show',
  moderate: 'navigation-menus.moderate',
} as const satisfies Record<string, PermissionKey>;

export const CONTENT_BLOCK_PERMISSIONS = {
  show: 'content-blocks.show',
  moderate: 'content-blocks.moderate',
} as const satisfies Record<string, PermissionKey>;

/**
 * The union of the three read keys, for the parent route and the sidebar group.
 * `permissionGuard`/`hasAny` treat an array as *any of*, so the group is hidden
 * only when the operator can read none of the three resources — matching
 * cms-moderation.md's Screens section.
 */
export const CMS_MODERATION_PERMISSIONS = [
  CMS_PAGE_PERMISSIONS.show,
  NAVIGATION_MENU_PERMISSIONS.show,
  CONTENT_BLOCK_PERMISSIONS.show,
] as const satisfies readonly PermissionKey[];
