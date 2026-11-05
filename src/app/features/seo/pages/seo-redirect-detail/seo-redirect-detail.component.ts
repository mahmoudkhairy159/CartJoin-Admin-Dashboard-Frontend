import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { DetailSectionComponent } from '@shared/components/detail-section/detail-section.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Observable, Subject, catchError, of, startWith, switchMap, tap } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { SeoRedirect } from '@domain/models/seo.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';

import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { PathCellComponent } from '@shared/components/path-cell/path-cell.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { seoRedirectTypeLabels, seoRedirectTypeVariant } from '../seo-list-view';
import { SeoApiService } from '../../services/seo-api.service';

/**
 * One redirect, read-only. `GET /seo/redirects/{redirect}` returns the same
 * `SeoRedirectResource` the list carries — there is no detail-only field.
 *
 * **No edit, no delete, no toggle, no related tabs.** The module exposes no
 * write route on this guard, and no other admin list accepts a redirect id as
 * a filter, so there is nothing to embed. Copying a path is the only action
 * the data supports, which is what `app-path-cell`'s copy button is for.
 *
 * **The 404 here is not enveloped.** `SeoController::redirectShow()` calls
 * `abort(404, __('seo::app.errors.not-found'))` (`SeoController.php:48-54`)
 * rather than `errorResponse()`, and `bootstrap/app.php`'s `withExceptions()`
 * block registers renderers for `TenantNotResolvable|TenantContextMissing`,
 * `AuthenticationException`, `RouteNotFoundException` and `WalletException`
 * only (`bootstrap/app.php:88-157`) — **no `NotFoundHttpException` renderer**.
 * The body is therefore Laravel's raw `{"message": "…"}` with no `success` and
 * no `statusCode`.
 *
 * Nothing special is needed to survive that, and this component deliberately
 * does not add a workaround: `mapHttpError()` already reads `error.status`
 * before `body['statusCode']` (`core/interceptors/error.interceptor.ts:93`),
 * so the `ApiError` arrives as a clean 404 and the branch below is the same
 * one every other detail screen uses. Verified, not assumed — a body-first
 * classifier would have produced `statusCode: 0` and rendered a generic error.
 */
@Component({
  selector: 'app-seo-redirect-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    DetailSectionComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    EntityLinkComponent,
    PathCellComponent,
    StatusChipComponent,
  ],
  templateUrl: './seo-redirect-detail.component.html',
  styleUrl: './seo-redirect-detail.component.scss',
})
export class SeoRedirectDetailComponent {
  private readonly api = inject(SeoApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  private readonly reloadRequest = new Subject<void>();

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<SeoRedirect | null>(null);

  readonly typeVariant = seoRedirectTypeVariant;
  readonly typeLabels = translatedComputed(() => seoRedirectTypeLabels(this.i18n));

  readonly statusLabels = translatedComputed<Readonly<Record<string | number, string>>>(() => ({
    1: this.i18n.instant('seo.status.active'),
    0: this.i18n.instant('seo.status.inactive'),
  }));

  readonly subtitle = computed(() => {
    const current = this.record();
    return current ? `#${current.id}` : '';
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.route.paramMap
      .pipe(
        switchMap((params) => {
          const id = numericRouteId(params.get('id'));
          if (id === null) {
            // `/seo/redirects/abc` and `/seo/redirects/0` are "no id" — a
            // not-found render, never a request the backend would 404 anyway.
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
    void this.router.navigate(['/seo/redirects']);
  }

  /** `tenant` is never loaded or serialised — only `tenant_id` (Constraint 5). */
  tenantName(record: SeoRedirect): string {
    return this.tenantLookup.nameFor(record.tenant_id) ?? `#${record.tenant_id}`;
  }

  /** Rendered alone: the copy already embeds the numeral. */
  typeLabel(record: SeoRedirect): string {
    if (record.type === null) {
      return this.i18n.instant('seo.emptyValue');
    }
    return record.type_label || this.typeLabels()[record.type] || String(record.type);
  }

  activeValue(record: SeoRedirect): 1 | 0 {
    return record.is_active ? 1 : 0;
  }

  emptyValue(): string {
    return this.i18n.instant('seo.emptyValue');
  }

  private load(id: number): Observable<unknown> {
    this.refreshing.set(this.record() !== null);
    if (this.record() === null) {
      this.status.set('loading');
    }

    return this.api.showRedirect(id).pipe(
      tap((record) => {
        this.refreshing.set(false);
        if (!record) {
          this.record.set(null);
          this.status.set('not-found');
          return;
        }
        this.record.set(record);
        this.status.set('ready');
      }),
      catchError((error: ApiError) => {
        this.refreshing.set(false);
        // Classified from the **HTTP status**. The body of this particular 404
        // has no `statusCode` at all, so a body-driven branch would fall
        // through to the generic error state.
        if (error.statusCode === 404) {
          this.record.set(null);
          this.status.set('not-found');
          return of(undefined);
        }

        this.errorMessage.set(error.message || 'errors.generic');
        this.status.set('error');
        return of(undefined);
      }),
    );
  }
}
