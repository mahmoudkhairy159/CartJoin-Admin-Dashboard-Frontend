import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';

/**
 * Full-page 404/403 chrome ported from Tagus `common/not-found` hosted in
 * `common/internal-error`'s `d-table` centering. Remix icons stand in for
 * the licensed demo gif.
 */
@Component({
  selector: 'app-error-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, RouterLink],
  template: `
    <main class="d-table w-100 h-100vh pt-50 pb-50">
      <div class="d-table-cell">
        <div class="not-found text-center">
          <i [class]="icon() + ' display-1 gray-color'" aria-hidden="true"></i>
          <h1>{{ title() }}</h1>
          <p class="ms-auto me-auto">{{ message() }}</p>
          <a
            mat-flat-button
            class="tagus mt-8 app-pressable action-button action-button--primary"
            [routerLink]="actionLink()"
          >
            {{ actionLabel() }}
          </a>
        </div>
      </div>
    </main>
  `,
  styles: `
    @use '../../../../styles/cartjoin-tokens' as cj;
    .not-found {
      padding-block: var(--cj-space-20);
      padding-inline: var(--cj-space-4);
    }

    .not-found p {
      max-inline-size: 60ch;
    }

    .not-found i {
      line-height: 1;
    }

    @include cj.cj-down(md) {
      .not-found {
        padding-block: var(--cj-space-12);
      }
    }
  `,
})
export class ErrorPageComponent {
  readonly icon = input.required<string>();
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly actionLabel = input.required<string>();
  readonly actionLink = input('/dashboard');
}
