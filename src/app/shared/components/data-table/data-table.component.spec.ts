import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Sort } from '@angular/material/sort';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { Paginated } from '@core/models/paginated.model';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { DataTableCellDirective } from './data-table-cell.directive';
import {
  DataTableActionsDirective,
  DataTableColumn,
  DataTableComponent,
  DataTableSort,
  DataTableTitleDirective,
} from './data-table.component';

interface Row {
  id: number;
  name: string;
  email: string;
}

describe('DataTableComponent', () => {
  let fixture: ComponentFixture<DataTableComponent<Row>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DataTableComponent, DataTableHostComponent],
      providers: [provideNoopAnimations()],
    }).compileComponents();

    fixture = TestBed.createComponent(DataTableComponent<Row>);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('data', page);
    fixture.detectChanges();
  });

  it('renders configured columns and row values', () => {
    const text = textContent();

    expect(text).toContain('Name');
    expect(text).toContain('Email');
    expect(text).toContain('Platform Admin');
    expect(text).toContain('admin@example.com');
  });

  it('right-aligns columns declared with align=end, header and cells alike', () => {
    fixture.componentRef.setInput('columns', [
      { key: 'id', header: 'ID', align: 'end' as const },
      ...columns,
    ]);
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('th.mat-column-id');
    const cell = fixture.nativeElement.querySelector('td.mat-column-id');
    expect(header.classList).toContain('app-datatable__cell--end');
    expect(cell.classList).toContain('app-datatable__cell--end');
  });

  it('pins columns declared with stickyEnd inside the horizontal scroll container', () => {
    fixture.componentRef.setInput(
      'columns',
      columns.map((column) => (column.key === 'email' ? { ...column, stickyEnd: true } : column)),
    );
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('th.mat-column-email');
    const cell = fixture.nativeElement.querySelector('td.mat-column-email');
    expect(header.classList).toContain('app-datatable__cell--sticky-end');
    expect(cell.classList).toContain('app-datatable__cell--sticky-end');
    expect(header.classList).toContain('mat-mdc-table-sticky');
    expect(header.style.right).toBe('0px');
  });

  it('names the table for screen readers and scopes its header cells', () => {
    fixture.componentRef.setInput('tableLabel', 'Administrators');
    fixture.detectChanges();

    const table = fixture.nativeElement.querySelector('table[mat-table]');
    expect(table.getAttribute('aria-label')).toBe('Administrators');
    const headers = table.querySelectorAll('th[mat-header-cell]');
    expect(headers.length).toBeGreaterThan(0);
    headers.forEach((header: Element) => expect(header.getAttribute('scope')).toBe('col'));
  });

  it('renders the Tagus table chrome without its own card when nothing is projected', () => {
    expect(fixture.nativeElement.querySelector('.tagus-mat-table table[mat-table]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('mat-card')).toBeNull();
    expect(fixture.nativeElement.querySelector('mat-card-header')).toBeNull();
  });

  it('renders the projected header title and actions inside the Tagus card header', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.querySelector('mat-card.tagus-card')).not.toBeNull();
    const header = hostFixture.nativeElement.querySelector('mat-card-header');
    expect(header).not.toBeNull();
    expect(header.textContent).toContain('Host table title');
    expect(header.textContent).toContain('Export');
    expect(
      hostFixture.nativeElement.querySelector('.tagus-mat-table table[mat-table]'),
    ).not.toBeNull();
  });

  it('re-emits server-side page and page-size changes from the shared paginator', () => {
    const events: { page: number; per_page: number }[] = [];
    fixture.componentInstance.pageChange.subscribe((event) => events.push(event));

    const paginator = fixture.debugElement.query(By.directive(PaginatorComponent))
      .componentInstance as PaginatorComponent<Row>;
    paginator.onPage({ pageIndex: 1, pageSize: 25, length: 50 });

    expect(events).toEqual([{ page: 2, per_page: 25 }]);
  });

  it('renders a stacked-card layout for the mobile breakpoint', () => {
    const cards = fixture.nativeElement.querySelectorAll('.tagus-table-card');

    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('Platform Admin');
    expect(cards[0].textContent).toContain('admin@example.com');
  });

  it('renders custom markup for a templated column', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    const customCells = hostFixture.nativeElement.querySelectorAll('.custom-name');

    expect(customCells.length).toBe(2);
    expect(customCells[0].textContent).toContain('Profile: Platform Admin');
  });

  it('keeps rendering text cell values for non-templated columns', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    expect(hostFixture.nativeElement.textContent).toContain('Email: admin@example.com');
  });

  it('renders templated and text cells in the stacked-card layout', () => {
    const hostFixture = TestBed.createComponent(DataTableHostComponent);
    hostFixture.detectChanges();

    const card = hostFixture.nativeElement.querySelector('.tagus-table-card');

    expect(card.querySelector('.custom-name')?.textContent).toContain('Profile: Platform Admin');
    expect(card.textContent).toContain('Email: admin@example.com');
  });

  it('renders sort headers only for the declared sortable columns', () => {
    fixture.componentRef.setInput('sortableColumns', ['name']);
    fixture.detectChanges();

    const headers = Array.from(fixture.nativeElement.querySelectorAll('th')) as HTMLElement[];
    // Enabled sort headers expose their container as a button and show the
    // arrow; disabled ones render as plain column headers.
    const nameHeader = headers.find((th) => th.textContent?.includes('Name'));
    const emailHeader = headers.find((th) => th.textContent?.includes('Email'));

    expect(nameHeader?.querySelector('.mat-sort-header-container')?.getAttribute('role')).toBe(
      'button',
    );
    expect(
      nameHeader
        ?.querySelector('.mat-sort-header-container')
        ?.querySelector('.mat-sort-header-arrow'),
    ).not.toBeNull();
    expect(
      emailHeader?.querySelector('.mat-sort-header-container')?.getAttribute('role'),
    ).toBeNull();
    expect(
      emailHeader
        ?.querySelector('.mat-sort-header-container')
        ?.querySelector('.mat-sort-header-arrow'),
    ).toBeNull();
  });

  it('maps Material sort events to server-side sort state, emitting null when cleared', () => {
    const events: (DataTableSort | null)[] = [];
    fixture.componentInstance.sortChange.subscribe((event) => events.push(event));

    fixture.componentInstance.onSort({ active: 'name', direction: 'asc' } as Sort);
    fixture.componentInstance.onSort({ active: 'name', direction: 'desc' } as Sort);
    fixture.componentInstance.onSort({ active: 'name', direction: '' } as Sort);

    expect(events).toEqual([
      { field: 'name', direction: 'asc' },
      { field: 'name', direction: 'desc' },
      null,
    ]);
  });

  it('reflects the sort input as the active Material sort', () => {
    fixture.componentRef.setInput('sortableColumns', ['name']);
    fixture.componentRef.setInput('sort', { field: 'name', direction: 'desc' });
    fixture.detectChanges();

    expect(fixture.componentInstance.matSortDirection()).toBe('desc');
  });
});

const columns: readonly DataTableColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'email', header: 'Email' },
];

const page: Paginated<Row> = {
  items: [{ id: 1, name: 'Platform Admin', email: 'admin@example.com' }],
  pagination: { total: 1, per_page: 10, current_page: 1, last_page: 1, from: 1, to: 1 },
};

@Component({
  standalone: true,
  imports: [
    DataTableComponent,
    DataTableCellDirective,
    DataTableTitleDirective,
    DataTableActionsDirective,
  ],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
      <h2 appDataTableTitle>Host table title</h2>
      <button appDataTableActions type="button">Export</button>
      <ng-template appDataTableCell="name" let-row>
        <strong class="custom-name">Profile: {{ row.name }}</strong>
      </ng-template>
    </app-data-table>
  `,
})
class DataTableHostComponent {
  readonly hostColumns: readonly DataTableColumn<Row>[] = [
    { key: 'name', header: 'Name' },
    { key: 'email', header: 'Email', cell: (row) => `Email: ${row.email}` },
  ];
  readonly hostPage = page;
}

function textContent(): string {
  return document.body.textContent ?? '';
}
