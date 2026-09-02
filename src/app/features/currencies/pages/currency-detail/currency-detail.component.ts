import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { EMPTY, Subject, catchError, finalize, of, startWith, switchMap, tap } from 'rxjs';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import {
  CurrencyAdminRelation,
  CurrencyDetail,
  CurrencyTranslationRow,
} from '@domain/models/currency.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { createCurrencyActions } from '../../currency-actions';
import { CURRENCY_PERMISSIONS } from '../../currencies.permissions';
import { CurrenciesApiService } from '../../services/currencies-api.service';
import { currencyStatusLabels } from '../currency-list-view';

interface CurrencyTranslationDisplay {
  locale: string;
  name: string | null;
}

@Component({
  selector: 'app-currency-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EntityLinkComponent,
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
  templateUrl: './currency-detail.component.html',
  styleUrl: './currency-detail.component.scss',
})
export class CurrencyDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  readonly relatedTabs = computed(() => relatedDetailTabs('currency', this.record()?.id));
  private readonly api = inject(CurrenciesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = CURRENCY_PERMISSIONS;
  private readonly actions = createCurrencyActions({
    destroy: (id) => this.api.destroy(id),
    activate: (id) => this.api.activate(id),
    deactivate: (id) => this.api.deactivate(id),
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<CurrencyDetail | null>(null);
  readonly statusChangingId = this.actions.statusChangingId;
  readonly statusLabels = translatedComputed(() => currencyStatusLabels(this.i18n));

  readonly translations = computed<readonly CurrencyTranslationDisplay[]>(() => {
    const current = this.record();
    if (!current) {
      return [];
    }
    const translations = current.translations;
    if (Array.isArray(translations)) {
      return translations.map((entry: CurrencyTranslationRow) => ({
        locale: entry.locale,
        name: entry.name,
      }));
    }
    return Object.entries(translations ?? {}).map(([locale, entry]) => ({
      locale,
      name: entry?.name ?? null,
    }));
  });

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
    void this.router.navigate(['/currencies']);
  }

  editLink(record: CurrencyDetail): (string | number)[] {
    return ['/currencies', record.id, 'edit'];
  }

  changeStatus(record: CurrencyDetail): void {
    this.actions.changeStatus(record, {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmDelete(record: CurrencyDetail): void {
    this.actions.confirmDelete(record, {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  adminName(admin: CurrencyAdminRelation | null | undefined, id: number | null): string {
    if (!admin) {
      return id == null ? this.i18n.instant('currencies.emptyValue') : `#${id}`;
    }
    return (
      admin.name ||
      admin.username ||
      admin.email ||
      (admin.id ? `#${admin.id}` : this.i18n.instant('currencies.emptyValue'))
    );
  }

  localeLabel(locale: string): string {
    return this.i18n.instant(`currencies.form.locales.${locale}`);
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

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }
}
