import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ServiceCaseKindValues } from '@domain/enums/service-case-kind';
import { ServiceCaseStatusValues } from '@domain/enums/service-case-status';
import {
  DataTableComponent,
  DataTableColumn,
} from '@shared/components/data-table/data-table.component';
import { DataTableCellDirective } from '@shared/components/data-table/data-table-cell.directive';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import {
  FilterBarComponent,
  FilterDefinition,
} from '@shared/components/filter-bar/filter-bar.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { ListPageController } from '@shared/utils/list-page';
import { OperationsApiService } from './operations-api.service';
import { OPERATIONS_FILTER_SPEC, OperationsFilters, ServiceCase } from './operations.models';

@Component({
  selector: 'app-operations-case-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    TranslatePipe,
    DataTableComponent,
    DataTableCellDirective,
    EntityCardComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    FilterBarComponent,
    LoadingBlockComponent,
    StatusChipComponent,
  ],
  templateUrl: './operations-case-list.component.html',
})
export class OperationsCaseListComponent {
  private readonly api = inject(OperationsApiService);
  private readonly i18n = inject(I18nService);
  readonly list = new ListPageController<ServiceCase, OperationsFilters>({
    fetch: (query) => this.api.listRecords(query),
    filters: OPERATIONS_FILTER_SPEC,
  });
  readonly pageSizes = [15, 30, 60, 100];
  readonly columns = translatedComputed<readonly DataTableColumn<ServiceCase>[]>(() => [
    {
      key: 'tenant_name',
      header: this.i18n.instant('operations.store'),
      reference: (row) => ({ type: 'tenant', id: row.tenant_id }),
      referenceName: (row) => row.tenant_name,
    },
    {
      key: 'vendor_name',
      header: this.i18n.instant('operations.vendor'),
      reference: (row) => ({ type: 'vendor', id: row.vendor_id }),
      referenceName: (row) => row.vendor_name,
    },
    { key: 'title', header: this.i18n.instant('operations.caseTitle'), cell: (row) => row.title },
    { key: 'status', header: this.i18n.instant('operations.caseStatus') },
    {
      key: 'owner_name',
      header: this.i18n.instant('operations.owner'),
      reference: (row) => ({ type: 'tenant-admin', id: row.owner_id }),
      referenceName: (row) => row.owner_name,
    },
    { key: 'actions', header: this.i18n.instant('table.columns.actions') },
  ]);
  readonly statusLabels = translatedComputed(() =>
    Object.fromEntries(
      ServiceCaseStatusValues.map((value) => [
        value,
        this.i18n.instant(`operations.status.${value}`),
      ]),
    ),
  );
  readonly filters = translatedComputed<readonly FilterDefinition[]>(() => [
    {
      key: 'case_status',
      label: this.i18n.instant('operations.caseStatus'),
      options: ServiceCaseStatusValues.map((value) => ({
        value,
        label: this.i18n.instant(`operations.status.${value}`),
      })),
    },
    {
      key: 'kind',
      label: this.i18n.instant('operations.category'),
      options: ServiceCaseKindValues.map((value) => ({
        value,
        label: this.i18n.instant(`operations.kind.${value}`),
      })),
    },
  ]);
  readonly caseLink = (record: ServiceCase): (string | number)[] => [
    '/marketplace-operations',
    record.id,
  ];
}
