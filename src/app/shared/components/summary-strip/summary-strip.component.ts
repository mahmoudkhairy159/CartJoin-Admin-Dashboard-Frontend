import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The Tagus profile stats row, using existing formatted facts rather than new calculations. */
@Component({
  selector: 'app-summary-strip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="app-summary-strip" [attr.aria-label]="label()">
    <dl><ng-content /></dl>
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
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
    }
    @media (max-width: 767px) {
      dl {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class SummaryStripComponent {
  readonly label = input.required<string>();
}
