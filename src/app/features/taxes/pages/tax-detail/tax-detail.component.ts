import {
  DetailTabsComponent,
  DetailTabContentDirective,
} from '@shared/components/detail-tabs/detail-tabs.component';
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
import { TaxDetail } from '@domain/models/tax.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DetailHeaderComponent } from '@shared/components/detail-header/detail-header.component';
import { DetailPageComponent } from '@shared/components/detail-page/detail-page.component';
import { InfoCardComponent } from '@shared/components/info-card/info-card.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import { PageStatus } from '@shared/utils/page-status';
import { createResourceActions, ResourceActionTarget } from '@shared/utils/resource-actions';
import { numericRouteId } from '@shared/utils/route-params';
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
    LocalDateTimePipe,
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
  private readonly reloadRequest = new Subject<void>();

  readonly permissions = TAX_PERMISSIONS;
  private readonly actions = createResourceActions<TaxActionTarget>({
    i18nPrefix: 'taxes',
    mutations: {
      destroy: (id) => this.api.destroy(id),
      toggleActive: (id) => this.api.toggleActive(id),
    },
    deleteBodyParams: (target) => ({ code: target.code, name: target.label ?? '' }),
  });

  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly errorMessage = signal('errors.generic');
  readonly record = signal<TaxDetail | null>(null);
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
