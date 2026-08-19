import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The shared chrome for every authentication screen, ported from Tagus's
 * `authentication/login` template: the centered `.tagus-form` column whose
 * `.title` block carries the heading and a muted subtitle, followed by the
 * projected form.
 *
 * Tagus decorates the title with `img/logo-icon.png` and social-login demo
 * buttons; both are licensed demo media and are deliberately not ported.
 * Centering is owned by the auth layout.
 */
@Component({
  selector: 'app-auth-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tagus-form">
      <div class="title">
        <h2 class="mb-0">{{ title() }}</h2>
        @if (subtitle()) {
          <p class="muted-color">{{ subtitle() }}</p>
        }
      </div>

      <ng-content />
    </div>
  `,
  styles: `
    /* Ported from Tagus login.component.scss (.tagus-form .title); the 510px
       column and centering are owned by the auth layout. */
    .title {
      margin-bottom: 30px;

      p {
        font-size: 18px;
      }
    }

    @media (max-width: 767px) {
      .title {
        margin-bottom: 20px;

        p {
          font-size: 15px;
        }
      }
    }

    @media (min-width: 768px) and (max-width: 991px) {
      .title {
        margin-bottom: 15px;

        p {
          font-size: 15px;
        }
      }
    }
  `,
})
export class AuthCardComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
}
