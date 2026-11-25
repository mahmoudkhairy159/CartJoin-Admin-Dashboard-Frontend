import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { PRIMARY_OUTLET, Router, RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, TranslatePipe, LoadingBlockComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly navigation = inject(Router).currentNavigation;
  protected readonly openingCreateForm = computed(() => {
    const path = this.navigation()?.initialUrl.root.children[PRIMARY_OUTLET];
    return path?.segments.at(-1)?.path === 'new';
  });
}
