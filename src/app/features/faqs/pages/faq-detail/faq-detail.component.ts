import { CopyButtonComponent } from '@shared/components/copy-button/copy-button.component';
import { RelativeDateComponent } from '@shared/components/relative-date/relative-date.component';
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
import { FaqDetail } from '@domain/models/faq.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { createDetailPage } from '@shared/utils/detail-page';
import { createResourceActions } from '@shared/utils/resource-actions';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { translationField } from '@shared/utils/translations';
import {
  FaqAccordionComponent,
  FaqAccordionItem,
} from '../../components/faq-accordion/faq-accordion.component';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';
import { FaqsApiService } from '../../services/faqs-api.service';
import { faqStatusLabels } from '../faq-list-view';

@Component({
  selector: 'app-faq-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CopyButtonComponent,
    RelativeDateComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    FaqAccordionComponent,
    HasPermissionDirective,
    InfoCardComponent,
    StatusChipComponent,
  ],
  templateUrl: './faq-detail.component.html',
  styleUrl: './faq-detail.component.scss',
})
export class FaqDetailComponent {
  readonly overviewTabs = [
    { id: 'overview', labelKey: 'relationships.overview', icon: 'ri-information-line' },
  ];
  private readonly api = inject(FaqsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  readonly tenantLookup = inject(TenantLookup);

  readonly permissions = FAQ_PERMISSIONS;
  readonly currentLocale = this.i18n.language;
  readonly localizedQuestion = computed(() => {
    const current = this.record();
    return current
      ? translationField(current.translations, this.currentLocale(), 'question') || current.question
      : '';
  });

  private readonly detail = createDetailPage<FaqDetail>({
    route: this.route,
    fetch: (id) => this.api.preview(id),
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

  private readonly actions = createResourceActions({
    i18nPrefix: 'faqs',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      setActive: (id, active) => this.api.setActive(id, active),
    },
    deleteBodyParams: (target) => ({ question: target.label ?? '' }),
  });

  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => faqStatusLabels(this.i18n));
  /** Both locales, question and answer — the accordion is the page's content. */
  readonly accordionItems = translatedComputed<readonly FaqAccordionItem[]>(() => {
    const current = this.record();
    if (!current) {
      return [];
    }

    return [
      {
        id: 'en',
        question:
          translationField(current.translations, 'en', 'question') ||
          this.i18n.instant('faqs.missingTranslation'),
        answer: translationField(current.translations, 'en', 'answer'),
        eyebrow: this.i18n.instant('faqs.form.locales.en'),
        dir: 'ltr',
        lang: 'en',
      },
      {
        id: 'ar',
        question:
          translationField(current.translations, 'ar', 'question') ||
          this.i18n.instant('faqs.missingTranslation'),
        answer: translationField(current.translations, 'ar', 'answer'),
        eyebrow: this.i18n.instant('faqs.form.locales.ar'),
        dir: 'rtl',
        lang: 'ar',
      },
    ];
  });

  backToList(): void {
    void this.router.navigate(['/faqs']);
  }

  editLink(record: FaqDetail): (string | number)[] {
    return ['/faqs', record.id, 'edit'];
  }

  toggleActive(record: FaqDetail): void {
    this.actions.toggleActive(
      { id: record.id, label: record.question, is_active: record.is_active },
      {
        onSuccess: () => this.reload(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  confirmDelete(record: FaqDetail): void {
    this.actions.confirmDelete(
      { id: record.id, label: record.question, is_active: record.is_active },
      {
        onSuccess: () => this.backToList(),
        onError: (error) => this.handleMutationNotFound(error),
      },
    );
  }

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.detail.markNotFound();
      return true;
    }
    return false;
  }
}
