import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { DefinitionListComponent } from '@shared/components/definition-list/definition-list.component';

export interface InfoCardRow {
  label: string;
  value: string | number;
}

/**
 * Titled Tagus personal-info card. Plain rows are data-driven; links, chips,
 * dates and direction-isolated values remain semantic projected rows.
 */
@Component({
  selector: 'app-info-card',
  host: { '[class.app-info-card--untitled]': '!title()' },
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntityCardComponent, DefinitionListComponent],
  template: `
    <app-entity-card [title]="title()">
      <app-definition-list class="app-info-card__rows">
        @for (row of rows(); track $index) {
          <div>
            <dt class="fw-semibold">{{ row.label }}</dt>
            <dd class="gray-color">{{ row.value }}</dd>
          </div>
        }
        <ng-content select="[infoCardRow]" />
      </app-definition-list>
      <ng-content />
    </app-entity-card>
  `,
})
export class InfoCardComponent {
  readonly title = input.required<string>();
  readonly rows = input<readonly InfoCardRow[]>([]);
}
