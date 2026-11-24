import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAX_PAGE_SIZE } from '@cartjoin/dashboard-core/pagination';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { FaqListItem } from '@domain/models/faq.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import {
  FaqReorderDialogApi,
  FaqReorderDialogComponent,
  FaqReorderDialogData,
} from './faq-reorder-dialog.component';

describe('FaqReorderDialogComponent', () => {
  let fixture: ComponentFixture<FaqReorderDialogComponent>;
  let api: StubApi;
  let closed: (boolean | undefined)[];

  beforeEach(async () => {
    api = new StubApi();
    closed = [];

    await TestBed.configureTestingModule({
      imports: [FaqReorderDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            api,
            tenantId: 3,
            tenantSource: () => of(emptyPage()),
            categorySource: () => of(emptyPage()),
          } satisfies FaqReorderDialogData,
        },
        { provide: MatDialogRef, useValue: { close: (value?: boolean) => closed.push(value) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FaqReorderDialogComponent);
    fixture.detectChanges();
  });

  it('loads the tenant FAQs in stored sort_order, not the list default', () => {
    expect(api.queries).toEqual([
      { tenantId: 3, per_page: MAX_PAGE_SIZE, sort: { field: 'sort_order', direction: 'asc' } },
    ]);
    expect(fixture.componentInstance.items().length).toBe(3);
  });

  it('loads all API pages before enabling changes to the order', () => {
    api.pageCount = 2;
    fixture.componentInstance.load();

    expect(api.queries.at(-1)).toMatchObject({ tenantId: 3, page: 2 });
    expect(fixture.componentInstance.items().map((item) => item.id)).toEqual([1, 2, 3, 4]);
  });

  it('narrows the loaded set when a category is picked', () => {
    fixture.componentInstance.onCategoryChange(8);

    expect(api.queries.at(-1)).toEqual({
      tenantId: 3,
      faqCategoryId: 8,
      per_page: MAX_PAGE_SIZE,
      sort: { field: 'sort_order', direction: 'asc' },
    });
  });

  it('clears the category when the tenant changes', () => {
    fixture.componentInstance.onCategoryChange(8);
    fixture.componentInstance.onTenantChange(7);

    expect(fixture.componentInstance.categoryId()).toBeNull();
    // No stale faqCategoryId from the previous tenant.
    expect(api.queries.at(-1)).toEqual({
      tenantId: 7,
      per_page: MAX_PAGE_SIZE,
      sort: { field: 'sort_order', direction: 'asc' },
    });
  });

  it('keeps Save inert until something is actually moved', () => {
    expect(fixture.componentInstance.pendingOrder()).toBeNull();

    fixture.componentInstance.onOrderChange([3, 1, 2]);

    expect(fixture.componentInstance.pendingOrder()).toEqual([3, 1, 2]);
  });

  it('sends the ordered ids and closes with true on success', () => {
    fixture.componentInstance.onOrderChange([3, 1, 2]);
    fixture.componentInstance.save();

    expect(api.reordered).toEqual([[3, 1, 2]]);
    expect(closed).toEqual([true]);
  });

  it('keeps the dragged order on screen when the save fails', () => {
    api.reorderFails = true;
    fixture.componentInstance.onOrderChange([3, 1, 2]);
    fixture.componentInstance.save();

    expect(closed).toEqual([]);
    expect(fixture.componentInstance.saveError()).toBe('Reorder rejected');
    expect(fixture.componentInstance.items().length).toBe(3);
    expect(fixture.componentInstance.pendingOrder()).toEqual([3, 1, 2]);
  });

  it('reloads for a newly picked tenant and drops the previous pending order', () => {
    fixture.componentInstance.onOrderChange([3, 1, 2]);

    fixture.componentInstance.onTenantChange(7);

    expect(api.queries.at(-1)).toEqual({
      tenantId: 7,
      per_page: MAX_PAGE_SIZE,
      sort: { field: 'sort_order', direction: 'asc' },
    });
    // Ids from tenant 3 must not survive into a save against tenant 7.
    expect(fixture.componentInstance.pendingOrder()).toBeNull();
  });

  it('waits at the picker instead of loading when no tenant is prefilled', async () => {
    TestBed.resetTestingModule();
    const pickerApi = new StubApi();
    await TestBed.configureTestingModule({
      imports: [FaqReorderDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            api: pickerApi,
            tenantId: null,
            tenantSource: () => of(emptyPage()),
            categorySource: () => of(emptyPage()),
          } satisfies FaqReorderDialogData,
        },
        { provide: MatDialogRef, useValue: { close: () => undefined } },
      ],
    }).compileComponents();

    const picker = TestBed.createComponent(FaqReorderDialogComponent);
    picker.detectChanges();

    expect(pickerApi.queries).toEqual([]);
    expect(picker.componentInstance.loading()).toBe(false);
  });
});

function emptyPage() {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}

class StubApi implements FaqReorderDialogApi {
  readonly queries: unknown[] = [];
  readonly reordered: (readonly number[])[] = [];
  reorderFails = false;
  pageCount = 1;

  listRecords(query: {
    tenantId: number;
    faqCategoryId?: number;
    page?: number;
    per_page: number;
    sort: { field: string; direction: 'asc' | 'desc' };
  }): Observable<Paginated<FaqListItem> | undefined> {
    this.queries.push(query);
    if (query.page === 2) {
      return of({
        items: [faqRow(4, 'Fourth')],
        pagination: {
          total: 4,
          per_page: MAX_PAGE_SIZE,
          current_page: 2,
          last_page: 2,
          from: 4,
          to: 4,
        },
      });
    }
    return of({
      items: [faqRow(1, 'First'), faqRow(2, 'Second'), faqRow(3, 'Third')],
      pagination: {
        total: this.pageCount === 2 ? 4 : 3,
        per_page: MAX_PAGE_SIZE,
        current_page: 1,
        last_page: this.pageCount,
        from: 1,
        to: 3,
      },
    });
  }

  reorder(ids: readonly number[]): Observable<unknown> {
    if (this.reorderFails) {
      return throwError(() => ({ statusCode: 422, message: 'Reorder rejected' }) as ApiError);
    }
    this.reordered.push(ids);
    return of(undefined);
  }
}

function faqRow(id: number, question: string): FaqListItem {
  return {
    id,
    faq_category_id: 8,
    question,
    answer: 'Answer body.',
    sort_order: id,
    faq_category: { id: 8, name: 'Payments' },
    tenant_id: 3,
    tenant_name: 'Palm Basket',
    is_active: 1,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-02T09:12:00+00:00',
  };
}
