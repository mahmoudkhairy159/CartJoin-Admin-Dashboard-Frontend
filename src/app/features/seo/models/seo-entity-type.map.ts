import { SeoEntityType, SeoEntityTypeValues } from '@domain/enums/seo-entity-type';
import { QueryValueParser } from '@shared/utils/list-query';

/**
 * The `entity_type` read/write mismatch, isolated in one file.
 *
 * `SeoMetaResource::toArray()` emits `$this->entity_type?->slug()` — a
 * lower-case **string** (`Modules/Seo/App/Http/Resources/Admin/Seo/SeoMetaResource.php:16`,
 * slugs at `Modules/Seo/App/Enums/SeoEntityType.php:107-115`) — while
 * `SeoMetaOverrideFilter::entityType()` compares the query value straight
 * against the raw `unsignedTinyInteger` column
 * (`Modules/Seo/App/Filters/SeoMetaOverrideFilter.php:74-77`).
 *
 * So: **read the slug, send the int.** Passing the slug to `?entityType=`
 * returns 200 with zero rows — a string compared to a tinyint — never a 422,
 * which is exactly the kind of failure that reads as "the filter is broken"
 * rather than "the filter is misconfigured".
 *
 * The generated `@domain/enums/seo-entity-type` describes only the *write*
 * representation, so the slug union and the two converters live here rather
 * than in generated code (which must never be hand-edited).
 */

/** The read representation: what `entity_type` actually contains in a response. */
export type SeoEntityTypeSlug = 'product' | 'category' | 'page' | 'brand';

/**
 * `SeoEntityType.php:107-115`. Declared `satisfies` so adding a case to the
 * generated enum without adding its slug here is a compile error, not a
 * silently unmapped chip.
 */
export const SEO_ENTITY_TYPE_SLUGS = {
  [SeoEntityType.PRODUCT]: 'product',
  [SeoEntityType.CATEGORY]: 'category',
  [SeoEntityType.PAGE]: 'page',
  [SeoEntityType.BRAND]: 'brand',
} as const satisfies Record<SeoEntityType, SeoEntityTypeSlug>;

/** The inverse table — `SeoEntityType::fromSlug()` (`SeoEntityType.php:117-126`). */
export const SEO_ENTITY_TYPE_VALUES = {
  product: SeoEntityType.PRODUCT,
  category: SeoEntityType.CATEGORY,
  page: SeoEntityType.PAGE,
  brand: SeoEntityType.BRAND,
} as const satisfies Record<SeoEntityTypeSlug, SeoEntityType>;

export const SEO_ENTITY_TYPE_SLUG_VALUES: readonly SeoEntityTypeSlug[] =
  Object.values(SEO_ENTITY_TYPE_SLUGS);

export function isSeoEntityTypeSlug(value: unknown): value is SeoEntityTypeSlug {
  return (SEO_ENTITY_TYPE_SLUG_VALUES as readonly unknown[]).includes(value);
}

/** int → slug. `undefined` for anything the backend has not taught us about. */
export function seoEntityTypeSlug(value: unknown): SeoEntityTypeSlug | undefined {
  return (SeoEntityTypeValues as readonly unknown[]).includes(value)
    ? SEO_ENTITY_TYPE_SLUGS[value as SeoEntityType]
    : undefined;
}

/** slug → int. This is the value that may be put on the wire. */
export function seoEntityTypeValue(slug: unknown): SeoEntityType | undefined {
  return isSeoEntityTypeSlug(slug) ? SEO_ENTITY_TYPE_VALUES[slug] : undefined;
}

/**
 * The URL parser for `?entityType=`.
 *
 * Accepts either representation from the address bar — an operator may paste a
 * slug, and a shared link built by this app carries the int — but always
 * resolves to the **int**, because that is the only thing the filter matches.
 */
export const seoEntityTypeQueryValue: QueryValueParser<SeoEntityType> = (raw: unknown) => {
  if (typeof raw === 'string' && isSeoEntityTypeSlug(raw)) {
    return SEO_ENTITY_TYPE_VALUES[raw];
  }

  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return undefined;
  }
  if (raw === '') {
    return undefined;
  }

  const parsed = typeof raw === 'number' ? raw : Number(raw);
  return (SeoEntityTypeValues as readonly unknown[]).includes(parsed)
    ? (parsed as SeoEntityType)
    : undefined;
};
