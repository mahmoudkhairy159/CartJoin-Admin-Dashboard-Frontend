import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatDialogContent, MatDialogRef } from '@angular/material/dialog';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { ThemePreferences, ThemeService } from '@core/preferences/theme.service';
import { DialogShellComponent } from '@shared/components/dialog-shell/dialog-shell.component';

/** Tagus appearance preferences presented in the shared dialog shell. */
@Component({
  selector: 'app-customizer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [DialogShellComponent, MatDialogContent, MatSlideToggleModule, TranslatePipe],
  template: `
    <app-dialog-shell
      [title]="'nav.appearance' | translate"
      icon="ri-palette-line"
      size="sm"
      (closeRequested)="close()"
    >
      <div mat-dialog-content class="appearance-options">
        @for (option of options; track option.key) {
          <mat-slide-toggle
            [checked]="theme.state()[option.key]"
            (change)="theme.update(option.key, $event.checked)"
          >
            {{ option.label | translate }}
          </mat-slide-toggle>
        }
      </div>
    </app-dialog-shell>
  `,
  styles: `
    .appearance-options {
      display: grid;
      gap: 12px;
    }
  `,
})
export class CustomizerComponent {
  readonly theme = inject(ThemeService);
  private readonly dialogRef = inject(MatDialogRef<CustomizerComponent>);

  readonly options: readonly {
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

  close(): void {
    this.dialogRef.close();
  }
}
