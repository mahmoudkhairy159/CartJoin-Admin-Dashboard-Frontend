import { I18nService } from '@core/i18n/i18n.service';
import { ReviewStatus } from '@domain/enums/review-status';
import { Review } from '@domain/models/review.model';
import { DataTableColumn } from '@shared/components/data-table/data-table.component';
import { EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { FilterDefinition, FilterOption } from '@shared/components/filter-bar/filter-bar.component';
import { formatBackendUtcDateTime } from '@shared/pipes/local-date-time.pipe';
import { REVIEW_RATINGS } from '../models/review-filters.model';
import { reviewHeadline } from '../review-display.util';

export { reviewStatusLabels, reviewStatusVariant } from '../review-display.util';

/**
 * Columns for the cross-tenant review stream.
 *
 * **There is no owning-tenant column.** `ReviewResource`
 * (`Modules/Review/App/Http/Resources/User/Review/ReviewResource.php:13-28`)
 * emits neither `tenant_id` nor a nested tenant object, even though the column
 * exists and `?tenantId=` filters on it. `TenantLookup.nameFor()` needs an id
 * to project, so there is nothing to project from — an unresolvable `#undefined`
 * cell would be worse than none. The tenant scope is instead surfaced by the
 * toolbar: an "All tenants" badge while unfiltered, and the picked tenant's own
 * chip once `?tenantId=` is set (REVIEW-OPEN-1).
 *
 * `product_id` and `user_id` link out via `DataTableColumn.reference`: both
 * `product` and `user` are implemented, independently guarded destinations in
 * `shared/utils/entity-destinations.ts`, and `app-entity-link` drops the anchor
 * when the operator lacks that destination's show permission. `product_id` has
 * no FK constraint (`Review.php:63-71`), so the target may be gone — the anchor
 * still renders readable text either way.
 */
export function reviewColumns(
  i18n: I18nService,
  locale: string,
): readonly DataTableColumn<Review>[] {
  const dash = i18n.instant('reviews.emptyValue');

  return [
    { key: 'id', header: i18n.instant('table.columns.id'), align: 'end' },
    {
      reference: (row) => ({ type: 'review' as const, id: row.id }),
      key: 'headline',
      header: i18n.instant('reviews.columns.review'),
      // Shopper input. The cell template renders it inside `<bdi dir="auto">`
      // with plain interpolation — never `innerHTML`.
      cell: (row) => reviewHeadline(row, dash),
    },
    {
      key: 'rating',
      header: i18n.instant('reviews.columns.rating'),
      align: 'end',
      cell: (row) => row.rating,
    },
    { key: 'status', header: i18n.instant('reviews.columns.status') },
    {
      reference: (row) => ({ type: 'product' as const, id: row.product_id }),
      key: 'product_id',
      header: i18n.instant('reviews.columns.product'),
      // The admin list eager-loads product (translations ride along), so the
      // payload name leads; the muted `#id` covers a soft-deleted product
      // (no FK constraint — Review.php:63-71) and pre-refresh payloads.
      referenceName: (row) => row.product_name ?? null,
    },
    {
      reference: (row) => ({ type: 'user' as const, id: row.user_id }),
      key: 'user_id',
      header: i18n.instant('reviews.columns.reviewer'),
      // Same list eager-load for the reviewer's name.
      referenceName: (row) => row.user_name ?? null,
    },
    {
      key: 'is_verified_purchase',
      header: i18n.instant('reviews.columns.verified'),
    },
    {
      key: 'helpful_count',
      header: i18n.instant('reviews.columns.helpful'),
      align: 'end',
      cell: (row) => row.helpful_count,
    },
    {
      key: 'created_at',
      header: i18n.instant('reviews.columns.submittedAt'),
      cell: (row) => formatBackendUtcDateTime(row.created_at, locale, 'medium', dash),
    },
    { key: 'actions', header: i18n.instant('table.columns.actions'), align: 'end' },
  ];
}

export interface ReviewFilterSources {
  tenant: EntitySelectSource;
  user: EntitySelectSource;
}

/**
 * Every key `ReviewFilter` implements gets a control, and nothing else does.
 *
 * `productId` is a text box rather than a picker: the Product module publishes
 * no `list-dropdown` route on the admin guard (verified in
 * `Modules/Product/routes/admin-api.php`), so there is no honest option source
 * for it. The typed value is parsed by `positiveIntegerQueryValue`, so a
 * non-numeric entry simply clears the filter instead of being sent. `userId`
 * *does* get a picker — `Modules/User/routes/admin-api.php:31` publishes
 * `GET /list-dropdown`.
 */
export function reviewFilters(
  i18n: I18nService,
  sources: ReviewFilterSources,
): readonly FilterDefinition[] {
  return [
    {
      key: 'status',
      label: i18n.instant('reviews.filters.status'),
      options: reviewStatusOptions(i18n),
    },
    {
      kind: 'entity',
      key: 'tenantId',
      label: i18n.instant('reviews.filters.tenant'),
      source: sources.tenant,
    },
    {
      kind: 'entity',
      key: 'userId',
      label: i18n.instant('reviews.filters.reviewer'),
      source: sources.user,
    },
    {
      kind: 'text',
      key: 'productId',
      label: i18n.instant('reviews.filters.product'),
      placeholder: i18n.instant('reviews.filters.productPlaceholder'),
      dir: 'ltr',
    },
    {
      key: 'rating',
      label: i18n.instant('reviews.filters.rating'),
      options: reviewRatingOptions(i18n),
    },
    {
      key: 'isVerifiedPurchase',
      label: i18n.instant('reviews.filters.verified'),
      options: verifiedOptions(i18n),
    },
    {
      kind: 'text',
      key: 'dateRange',
      label: i18n.instant('reviews.filters.dateRange'),
      placeholder: i18n.instant('reviews.filters.dateRangePlaceholder'),
      dir: 'ltr',
    },
  ];
}

/** Options built from the generated enum, in the backend's declared order. */
function reviewStatusOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('reviews.status.pending'), value: ReviewStatus.PENDING },
    { label: i18n.instant('reviews.status.approved'), value: ReviewStatus.APPROVED },
    { label: i18n.instant('reviews.status.rejected'), value: ReviewStatus.REJECTED },
    { label: i18n.instant('reviews.status.hidden'), value: ReviewStatus.HIDDEN },
  ];
}

/** `where('rating', $rating)` is exact equality, so these are single stars. */
function reviewRatingOptions(i18n: I18nService): readonly FilterOption[] {
  return REVIEW_RATINGS.map((rating) => ({
    label: i18n.instant('reviews.filters.ratingOption', { rating }),
    value: rating,
  }));
}

function verifiedOptions(i18n: I18nService): readonly FilterOption[] {
  return [
    { label: i18n.instant('reviews.verified.yes'), value: 1 },
    { label: i18n.instant('reviews.verified.no'), value: 0 },
  ];
}
