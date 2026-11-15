import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface MoneySummaryRow {
  label: string;
  value: string | null;
  total?: boolean;
}

/** Invoice-style totals. Values remain strings; no arithmetic or currency inference. */
@Component({
  selector: 'app-money-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<dl class="app-money-summary">
    @for (row of rows(); track $index) {
      <div [class.app-money-summary__total]="row.total">
        <dt>{{ row.label }}</dt>
        <dd>
          <bdi dir="ltr" class="app-money">{{ row.value ?? emptyLabel() }}</bdi>
        </dd>
      </div>
    }
    <ng-content />
  </dl>`,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    dl {
      margin: 0;
    }
  `,
})
export class MoneySummaryComponent {
  readonly rows = input<readonly MoneySummaryRow[]>([]);
  readonly emptyLabel = input('—');
}
