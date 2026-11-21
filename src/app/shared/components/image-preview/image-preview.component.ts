import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';

interface ImagePreviewData {
  src: string;
  label: string;
}

@Component({
  selector: 'app-image-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppImageComponent, MatButtonModule, MatDialogModule, TranslatePipe],
  template: `
    <div class="preview-header">
      <h2 mat-dialog-title>
        <bdi>{{ data.label || ('imagePreview.title' | translate) }}</bdi>
      </h2>
      <button
        mat-icon-button
        mat-dialog-close
        type="button"
        [aria-label]="'actions.close' | translate"
      >
        <i class="ri-close-line" aria-hidden="true"></i>
      </button>
    </div>
    <mat-dialog-content>
      @if (failed()) {
        <p class="preview-unavailable" role="status">
          <i class="ri-image-line" aria-hidden="true"></i>
          {{ 'imagePreview.unavailable' | translate }}
        </p>
      } @else {
        <img
          appImage
          appImagePriority
          [src]="data.src"
          [alt]="data.label"
          (appImageFailed)="failed.set(true)"
        />
      }
    </mat-dialog-content>
  `,
  styles: `
    .preview-header {
      display: flex;
      align-items: start;
    }
    h2 {
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }
    button {
      flex: none;
      margin: var(--cj-space-2);
    }
    mat-dialog-content {
      max-block-size: 74dvh;
    }
    img {
      display: block;
      inline-size: 100%;
      max-block-size: 68dvh;
      object-fit: contain;
      border-radius: var(--cj-radius-sm);
      background: var(--appMutedSurfaceColor);
    }
    .preview-unavailable {
      display: grid;
      justify-items: center;
      gap: var(--cj-space-2);
      margin: 0;
      padding: var(--cj-space-6);
      border-radius: var(--cj-radius-sm);
      background: var(--appMutedSurfaceColor);
      color: var(--appTextColor);
      text-align: center;
    }
  `,
})
class ImagePreviewDialogComponent {
  protected readonly data = inject<ImagePreviewData>(MAT_DIALOG_DATA);
  protected readonly failed = signal(false);
}

/** Wrap an existing thumbnail and open its original image on demand. */
@Component({
  selector: 'button[appImagePreview]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    type: 'button',
    'aria-haspopup': 'dialog',
    '[attr.aria-label]': 'accessibleLabel()',
    '[disabled]': '!appImagePreview()',
    '(click)': 'open($event)',
    '(keydown.enter)': '$event.stopPropagation()',
    '(keydown.space)': '$event.stopPropagation()',
  },
  template: `
    <ng-content />
    <span class="preview-icon" aria-hidden="true"><i class="ri-search-line"></i></span>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      inline-size: 100%;
      max-inline-size: 100%;
      block-size: 100%;
      min-inline-size: 0;
      padding: 0;
      border: 0;
      border-radius: inherit;
      background: transparent;
      color: inherit;
      cursor: zoom-in;
    }
    :host(:focus-visible) {
      outline: 2px solid var(--appFocusRingColor);
      outline-offset: -2px;
    }
    :host(:disabled) {
      cursor: default;
    }
    .preview-icon {
      position: absolute;
      inset-inline-end: 2px;
      inset-block-end: 2px;
      display: grid;
      place-items: center;
      inline-size: 18px;
      block-size: 18px;
      border-radius: var(--cj-radius-full);
      background: var(--cj-ink);
      color: var(--cj-surface);
      font-size: 12px;
      line-height: 1;
      opacity: 0;
      pointer-events: none;
    }
    :host(:not(:disabled):is(:hover, :focus-visible)) .preview-icon {
      opacity: 1;
    }
    @media (hover: none) {
      :host(:not(:disabled)) .preview-icon {
        opacity: 1;
      }
    }
  `,
})
export class ImagePreviewComponent {
  readonly appImagePreview = input.required<string | null | undefined>();
  readonly imagePreviewLabel = input<string | null | undefined>();
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);

  protected readonly accessibleLabel = translatedComputed(() => {
    const name = this.imagePreviewLabel()?.trim();
    return name
      ? this.i18n.instant('imagePreview.openNamed', { name })
      : this.i18n.instant('imagePreview.open');
  });

  protected open(event: MouseEvent): void {
    event.stopPropagation();
    const src = this.appImagePreview();
    if (!src) return;

    this.dialog.open<ImagePreviewDialogComponent, ImagePreviewData>(ImagePreviewDialogComponent, {
      data: { src, label: this.imagePreviewLabel()?.trim() ?? '' },
      direction: this.i18n.direction(),
      width: '56rem',
      maxWidth: 'calc(100vw - 32px)',
      role: 'dialog',
      ariaModal: true,
      hasBackdrop: true,
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
  }
}
