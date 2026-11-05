import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { relatedDetailTabs } from '@features/relationships/related-detail-tabs';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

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
import { createDetailPage } from '@shared/utils/detail-page';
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
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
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

  readonly permissions = CURRENCY_PERMISSIONS;

  private readonly detail = createDetailPage<CurrencyDetail>({
    route: this.route,
    fetch: (id) => this.api.show(id),
    // Pre-controller behavior: a failed refresh replaces the visible record
    // with the error state instead of keeping stale content.
    errorReplacesContent: true,
  });
  readonly status = this.detail.status;
  readonly refreshing = this.detail.refreshing;
  readonly errorMessage = this.detail.errorMessage;
  readonly record = this.detail.record;

  reload(): void {
    this.detail.reload();
  }

  private readonly actions = createCurrencyActions({
    destroy: (id) => this.api.destroy(id),
    activate: (id) => this.api.activate(id),
    deactivate: (id) => this.api.deactivate(id),
  });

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

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
