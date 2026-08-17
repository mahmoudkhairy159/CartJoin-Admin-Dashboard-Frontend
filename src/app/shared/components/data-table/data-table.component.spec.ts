import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { Paginated } from '@core/models/paginated.model';
import { DataTableCellDirective } from './data-table-cell.directive';
import { DataTableColumn, DataTableComponent } from './data-table.component';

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

  it('emits server-side page and page-size changes from the paginator', () => {
    const events: { page: number; per_page: number }[] = [];
    fixture.componentInstance.pageChange.subscribe((event) => events.push(event));

    fixture.componentInstance.onPage({ pageIndex: 1, pageSize: 25, length: 50 });

    expect(events).toEqual([{ page: 2, per_page: 25 }]);
  });

  it('renders a stacked-card layout for the mobile breakpoint', () => {
    const cards = fixture.nativeElement.querySelectorAll('.data-table-card');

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

    const card = hostFixture.nativeElement.querySelector('.data-table-card');

    expect(card.querySelector('.custom-name')?.textContent).toContain('Profile: Platform Admin');
    expect(card.textContent).toContain('Email: admin@example.com');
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
  imports: [DataTableComponent, DataTableCellDirective],
  template: `
    <app-data-table [columns]="hostColumns" [data]="hostPage">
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
