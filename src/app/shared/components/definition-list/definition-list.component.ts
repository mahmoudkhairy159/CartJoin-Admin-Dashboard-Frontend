import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export interface DefinitionListRow {
  label: string;
  value: string | number | null | undefined;
  direction?: 'auto' | 'ltr' | 'rtl';
}

/** Definition lists retain semantic dt/dd pairs; complex fields use projection. */
@Component({
  selector: 'app-definition-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<dl class="tagus-dl app-definition-list">
    @for (row of rows(); track $index) {
      <div>
        <dt>{{ row.label }}</dt>
        <dd>
          <bdi [attr.dir]="row.direction ?? 'auto'">{{ row.value ?? emptyLabel() }}</bdi>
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
    dd {
      overflow-wrap: break-word;
      word-break: normal;
      min-width: 0;
    }
  `,
})
export class DefinitionListComponent {
  readonly rows = input<readonly DefinitionListRow[]>([]);
  readonly emptyLabel = input('—');
}
