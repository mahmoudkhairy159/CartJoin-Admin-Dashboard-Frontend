import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { ThemeService } from '@core/preferences/theme.service';

import { CustomizerComponent } from '@layout/customizer/customizer.component';

/** Ported from Tagus's `common/footer/footer.component.html` (`.footer-area`). */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [MatButtonModule, TranslatePipe],
  template: `
    <footer
      class="footer-area text-center bg-white border-top-radius box-shadow"
      [class.card-borderd-theme]="theme.state().cardBorder"
      [class.card-border-radius]="!theme.state().cardRounded"
    >
      <p class="mb-0">{{ 'nav.footer' | translate }}</p>
      <button mat-button type="button" aria-haspopup="dialog" (click)="openAppearance()">
        <i class="ri-settings-3-line" aria-hidden="true"></i>
        {{ 'nav.appearance' | translate }}
      </button>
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
  readonly theme = inject(ThemeService);
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);

  openAppearance(): void {
    this.dialog.open(CustomizerComponent, {
      width: '440px',
      maxWidth: 'calc(100vw - 32px)',
      direction: this.i18n.direction(),
    });
  }
}
