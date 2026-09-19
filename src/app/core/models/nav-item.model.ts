import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * A sidebar entry, rendered by `SidebarComponent` as Tagus accordion sections:
 * consecutive items sharing a `section` are grouped under one Tagus
 * `.sub-title` heading, route items become Tagus `sidebar-menu-link`s (depth 1)
 * or `sidemenu-link`s (depth ≥ 2), and parents become `mat-expansion-panel`s.
 *
 * The tree is rendered recursively to three levels (Tagus's "Multi Level Menu"
 * pattern, `tagus/src/app/common/sidebar/sidebar.component.html:843-898`).
 */
export interface NavItem {
  /**
   * Stable, tree-unique identity. Used for the expanded-panel set and `@for`
   * tracking — **not** `label`, because the same i18n key legitimately appears
   * twice (`nav.commissions` is both the Commissions group and the Commissions
   * list leaf) and a label-keyed expansion set would collide.
   */
  id: string;
  label: string;
  icon: string;
  route?: string;
  /**
   * `routerLinkActive` matching. Defaults to `false` so a detail route
   * (`/orders/42`) highlights its list entry; set `true` only where a sibling
   * route would otherwise be swallowed (e.g. `/categories` vs
   * `/categories/tree`).
   */
  exact?: boolean;
  permission?: PermissionKey | readonly PermissionKey[];
  children?: readonly NavItem[];
  /** i18n key for the Tagus `.sub-title` heading; meaningful at depth 1 only. */
  section?: string;
}
