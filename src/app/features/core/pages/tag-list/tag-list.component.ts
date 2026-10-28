import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  LOCALE_ID,
  Signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import {
  DataTableComponent,
  DataTableSort,
} from '@shared/components/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterBarQuery,
  FilterBarSort,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { TAG_PERMISSIONS } from '../../core.permissions';
import { Tag, TAG_FILTER_SPEC, TagFilters } from '../../models/tag.models';
import { TAG_SORTABLE_COLUMNS } from '../../services/core-query.util';
import { TagsApiService } from '../../services/tags-api.service';
import { createTagActions } from '../../tag-actions';
import { tagColumns, tagFilters, tagSortDefinition, tagStatusLabels } from './tag-list-view';

@Component({
  selector: 'app-tag-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatDividerModule,
    MatMenuModule,
    ActionButtonComponent,
    HasPermissionDirective,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    EntityCardComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './tag-list.component.html',
  styleUrl: './tag-list.component.scss',
})
export class TagListComponent {
  private readonly api = inject(TagsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nService);
  private readonly locale = inject(LOCALE_ID);
  private readonly permissions = inject(PermissionService);
  private readonly session = inject(SessionStore);
  private readonly list = new ListPageController<Tag, TagFilters>(
    {
      fetch: (query) => this.api.listRecords(query),
      filters: TAG_FILTER_SPEC,
    },
    {
      route: this.route,
      router: this.router,
      destroyRef: this.destroyRef,
      injector: this.injector,
    },
  );
  private readonly actions = createTagActions({ destroy: (id) => this.api.destroy(id) });

  readonly permissionsMap = TAG_PERMISSIONS;
  /**
   * Shared with `tagSortParams`, which drops any other field before it reaches
   * the query string — the table's sortable headers and the whitelist the
   * service enforces must not be able to disagree.
   */
  readonly sortableColumns = TAG_SORTABLE_COLUMNS;
  readonly columns = translatedComputed(() => tagColumns(this.i18n, this.locale));
  readonly filterDefinitions = translatedComputed(() => tagFilters(this.i18n));
  readonly sortDefinition = translatedComputed(() => tagSortDefinition(this.i18n));
  readonly statusLabels = translatedComputed(() => tagStatusLabels(this.i18n));
  readonly emptyActionLabel = computed(() =>
    this.permissions.has(this.session.admin()?.role, TAG_PERMISSIONS.create)
      ? this.i18n.instant('tags.actions.create')
      : null,
  );

  get status() {
    return this.list.status;
  }
  get page() {
    return this.list.page;
  }
  get errorMessage() {
    return this.list.errorMessage;
  }
  get sortState() {
    return this.list.sortState;
  }
  get filterQuery(): Signal<FilterBarQuery> {
    return this.list.filterQuery;
  }
  readonly isFiltered = this.list.isFiltered;

  applyFilters(query: FilterBarQuery): void {
    this.list.applyFilters(query);
  }

  applyPage(event: { page: number; per_page: number }): void {
    this.list.applyPage(event);
  }

  applySort(sort: DataTableSort | FilterBarSort | null): void {
    this.list.applySort(sort);
  }

  clearFilters(): void {
    this.list.clearFilters();
  }

  retry(): void {
    this.list.retry();
  }

  create(): void {
    void this.router.navigate(['/tags/new']);
  }

  /** Row destination for the shared table; null when the admin may not open the record. */
  readonly rowLinkFor = (row: Tag): (string | number)[] | null =>
    this.permissions.has(this.session.admin()?.role, TAG_PERMISSIONS.show)
      ? this.detailLink(row)
      : null;

  detailLink(row: Tag): (string | number)[] {
    return ['/tags', row.id];
  }

  editLink(row: Tag): (string | number)[] {
    return ['/tags', row.id, 'edit'];
  }

  confirmDelete(row: Tag): void {
    this.actions.confirmDelete(row, () => this.list.reload());
  }
}
