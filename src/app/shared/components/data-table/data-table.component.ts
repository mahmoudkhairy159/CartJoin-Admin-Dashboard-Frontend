import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  contentChildren,
  input,
  output,
} from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';

import { Paginated } from '@core/models/paginated.model';
import { DataTableCellContext, DataTableCellDirective } from './data-table-cell.directive';

export interface DataTableColumn<T extends object> {
  key: string;
  header: string;
  cell?: (row: T) => string | number | null | undefined;
}

export interface DataTablePageEvent {
  page: number;
  per_page: number;
}

@Component({
  selector: 'app-data-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, MatTableModule, MatPaginatorModule],
  template: `
    <div class="data-table">
      <table mat-table [dataSource]="items()" class="data-table__table">
        @for (column of columns(); track column.key) {
          <ng-container [matColumnDef]="column.key">
            <th mat-header-cell *matHeaderCellDef>{{ column.header }}</th>
            <td mat-cell *matCellDef="let row">
              @if (cellTemplate(column); as template) {
                <ng-container
                  [ngTemplateOutlet]="template"
                  [ngTemplateOutletContext]="cellContext(row)"
                />
              } @else {
                {{ value(row, column) }}
              }
            </td>
          </ng-container>
        }

        <tr mat-header-row *matHeaderRowDef="columnKeys()"></tr>
        <tr mat-row *matRowDef="let row; columns: columnKeys()"></tr>
      </table>

      <div class="data-table-cards">
        @for (row of items(); track trackRow($index, row)) {
          <article class="data-table-card">
            @for (column of columns(); track column.key) {
              <div class="data-table-card__field">
                <span class="data-table-card__label">{{ column.header }}</span>
                <span class="data-table-card__value">
                  @if (cellTemplate(column); as template) {
                    <ng-container
                      [ngTemplateOutlet]="template"
                      [ngTemplateOutletContext]="cellContext(row)"
                    />
                  } @else {
                    {{ value(row, column) }}
                  }
                </span>
              </div>
            }
          </article>
        }
      </div>

      @if (data(); as page) {
        <mat-paginator
          [length]="page.pagination.total"
          [pageIndex]="page.pagination.current_page - 1"
          [pageSize]="page.pagination.per_page"
          [pageSizeOptions]="pageSizeOptions()"
          (page)="onPage($event)"
        />
      }
    </div>
  `,
  styles: `
    .data-table {
      display: grid;
      gap: var(--app-space-4);
      overflow: hidden;
      background: var(--app-color-surface);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
    }

    .data-table__table {
      width: 100%;
    }

    th {
      color: var(--app-color-muted);
      font-size: 0.8125rem;
      font-weight: 700;
      text-transform: uppercase;
    }

    td,
    th {
      border-bottom-color: var(--app-color-border);
    }

    .data-table-cards {
      display: none;
      gap: var(--app-space-3);
      padding: var(--app-space-3);
    }

    .data-table-card {
      display: grid;
      gap: var(--app-space-3);
      padding: var(--app-space-4);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-sm);
      background: var(--app-color-surface);
    }

    .data-table-card__field {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--app-space-3);
    }

    .data-table-card__label {
      color: var(--app-color-muted);
      font-size: 0.8125rem;
      font-weight: 700;
    }

    .data-table-card__value {
      min-width: 0;
      text-align: end;
      overflow-wrap: anywhere;
    }

    @media (max-width: 767px) {
      .data-table__table {
        display: none;
      }

      .data-table-cards {
        display: grid;
      }
    }
  `,
})
export class DataTableComponent<T extends object> {
  readonly columns = input.required<readonly DataTableColumn<T>[]>();
  readonly data = input<Paginated<T> | null>(null);
  readonly pageSizeOptions = input<readonly number[]>([10, 25, 50]);
  readonly pageChange = output<DataTablePageEvent>();
  readonly cellTemplates = contentChildren(DataTableCellDirective);

  readonly items = computed(() => this.data()?.items ?? []);
  readonly columnKeys = computed(() => this.columns().map((column) => column.key));
  readonly cellTemplatesByKey = computed(
    () =>
      new Map(
        this.cellTemplates().map((cellTemplate) => [
          cellTemplate.columnKey(),
          cellTemplate.template,
        ]),
      ),
  );

  onPage(event: PageEvent): void {
    this.pageChange.emit({ page: event.pageIndex + 1, per_page: event.pageSize });
  }

  value(row: T, column: DataTableColumn<T>): string | number {
    const rawValue = column.cell ? column.cell(row) : readProperty(row, column.key);
    return rawValue ?? '';
  }

  cellTemplate(column: DataTableColumn<T>): TemplateRef<DataTableCellContext> | null {
    return this.cellTemplatesByKey().get(column.key) ?? null;
  }

  cellContext(row: T): DataTableCellContext<T> {
    return { $implicit: row, row };
  }

  trackRow(index: number, row: T): unknown {
    return readProperty(row, 'id') ?? index;
  }
}

function readProperty<T extends object>(row: T, key: string): string | number | null | undefined {
  const value = (row as Record<string, unknown>)[key];
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}
