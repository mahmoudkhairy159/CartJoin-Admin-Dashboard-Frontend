import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { CopyButtonComponent } from '@shared/components/copy-button/copy-button.component';

/** Native disclosure keeps IDs available without competing with business facts. */
@Component({
  selector: 'app-technical-details',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, CopyButtonComponent],
  template: `<details class="app-technical-details">
    <summary>
      <i class="ri-code-s-slash-line" aria-hidden="true"></i
      >{{ 'detailPresentation.technicalDetails' | translate }}
    </summary>
    <div class="app-technical-details__body">
      @if (recordId() !== null && recordId() !== undefined) {
        <dl class="tagus-dl">
          <div>
            <dt>{{ 'table.columns.id' | translate }}</dt>
            <dd>
              <bdi dir="ltr">{{ recordId() }}</bdi
              ><app-copy-button [value]="recordId()" />
            </dd>
          </div>
        </dl>
      }
      <ng-content />
    </div>
  </details>`,
  styles: `
    :host {
      display: block;
      min-width: 0;
      margin-block: 24px;
    }
    details {
      border: 1px solid var(--appBorderColor);
      border-radius: var(--appRadiusCard);
      background: var(--appSurfaceColor);
    }
    summary {
      min-height: 44px;
      padding: 16px 20px;
      cursor: pointer;
      color: var(--appHeadingColor);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    summary i {
      margin-inline-end: 8px;
    }
    .app-technical-details__body {
      padding: 0 20px 20px;
    }
    dd {
      overflow-wrap: anywhere;
    }
  `,
})
export class TechnicalDetailsComponent {
  readonly recordId = input<string | number | null | undefined>(null);
}
