import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Seo/config/acl.php:9-16` — **two** keys, both `*.show`, because the
 * admin guard is read-only by design (route file header
 * `Modules/Seo/routes/admin-api.php:9-14`; controller docblock
 * `SeoController.php:17-20`). There is no create/update/delete/export key on
 * this surface; the write keys belong to `tenant-api`, a separate application.
 *
 * Note the **three** segments. These are opaque strings from the generated
 * union — never build `seo.redirects.show` by concatenating a resource name
 * with `'.show'` (CLAUDE.md hard rule 8).
 *
 * The two keys are independent: an operator may hold one and not the other,
 * which is why the nav group gates per child rather than as a whole.
 */
export const SEO_PERMISSIONS = {
  redirectsShow: 'seo.redirects.show',
  metaShow: 'seo.meta.show',
} as const satisfies Record<string, PermissionKey>;
