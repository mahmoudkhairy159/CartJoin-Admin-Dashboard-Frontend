import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { UserGroup } from '@domain/models/user-group.model';
import { PRICE_LIST_FILTER_SPEC } from '@features/price-lists/models/price-list-filters.model';
import { PRICE_LIST_PERMISSIONS } from '@features/price-lists/price-lists.permissions';
import { USER_FILTER_SPEC } from '@features/users/models/user-filters.model';
import { USERS_PERMISSIONS } from '@features/users/users.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { EntityReference } from '@shared/utils/entity-destinations';
import { RelatedListTab } from '@shared/utils/related-list';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { USER_GROUP_PERMISSIONS } from '../../user-groups.permissions';
import { UserGroupsApiService } from '../../services/user-groups-api.service';
import {
  booleanChipValue,
  userGroupDefaultLabels,
  userGroupDefaultVariant,
  userGroupTenantName,
} from '../../user-group-display.util';

/**
 * Read-only user-group detail. `GET /user-groups/{id}` eager-loads `tenant`
 * and counts `users`, so the overview renders entirely from the one show
 * response — and unlike price lists, the Admin-namespace resource *does* embed
 * `tenant: {id, name}`, so the owning-tenant name is read off the record with
 * `TenantLookup` only as a `whenLoaded`-elision fallback.
 *
 * There is no admin create/update/delete/member-management endpoint (they all
 * live on the tenant guard) and `config/acl.php` declares no key for them, so
 * the header carries navigation only.
 *
 * **Members** are the canonical user list scoped by `?userGroupId=` —
 * `UserFilter::userGroupId()` (whitelisted by `Admin\UserController::
 * indexFilters()`) landed with the 2026-09-10 backend pass and closed
 * UG-OPEN-1, so `member_count` now has a drill-down.
 */
@Component({
  selector: 'app-user-group-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabContentDirective,
    DetailTabsComponent,
    EntityLinkComponent,
    StatusChipComponent,
  ],
  templateUrl: './user-group-detail.component.html',
  styleUrl: './user-group-detail.component.scss',
})
export class UserGroupDetailComponent {
  private readonly api = inject(UserGroupsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = USER_GROUP_PERMISSIONS;

  private readonly detail = createDetailPage<UserGroup>({
    route: this.route,
    fetch: (id) => this.api.show(id),
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  readonly defaultLabels = translatedComputed(() => userGroupDefaultLabels(this.i18n));
  readonly chipValue = booleanChipValue;
  readonly defaultVariant = userGroupDefaultVariant;

  readonly title = computed(() => this.record()?.name ?? '');

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? this.tenantName(current) : '';
  });

  /** The owning tenant is a registered model reference, so the subtitle links. */
  readonly subtitleReference = computed<EntityReference | null>(() => {
    const current = this.record();
    return current ? { type: 'tenant', id: current.tenant_id } : null;
  });

  readonly tabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ]);

  /**
   * The **one** navigable relationship in this module: `PriceListFilter`
   * implements `userGroupId()` and `Admin\PriceListController::indexFilters()`
   * whitelists it, so `GET /price-lists?userGroupId={id}` is a real,
   * server-filtered list. The canonical price-list list component is reused
   * whole — its server paging, filters, sorting, empty/loading/error states and
   * row actions — with the parent id supplied as an immutable
   * `RELATED_LIST_SCOPE`; `app-related-list` rebuilds the injector (and so the
   * embedded component) whenever the parent id changes, and `app-detail-tabs`
   * resets `PRICE_LIST_FILTER_SPEC`'s query params on every tab switch.
   *
   * It is declared here rather than in `features/relationships/
   * related-detail-tabs.ts` because that registry is keyed by `EntityType` and
   * there is no `user-group` entry in `ENTITY_DESTINATIONS` yet. The registration
   * to add is in the report; moving this there afterwards is a delete.
   */
  /**
   * Narrowed to the id so a reload of the *same* record does not produce a new
   * array: a fresh `[tab]` identity would tear down and refetch whichever
   * related list is open. Same reasoning as `related-detail-tabs.ts`'s cache.
   */
  private readonly recordId = computed(() => this.record()?.id ?? null);

  readonly relatedTabs = computed<readonly RelatedListTab[]>(() => {
    const id = this.recordId();
    if (!id || !Number.isSafeInteger(id) || id < 1) {
      return [];
    }
    return [
      {
        id: 'users',
        labelKey: 'nav.users',
        icon: 'ri-user-line',
        permission: USERS_PERMISSIONS.show,
        filters: USER_FILTER_SPEC,
        scope: { userGroupId: id },
        load: () =>
          import('@features/users/pages/user-list/user-list.component').then(
            (module) => module.UserListComponent,
          ),
      },
      {
        id: 'price-lists',
        labelKey: 'priceLists.list.title',
        icon: 'ri-price-tag-3-line',
        permission: PRICE_LIST_PERMISSIONS.show,
        filters: PRICE_LIST_FILTER_SPEC,
        scope: { userGroupId: id },
        load: () =>
          import('@features/price-lists/pages/price-list-list/price-list-list.component').then(
            (module) => module.PriceListListComponent,
          ),
      },
    ];
  });

  backToList(): void {
    void this.router.navigate(['/user-groups']);
  }

  tenantName(record: UserGroup): string {
    return userGroupTenantName(record, this.tenantLookup.nameFor(record.tenant_id));
  }

  description(record: UserGroup): string {
    return record.description?.trim() || this.emptyValue();
  }

  /** `whenCounted('users')` — an aggregate, not a list. `0` is a real answer. */
  memberCount(record: UserGroup): string {
    return record.member_count === undefined ? this.emptyValue() : String(record.member_count);
  }

  emptyValue(): string {
    return this.i18n.instant('userGroups.emptyValue');
  }
}
