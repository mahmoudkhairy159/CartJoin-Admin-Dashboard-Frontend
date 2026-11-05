import { Directive, TemplateRef, inject, input } from '@angular/core';

/**
 * Marks a projected `ng-template` as one summary-card item of
 * `app-card-list`. The context provides the row as `$implicit` plus its
 * zero-based `index`, mirroring the data-table cell directive's ergonomics.
 */
@Directive({
  selector: 'ng-template[cardListItem]',
  standalone: true,
})
export class CardListItemDirective {
  readonly template = inject(TemplateRef);
  /** Reserved for keyed filtering; features key their own rows today. */
  readonly cardListItem = input<string | null>(null);
}
