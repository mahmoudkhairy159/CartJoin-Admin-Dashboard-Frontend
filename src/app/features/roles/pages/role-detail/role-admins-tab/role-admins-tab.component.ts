import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { AdministratorListItem } from '@domain/models/admin.model';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableColumn,
  DataTableComponent,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { emptyPaginated, positiveIntegerQueryValue } from '@shared/utils/list-query';
import { entityCommands } from '@shared/utils/entity-destinations';
import { AdminsApiService } from '@features/admins/services/admins-api.service';

type AdminsStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The "Administrators" tab of the role detail page. Lives inside
 * `matTabContent`, so it is only constructed once the tab is first opened, and
 * owns its own fetch cycle against `GET /admins?roleId=` (the admins index
 * filter, server-side paginated like every other list in the app).
 *
 * The pager rides the host route's `page`/`per_page` query params so a paged
 * admins view stays shareable; the tab itself is selected via `?tab=admins`,
 * which this component reads to decide whether a param change is its concern.
 */
@Component({
  selector: 'app-role-admins-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    DataTableComponent,
    DataTableCellDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    StatusChipComponent,
    UserInfoComponent,
  ],
  templateUrl: './role-admins-tab.component.html',
  styleUrl: './role-admins-tab.component.scss',
})
export class RoleAdminsTabComponent implements OnInit {
  /** The role whose admins are listed; changing it resets and refetches. */
  readonly roleId = input.required<number>();

  /** Emits the loaded page total (0 included), or null when reset/unloaded. */
  readonly totalChange = output<number | null>();

  private readonly adminsApi = inject(AdminsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  readonly status = signal<AdminsStatus>('idle');
  readonly errorMessage = signal('errors.generic');
  readonly page = signal<Paginated<AdministratorListItem> | null>(null);
  private readonly pagerQuery = signal<{ page: number; per_page: number }>({
    page: 1,
    per_page: 10,
  });
  /** Mirrors `?tab=admins`; the pager params only concern this tab. */
  private readonly adminsTabActive = signal(false);
  /**
   * Constructor-time queryParamMap replays fire before the required `roleId`
   * input is bound (input.required throws if read that early), so loads wait
   * for ngOnInit, when inputs are guaranteed set.
   */
  private readonly inputsBound = signal(false);

  readonly activeLabels = translatedComputed<Readonly<Record<0 | 1, string>>>(() => ({
    0: this.i18n.instant('admins.status.inactive'),
    1: this.i18n.instant('admins.status.active'),
  }));
  /** Whole-row destination: each row is an admin, so it opens the admin detail page. */
  readonly rowLinkFor = (row: AdministratorListItem): (string | number)[] | null =>
    entityCommands('admin', row.id);

  readonly columns = translatedComputed<readonly DataTableColumn<AdministratorListItem>[]>(() => {
    return [
      // Every list leads with the record id — see admin-list for the rationale.
      { key: 'id', header: this.i18n.instant('table.columns.id'), align: 'end' },
      { key: 'image', header: this.i18n.instant('imagePreview.column') },
      {
        reference: (row) => ({ type: 'admin', id: row.id }),
        key: 'identity',
        header: this.i18n.instant('admins.list.columns.identity'),
        cell: (admin) => `${admin.name} (${admin.username})`,
      },
      { key: 'email', header: this.i18n.instant('admins.list.columns.email') },
      { key: 'phone', header: this.i18n.instant('admins.list.columns.phone') },
      {
        key: 'is_active',
        header: this.i18n.instant('admins.list.columns.active'),
        cell: (admin) => this.activeLabels()[admin.is_active],
      },
      { key: 'actions', header: this.i18n.instant('admins.list.actions') },
    ];
  });

  constructor() {
    // Moving between two roles keeps the query string, so queryParamMap does
    // not re-emit — reset here or the tab would keep the old role's page.
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.page.set(null);
      this.status.set('idle');
      this.totalChange.emit(null);

      this.loadIfActive();
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.adminsTabActive.set(params.get('tab') === 'admins');
      this.pagerQuery.set({
        page: positiveIntegerQueryValue(params.get('page')) ?? 1,
        per_page: positiveIntegerQueryValue(params.get('per_page')) ?? 10,
      });

      this.loadIfActive();
    });
  }

  ngOnInit(): void {
    this.inputsBound.set(true);
    this.loadIfActive();
  }

  reload(): void {
    this.load();
  }

  applyPage(event: { page: number; per_page: number }): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: event.page, per_page: event.per_page },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Hands off to the admins list with the same role filter already applied. */
  goToFilteredAdmins(): void {
    void this.router.navigate(['/admins'], { queryParams: { roleId: this.roleId() } });
  }

  private loadIfActive(): void {
    if (this.inputsBound() && this.adminsTabActive()) {
      this.load();
    }
  }

  private load(): void {
    const { page, per_page } = this.pagerQuery();
    this.status.set('loading');
    this.adminsApi
      .list({ roleId: this.roleId(), page, per_page })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const nextPage = result ?? emptyPaginated<AdministratorListItem>({ page, per_page });
          this.page.set(nextPage);
          this.totalChange.emit(nextPage.pagination.total);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }
}
