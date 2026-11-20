import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import { TranslationMap } from '@shared/utils/translations';

/**
 * Read models for the platform-admin CMS **moderation** surface.
 *
 * There are deliberately **no write payload types here.** `Modules/Cms/routes/
 * admin-api.php:13-16` states it outright — "There is deliberately no
 * create/update/delete here — CMS content is tenant-owned and the platform
 * never authors it" — and `Modules/Cms/config/acl.php:4-7` repeats it. The nine
 * admin routes are three `index`, three `show` and three `POST /{id}/moderate`,
 * and `moderate` takes no body at all (`CmsPageController.php:99`,
 * `ContentBlockController.php:90`, `NavigationMenuController.php:101`).
 *
 * Every field below is transcribed from the resource that emits it, not from a
 * migration or a doc. Notably **`tenant` is never serialised** even though all
 * three controllers eager-load it (`CmsPageController.php:67-75` and siblings):
 * `BaseCmsPageResource.php:17-44`, `BaseContentBlockResource.php:13-26` and
 * `BaseNavigationMenuResource.php:13-32` expose `tenant_id` only. The owning
 * tenant name is therefore resolved client-side through `TenantLookup`
 * (cms-moderation.md Constraint 6).
 */

/** `BaseCmsPageResource.php:32-40` — present only while the `media` relation is loaded (it is). */
interface CmsPageMedia {
  id: number;
  /** Appended accessor (`CmsPageMedia.php:40,47`) — render, never persist. */
  url: string | null;
  file_name: string | null;
  variants?: readonly ImageSource[];
  mime_type: string | null;
  size: number | null;
  alt_text: string | null;
  sort_order: number | null;
}

export interface CmsRevisionState {
  revision?: number;
  published_revision?: number | null;
  has_unpublished_changes?: boolean;
}

export interface CmsPageTranslationFields {
  slug?: string | null;
  title: string | null;
  content: string | null;
  meta_title: string | null;
  meta_description: string | null;
}

/**
 * `Admin\CmsPage\CmsPageResource` = `BaseCmsPageResource` + `translations`
 * (`CmsPageResource.php:15-20`), used for **both** index and show
 * (`CmsPageController.php:48-56`) — there is no list/detail split here.
 */
export interface CmsPage extends CmsRevisionState {
  moderation_held_at?: string | null;
  moderation_reason?: string | null;
  id: number;
  /** Int only; see the file header for why there is no nested tenant object. */
  tenant_id: number;
  /** Canonical, tenant-unique; not translated on this model. */
  slug: string | null;
  status: CmsPageStatus | null;
  /** Server-rendered `status?->label()`; a fallback for the generated label map. */
  status_label: string | null;
  published_at: string | null;
  sort_order: number | null;

  // Current-request-locale values resolved by astrotomic. The full bundle is
  // in `translations`, which is what the detail screen's locale tabs read.
  title: string | null;
  /** Rich text / HTML. Never `innerHTML` — see `app-content-viewer`. */
  content: string | null;
  meta_title: string | null;
  meta_description: string | null;

  media?: readonly CmsPageMedia[];
  translations?: TranslationMap<CmsPageTranslationFields>;

  created_at: string | null;
  updated_at: string | null;
}

interface ContentBlockTranslationFields {
  content: string | null;
  cta_label?: string | null;
  image_alt?: string | null;
}

/** `Admin\ContentBlock\ContentBlockResource` over `BaseContentBlockResource.php:13-26`. */
export interface ContentBlock extends CmsRevisionState {
  moderation_held_at?: string | null;
  moderation_reason?: string | null;
  id: number;
  tenant_id: number;
  /** Unique per tenant. */
  key: string | null;
  type: ContentBlockType | null;
  type_label: string | null;
  /**
   * A `0|1` tinyint (`2026_06_20_130400_create_content_blocks_table.php:20`),
   * **not** a boolean — the resource passes the raw column through.
   */
  is_active: 0 | 1;
  /**
   * Rich text when `type === 1`. `type` is a tenant-set rendering *hint*, never
   * a guarantee about the markup, so escaping is unconditional.
   */
  content: string | null;
  image_url?: string | null;
  image_alt?: string | null;
  cta_label?: string | null;
  link_url?: string | null;
  product_ids?: readonly number[];
  products?: ReadonlyArray<{ id: number; title: string | null }>;
  translations?: TranslationMap<ContentBlockTranslationFields>;
  created_at: string | null;
  updated_at: string | null;
}

export interface NavigationMenuTranslationFields {
  name: string | null;
  slug: string | null;
}

/** `NavigationMenuItemResource.php:25-39`. */
export interface NavigationMenuItem {
  id: number;
  /** The list is a flat **tree**; there is no nested `children` array. */
  parent_id: number | null;
  label: string | null;
  sort_order: number | null;
  /** String column, default `"_self"`. */
  target: string | null;
  is_active: 0 | 1;
  /** Derived at read time from `entity_type` + `url` (`NavigationMenuItemLinkType.php:60-75`). */
  link_type: NavigationMenuItemLinkType | null;
  link_type_label: string | null;
  /** Internal page, category, or product type. A null value means an external link or plain label. */
  entity_type: number | null;
  entity_id: number | null;
  url: string | null;
  /** Detail payloads resolve destinations against the current storefront visibility rules. */
  link_target: string | null;
  href?: string | null;
}

/** `Admin\NavigationMenu\NavigationMenuResource` over `BaseNavigationMenuResource.php:13-32`. */
export interface NavigationMenu extends CmsRevisionState {
  moderation_held_at?: string | null;
  moderation_reason?: string | null;
  id: number;
  tenant_id: number;
  /**
   * A free-form `string` column, unique per tenant
   * (`2026_06_20_130200_create_navigation_menus_table.php:17,24`) — **not an
   * enum.** Render and filter it as plain text.
   */
  location: string | null;
  /** `0|1` tinyint (`:18`), not a boolean. */
  is_active: 0 | 1;
  name: string | null;
  /** This one *is* translated, unlike the CMS page slug. */
  slug: string | null;
  /**
   * Present while the `items` relation is loaded (it is, on both index and
   * show). "Ordering is guaranteed by the items() relation itself"
   * (`BaseNavigationMenuResource.php:23`) — never re-sort client-side.
   */
  items?: readonly NavigationMenuItem[];
  translations?: TranslationMap<NavigationMenuTranslationFields>;
  created_at: string | null;
  updated_at: string | null;
}
