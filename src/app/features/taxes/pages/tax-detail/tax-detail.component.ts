import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
import { TechnicalDetailsComponent } from '@shared/components/technical-details/technical-details.component';
import { SummaryStripComponent } from '@shared/components/summary-strip/summary-strip.component';
import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { TaxDetail } from '@domain/models/tax.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { createResourceActions, ResourceActionTarget } from '@shared/utils/resource-actions';
import { translationField } from '@shared/utils/translations';
import { TAX_PERMISSIONS } from '../../taxes.permissions';
import { TaxesApiService } from '../../services/taxes-api.service';
import { taxStatusLabels } from '../tax-list-view';

/** Delete prompts interpolate the tax code, not the display name. */
interface TaxActionTarget extends ResourceActionTarget {
  code: string;
}

@Component({
  selector: 'app-tax-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RelativeDateComponent,
    TechnicalDetailsComponent,
    SummaryStripComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './tax-detail.component.html',
  styleUrl: './tax-detail.component.scss',
})
export class TaxDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(TaxesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);

  readonly permissions = TAX_PERMISSIONS;

  private readonly detail = createDetailPage<TaxDetail>({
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

  private readonly actions = createResourceActions<TaxActionTarget>({
    i18nPrefix: 'taxes',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
    deleteBodyParams: (target) => ({ code: target.code, name: target.label ?? '' }),
  });

  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => taxStatusLabels(this.i18n));
  readonly englishName = computed(() => {
    const current = this.record();
    return current ? translationField(current.translations, 'en', 'name') : '';
  });
  readonly arabicName = computed(() => {
    const current = this.record();
    return current ? translationField(current.translations, 'ar', 'name') : '';
  });

  backToList(): void {
    void this.router.navigate(['/taxes']);
  }

  editLink(record: TaxDetail): (string | number)[] {
    return ['/taxes', record.id, 'edit'];
  }

  private actionTarget(record: TaxDetail): TaxActionTarget {
    return { id: record.id, label: record.name, is_active: record.is_active, code: record.code };
  }

  toggleActive(record: TaxDetail): void {
    this.actions.toggleActive(this.actionTarget(record), {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmDelete(record: TaxDetail): void {
    this.actions.confirmDelete(this.actionTarget(record), {
      onSuccess: () => this.backToList(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
