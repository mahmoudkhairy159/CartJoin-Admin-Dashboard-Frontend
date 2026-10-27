import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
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
import { FaqCategoryDetail } from '@domain/models/faq.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import {
  DetailTabContentDirective,
  DetailTabDescriptor,
  DetailTabsComponent,
} from '@shared/components/detail-tabs/detail-tabs.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { createResourceActions, ResourceActionTarget } from '@shared/utils/resource-actions';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { FAQ_CATEGORY_PERMISSIONS } from '../../faq-categories.permissions';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';
import { FAQ_FILTER_SPEC } from '../../models/faq-filters.model';
import { FaqCategoriesApiService } from '../../services/faq-categories-api.service';
import { faqCategoryStatusLabels } from '../faq-category-list-view';
import { FaqCategoryFaqsTabComponent } from './tabs/faq-category-faqs-tab/faq-category-faqs-tab.component';

/** Delete prompts interpolate the FAQ count alongside the name. */
interface FaqCategoryActionTarget extends ResourceActionTarget {
  count: number;
}

@Component({
  selector: 'app-faq-category-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EntityLinkComponent,
    RouterLink,
    TranslatePipe,
    ActionButtonComponent,
    DetailHeaderComponent,
    DetailPageComponent,
    DetailTabsComponent,
    DetailTabContentDirective,
    FaqCategoryFaqsTabComponent,
    HasPermissionDirective,
    InfoCardComponent,
    LocalDateTimePipe,
    StatusChipComponent,
  ],
  templateUrl: './faq-category-detail.component.html',
  styleUrl: './faq-category-detail.component.scss',
})
export class FaqCategoryDetailComponent {
  private readonly api = inject(FaqCategoriesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = FAQ_CATEGORY_PERMISSIONS;
  private readonly actions = createResourceActions<FaqCategoryActionTarget>({
    i18nPrefix: 'faqCategories',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
    deleteBodyParams: (target) => ({ name: target.label ?? '', count: target.count }),
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<FaqCategoryDetail | null>(null);
  readonly togglingId = this.actions.togglingId;
  readonly statusLabels = translatedComputed(() => faqCategoryStatusLabels(this.i18n));
  readonly englishName = computed(() => {
    const current = this.record();
    return current ? translationField(current.translations, 'en', 'name') : '';
  });
  readonly arabicName = computed(() => {
    const current = this.record();
    return current ? translationField(current.translations, 'ar', 'name') : '';
  });
  readonly englishSlug = computed(() => {
    const current = this.record();
    return current ? translationField(current.translations, 'en', 'slug') : '';
  });
  readonly arabicSlug = computed(() => {
    const current = this.record();
    return current ? translationField(current.translations, 'ar', 'slug') : '';
  });

  readonly detailTabs = computed<readonly DetailTabDescriptor[]>(() => [
    { id: 'overview', labelKey: 'faqCategories.tabs.overview', icon: 'ri-stack-line' },
    {
      id: 'faqs',
      labelKey: 'faqCategories.tabs.faqs',
      icon: 'ri-question-answer-line',
      permission: FAQ_PERMISSIONS.show,
      count: this.record()?.faqs_count ?? null,
    },
  ]);

  /** Clears the embedded FAQ list's query params when switching tabs. */
  readonly embeddedListFilterSpecs = [FAQ_FILTER_SPEC];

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
    void this.router.navigate(['/faq-categories']);
  }

  editLink(record: FaqCategoryDetail): (string | number)[] {
    return ['/faq-categories', record.id, 'edit'];
  }

  private actionTarget(record: FaqCategoryDetail): FaqCategoryActionTarget {
    return {
      id: record.id,
      label: record.name,
      is_active: record.is_active,
      count: record.faqs_count ?? 0,
    };
  }

  toggleActive(record: FaqCategoryDetail): void {
    this.actions.toggleActive(this.actionTarget(record), {
      onSuccess: () => this.reload(),
      onError: (error) => this.handleMutationNotFound(error),
    });
  }

  confirmDelete(record: FaqCategoryDetail): void {
    this.actions.confirmDelete(this.actionTarget(record), {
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

  private handleMutationNotFound(error: ApiError): boolean {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.record.set(null);
      return true;
    }
    return false;
  }
}
