import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { FaqListItem } from '@domain/models/faq.model';
import { FaqReorderListComponent } from './faq-reorder-list.component';

describe('FaqReorderListComponent', () => {
  let fixture: ComponentFixture<FaqReorderListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FaqReorderListComponent],
      providers: [provideNoopAnimations()],
    }).compileComponents();

    fixture = TestBed.createComponent(FaqReorderListComponent);
    fixture.componentRef.setInput('items', rows);
    fixture.componentRef.setInput('handleLabel', 'Drag to reorder');
    fixture.detectChanges();
  });

  it('renders one draggable row per FAQ', () => {
    const cards = fixture.nativeElement.querySelectorAll('.faq-reorder__item');
    expect(cards.length).toBe(rows.length);
    expect(cards[0].textContent).toContain('First question');
  });

  it('reflects a later items change', () => {
    fixture.componentRef.setInput('items', [rows[0]]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.faq-reorder__item').length).toBe(1);
  });

  it('emits the reordered ids after a drop', () => {
    const emitted: (readonly number[])[] = [];
    fixture.componentInstance.orderChange.subscribe((ids: readonly number[]) => emitted.push(ids));

    fixture.componentInstance.drop(0, 2);

    expect(emitted).toEqual([[2, 3, 1]]);
  });

  it('ignores a drop while the host is saving', () => {
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    const emitted: (readonly number[])[] = [];
    fixture.componentInstance.orderChange.subscribe((ids: readonly number[]) => emitted.push(ids));

    fixture.componentInstance.drop(0, 2);

    expect(emitted).toEqual([]);
  });
});

const rows: FaqListItem[] = [
  faqRow(1, 'First question'),
  faqRow(2, 'Second question'),
  faqRow(3, 'Third question'),
];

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
