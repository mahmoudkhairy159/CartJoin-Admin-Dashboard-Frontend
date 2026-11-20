import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { SkeletonComponent } from '@shared/components/skeleton/skeleton.component';

/** List/form loading placeholder: token skeleton with a screen-reader status label. */
@Component({
  selector: 'app-loading-block',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent],
  template: `
    <div class="app-loading-block" role="status">
      <!-- Skeleton is the visual; the label is for assistive tech (DESIGN.md §6). -->
      <p class="cdk-visually-hidden">{{ label() }}</p>
      <app-skeleton [repeat]="repeat()" />
    </div>
  `,
})
export class LoadingBlockComponent {
  readonly label = input.required<string>();
  readonly repeat = input(5);
}
