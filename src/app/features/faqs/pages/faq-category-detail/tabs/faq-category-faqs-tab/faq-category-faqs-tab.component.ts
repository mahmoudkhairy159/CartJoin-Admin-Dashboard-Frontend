import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { FaqListComponent } from '../../../faq-list/faq-list.component';

/**
 * The FAQs owned by one category, rendered by the same list screen the `/faqs`
 * route uses — pinned to the category (and its tenant) so both columns and
 * filters collapse away. Mirrors `GeoTaxesTabComponent`.
 */
@Component({
  selector: 'app-faq-category-faqs-tab',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FaqListComponent],
  template: `<app-faq-list
    [scopedCategoryId]="categoryId()"
    [scopedTenantId]="tenantId()"
  />`,
})
export class FaqCategoryFaqsTabComponent {
  readonly categoryId = input.required<number>();
  readonly tenantId = input<number | null>(null);
}
