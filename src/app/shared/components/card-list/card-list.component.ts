import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  contentChildren,
  input,
} from '@angular/core';

import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { CardListItemDirective } from './card-list-item.directive';

/**
 * The shared "related records roster" chrome: a Tagus entity card holding a
 * grid of compact summary cards with a leading empty state and a trailing
 * read-only hint. Feature templates project each item's body via
 * `ng-template[cardListItem]` — the grid, card surface, empty state and hint
 * styling are defined once here (plus the projected `.app-card-list__meta`
 * row styles in `styles/_card-list.scss`).
 *
 * Extracted from the near-identical vendor tenant roster and shipping-provider
 * tenant binding roster; tenant owners roster uses the same chrome too.
 */
@Component({
  selector: 'app-card-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, EntityCardComponent, EmptyStateComponent],
  template: `
    <app-entity-card [title]="title()" [count]="resolvedCount()">
      @if (items().length === 0) {
        <app-empty-state
          [icon]="emptyIcon()"
          [title]="emptyTitle()"
          [description]="emptyDescription() ?? ''"
        />
      } @else if (itemTemplate(); as itemTemplate) {
        <ul class="app-card-list">
          @for (item of items(); track itemIndex($index, item)) {
            <li class="app-card-list__item">
              <ng-container
                [ngTemplateOutlet]="itemTemplate"
                [ngTemplateOutletContext]="{ $implicit: item, index: $index }"
              />
            </li>
          }
        </ul>
        @if (hint(); as hintText) {
          <p class="app-card-list__hint">{{ hintText }}</p>
        }
      }
    </app-entity-card>
  `,
  styles: `
    .app-card-list {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 12px;
    }

    .app-card-list__item {
      padding: 14px;
      border: 1px solid var(--appHairlineColor);
      border-radius: var(--appRadiusControl);
      background: var(--appTintFillColor);
    }

    .app-card-list__hint {
      margin: 14px 0 0;
      color: var(--paragraphColor);
      font-size: var(--cj-text-sm);
    }
  `,
})
export class CardListComponent {
  readonly title = input.required<string>();
  /** The row set; may be empty — the empty state takes over. */
  readonly items = input<readonly unknown[]>([]);
  /** Card-header total; `null` hides the count. Defaults to the row count. */
  readonly count = input<number | null | undefined>(undefined);
  readonly emptyIcon = input('ri-inbox-line');
  readonly emptyTitle = input.required<string>();
  readonly emptyDescription = input<string | null>(null);
  /** Translated read-only hint under the grid; hidden when absent. */
  readonly hint = input<string | null>(null);

  private readonly itemTemplates = contentChildren(CardListItemDirective);

  readonly itemTemplate = computed<TemplateRef<unknown> | null>(
    () => this.itemTemplates()[0]?.template ?? null,
  );

  /** Card-header total: the explicit count wins; otherwise rows render only when non-empty. */
  readonly resolvedCount = computed<number | null>(() => {
    const explicit = this.count();
    if (explicit !== undefined) {
      return explicit;
    }
    return this.items().length > 0 ? this.items().length : null;
  });

  itemIndex(index: number, item: unknown): unknown {
    const id = (item as Record<string, unknown> | null)?.['id'];
    return typeof id === 'number' || typeof id === 'string' ? id : index;
  }
}
