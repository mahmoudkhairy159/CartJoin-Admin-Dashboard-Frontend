import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Clipboard } from '@angular/cdk/clipboard';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-copy-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, TranslatePipe],
  template: `<button
      mat-icon-button
      type="button"
      [disabled]="value() === null || value() === undefined"
      [attr.aria-label]="'detailPresentation.copy' | translate"
      (click)="copy()"
    >
      <i class="ri-file-copy-line" aria-hidden="true"></i></button
    ><span class="cdk-visually-hidden" aria-live="polite">{{ feedback() | translate }}</span>`,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: middle;
    }
    button {
      min-width: 44px;
      min-height: 44px;
    }
  `,
})
export class CopyButtonComponent {
  private readonly clipboard = inject(Clipboard);
  readonly value = input<string | number | null | undefined>(null);
  readonly feedback = signal('');
  copy(): void {
    const value = this.value();
    if (value === null || value === undefined) return;
    const message = this.clipboard.copy(String(value))
      ? 'detailPresentation.copied'
      : 'detailPresentation.copyFailed';
    // Clear first so a repeated copy re-announces in the live region.
    this.feedback.set('');
    setTimeout(() => this.feedback.set(message));
  }
}
