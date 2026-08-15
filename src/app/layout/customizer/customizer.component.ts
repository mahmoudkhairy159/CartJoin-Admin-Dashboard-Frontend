import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ThemePreferences, ThemeService } from '@core/preferences/theme.service';

@Component({
  selector: 'app-customizer',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <aside class="customizer" [attr.aria-label]="'nav.appearance' | translate">
      @for (option of booleanOptions; track option.key) {
        <label>
          <input
            type="checkbox"
            [checked]="theme.state()[option.key]"
            (change)="setBoolean(option.key, $event)"
          />
          {{ option.label | translate }}
        </label>
      }
    </aside>
  `,
  styles: `
    .customizer {
      position: fixed;
      inset-inline-end: var(--app-space-4);
      inset-block-end: var(--app-space-4);
      display: grid;
      gap: var(--app-space-2);
      max-width: 16rem;
      padding: var(--app-space-4);
      background: var(--app-color-surface);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-md);
      box-shadow: var(--app-shadow-md);
      font-size: 0.875rem;
    }

    label {
      display: flex;
      gap: var(--app-space-2);
      align-items: center;
    }
  `,
})
export class CustomizerComponent {
  readonly theme = inject(ThemeService);
  readonly booleanOptions: readonly {
    key: Exclude<keyof ThemePreferences, 'appearance'>;
    label: string;
  }[] = [
    { key: 'sidebarDark', label: 'appearance.sidebarDark' },
    { key: 'headerDark', label: 'appearance.headerDark' },
    { key: 'sidebarRight', label: 'appearance.sidebarRight' },
    { key: 'sidebarHidden', label: 'appearance.sidebarHidden' },
    { key: 'cardBorder', label: 'appearance.cardBorder' },
    { key: 'cardRounded', label: 'appearance.cardRounded' },
  ];

  setBoolean(key: Exclude<keyof ThemePreferences, 'appearance'>, event: Event): void {
    this.theme.update(key, (event.target as HTMLInputElement).checked);
  }
}
