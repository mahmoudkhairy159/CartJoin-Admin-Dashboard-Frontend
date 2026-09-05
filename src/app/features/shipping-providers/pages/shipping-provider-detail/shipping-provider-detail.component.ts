import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { createShippingProviderActions } from '../../shipping-provider-actions';
import { SHIPPING_PROVIDER_PERMISSIONS } from '../../shipping-providers.permissions';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import {
  shippingProviderBooleanLabels,
  shippingProviderStatusLabels,
} from '../shipping-provider-list-view';

/**
 * No relationship tabs: `ShippingProvider`'s only relations —
 * `tenantBindings`, `rateQuotes`, `labels` — have no admin-surface list
 * feature to embed (CLAUDE.md relationship-navigation: missing API support is
 * an open question, never an unfiltered table or a guessed endpoint). The
 * screen therefore renders the single Overview tab and no `relatedTabs`.
 */
@Component({
  selector: 'app-shipping-provider-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DetailTabsComponent,
    DetailTabContentDirective,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './shipping-provider-detail.component.html',
  styleUrl: './shipping-provider-detail.component.scss',
})
export class ShippingProviderDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(ShippingProvidersApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = SHIPPING_PROVIDER_PERMISSIONS;
  private readonly actions = createShippingProviderActions({
    destroy: (id) => this.api.destroy(id),
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<ShippingProvider | null>(null);
  readonly statusLabels = translatedComputed(() => shippingProviderStatusLabels(this.i18n));
  readonly booleanLabels = translatedComputed(() => shippingProviderBooleanLabels(this.i18n));

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            this.status.set('not-found');
            this.refreshing.set(false);
            this.record.set(null);
            return EMPTY;
          }

          return this.reloadRequest.pipe(
            startWith(undefined),
            switchMap(() => this.load(id)),
          );
        }),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe();
  }

  reload(): void {
    this.reloadRequest.next();
  }

  backToList(): void {
    void this.router.navigate(['/shipping-providers']);
  }

  editLink(record: ShippingProvider): (string | number)[] {
    return ['/shipping-providers', record.id, 'edit'];
  }

  confirmDelete(record: ShippingProvider): void {
    this.actions.confirmDelete(record, {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  private load(id: number) {
    const isRefresh = this.record()?.id === id;
    if (isRefresh) {
      this.refreshing.set(true);
    } else {
      this.record.set(null);
      this.status.set('loading');
    }

    return this.api.show(id).pipe(
      tap((record) => {
        if (!record) {
          this.status.set('not-found');
          this.record.set(null);
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.record.set(null);
          return of(undefined);
        }
        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
      finalize(() => this.refreshing.set(false)),
    );
  }

  /**
   * SHIPPROV-OPEN-2: `destroy` on an unknown id returns 500, not 404 — the
   * repository's `findOrFail` is swallowed into `false`, so the service
   * throws a message `handleNotFoundException` never recognises. A 500 here
   * follows a successful `GET`, so it reads as "someone else deleted it —
   * refresh" rather than a genuine server failure.
   */
  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404 || error.statusCode >= 500) {
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }
}
