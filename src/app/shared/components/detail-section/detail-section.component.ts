import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

/** Tagus personal-info / invoice card anatomy with a semantic section heading. */
@Component({
  selector: 'app-detail-section',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card class="tagus-card mb-25 app-detail-section">
      <mat-card-header>
        <h2 class="mb-0">
          {{ title() }}
          @if (count() !== null) {
            <span>({{ count() }})</span>
          }
        </h2>
        <div class="tagus-card-header-actions">
          <ng-content select="[entityCardActions], [detailSectionActions]" />
        </div>
      </mat-card-header>
      <mat-card-content><ng-content /></mat-card-content>
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    h2 {
      font-size: var(--cj-text-base);
      font-weight: 500;
      overflow-wrap: anywhere;
    }
    mat-card-header {
      gap: 16px;
      margin-block-end: 16px;
      padding: 0;
      align-items: center;
      justify-content: space-between;
    }
  `,
})
export class DetailSectionComponent {
  readonly title = input.required<string>();
  readonly count = input<number | null>(null);
}
