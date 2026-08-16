import { Component, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ThemePreferences, ThemeService } from '@core/preferences/theme.service';

@Component({
  selector: 'app-customizer',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <button
      type="button"
      class="customizer__trigger"
      [class.is-open]="open()"
      [attr.aria-expanded]="open()"
      aria-controls="app-customizer-panel"
      [attr.aria-label]="'nav.appearance' | translate"
      (click)="open.set(!open())"
    >
      <i class="ri-settings-3-line" aria-hidden="true"></i>
    </button>

    <aside
      id="app-customizer-panel"
      class="customizer"
      [class.is-open]="open()"
      [attr.aria-label]="'nav.appearance' | translate"
      [attr.inert]="open() ? null : ''"
    >
      <h2>{{ 'nav.appearance' | translate }}</h2>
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
    /*
     * Tagus's customizer is a 300px drawer parked off-canvas behind a floating
     * trigger, not a panel sitting on top of the content. The trigger slides
     * inward with the drawer so it never ends up underneath it.
     */
    .customizer {
      position: fixed;
      inset-block: 0;
      inset-inline-end: -100%;
      z-index: 2221;
      width: 300px;
      display: grid;
      align-content: start;
      gap: var(--app-space-3);
      padding: var(--app-space-6);
      overflow-y: auto;
      background: var(--app-color-surface);
      border-start-start-radius: var(--app-radius-shell);
      border-end-start-radius: var(--app-radius-shell);
      box-shadow: var(--app-shadow-md);
      font-size: 0.875rem;
      transition: inset-inline-end 0.3s ease;
    }

    .customizer.is-open {
      inset-inline-end: 0;
    }

    h2 {
      margin: 0 0 var(--app-space-2);
      color: var(--app-color-text);
      font-size: 1.125rem;
      font-weight: 700;
    }

    label {
      display: flex;
      gap: var(--app-space-2);
      align-items: center;
    }

    .customizer__trigger {
      position: fixed;
      inset-block-end: 20px;
      inset-inline-end: 20px;
      z-index: 2221;
      display: grid;
      width: 60px;
      height: 60px;
      place-items: center;
      color: var(--app-color-primary-contrast);
      background: var(--app-color-primary);
      border: none;
      border-radius: 50%;
      box-shadow: var(--app-shadow-md);
      font-size: 1.5rem;
      cursor: pointer;
      transition: inset-inline-end 0.3s ease;
    }

    .customizer__trigger.is-open {
      inset-inline-end: 320px;
    }

    @media (max-width: 767px) {
      .customizer {
        width: 260px;
      }

      .customizer__trigger {
        width: 50px;
        height: 50px;
        inset-inline-end: 15px;
      }

      .customizer__trigger.is-open {
        inset-inline-end: 265px;
      }
    }
  `,
})
export class CustomizerComponent {
  readonly theme = inject(ThemeService);
  readonly open = signal(false);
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
