import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { CopyButtonComponent } from '@shared/components/copy-button/copy-button.component';

/**
 * The Tagus profile stats row, using existing formatted facts rather than new
 * calculations. Pass `recordId` to lead the row with the record's ID (copyable),
 * styled like every other fact — the single home for the ID on detail pages.
 */
@Component({
  selector: 'app-summary-strip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, CopyButtonComponent],
  template: `<section class="app-summary-strip" [attr.aria-label]="label()">
    <dl>
      @if (hasRecordId()) {
        <div class="app-summary-strip__fact app-summary-strip__fact--id" data-testid="record-id">
          <dt>
            <i class="ri-hashtag" aria-hidden="true"></i>
            {{ recordIdLabel() | translate }}
          </dt>
          <dd class="app-summary-strip__id">
            <bdi dir="ltr">{{ recordId() }}</bdi>
            <app-copy-button [value]="recordId()" />
          </dd>
        </div>
      }
      <ng-content />
    </dl>
  </section>`,
  styles: `
    :host {
      display: block;
      min-width: 0;
      margin-block-end: 24px;
    }
    dl {
      margin: 0;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
      gap: 16px;
    }
    .app-summary-strip__id {
      display: flex;
      align-items: center;
      gap: 4px;
      font-family: var(--appFontMono);
      font-variant-numeric: tabular-nums;
    }
    .app-summary-strip__id app-copy-button {
      margin-block: -12px;
    }
    @media (max-width: 575px) {
      dl {
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
        gap: 12px;
      }
    }
  `,
})
export class SummaryStripComponent {
  readonly label = input.required<string>();
  /** When set, the strip opens with a copyable ID fact. */
  readonly recordId = input<string | number | null | undefined>(null);
  /** Translation key for the ID fact (e.g. a UUID reference). */
  readonly recordIdLabel = input('table.columns.id');
  protected readonly hasRecordId = computed(() => {
    const id = this.recordId();
    return id !== null && id !== undefined && id !== '';
  });
}
