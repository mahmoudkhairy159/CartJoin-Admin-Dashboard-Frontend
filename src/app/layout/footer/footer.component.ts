import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';


/** Ported from Tagus's `common/footer/footer.component.html` (`.footer-area`). */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <footer
      class="footer-area bg-white border-top-radius box-shadow"
    >
      <p class="mb-0">{{ 'nav.footer' | translate }}</p>
    </footer>
  `,
  styles: `
    .footer-area {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 4px 16px;
      padding: 6px 16px;
      text-align: start;
    }
  `,
})
export class FooterComponent {
}
