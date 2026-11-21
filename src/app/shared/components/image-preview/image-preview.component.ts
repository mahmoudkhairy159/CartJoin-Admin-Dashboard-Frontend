import { CdkConnectedOverlay, type ConnectedPosition } from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { AppImageComponent, type ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslatePipe } from '@ngx-translate/core';

import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';

interface ImagePreviewData {
  src: string;
  label: string;
}

const HOVER_POSITIONS: ConnectedPosition[] = [
  { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8 },
  { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8 },
];

@Component({
  selector: 'app-image-preview-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppImageComponent, MatButtonModule, MatDialogModule, TranslatePipe],
  template: `
    <div class="preview-header">
      <h2 mat-dialog-title>
        <bdi [attr.title]="data.label || null">{{
          data.label || ('imagePreview.title' | translate)
        }}</bdi>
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
    <mat-dialog-content class="preview-content">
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
      align-items: center;
      gap: var(--cj-space-2);
      padding: var(--cj-space-2) var(--cj-space-4);
    }
    h2 {
      flex: 1;
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      overflow-wrap: anywhere;
    }
    h2::before {
      display: none;
    }
    h2 bdi {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }
    button {
      flex: none;
    }
    .preview-content {
      max-block-size: none;
      padding: 0 var(--cj-space-4) var(--cj-space-4);
    }
    img {
      display: block;
      inline-size: 100%;
      max-block-size: max(4rem, calc(100dvh - 8rem));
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

/** Offer a quick look on hover and open the original image on activation. */
@Component({
  selector: 'button[appImagePreview]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppImageComponent, CdkConnectedOverlay],
  host: {
    type: 'button',
    'aria-haspopup': 'dialog',
    '[attr.aria-label]': 'accessibleLabel()',
    '[disabled]': '!appImagePreview()',
    '(click)': 'open($event)',
    '(pointerenter)': 'showHover($event)',
    '(pointerleave)': 'scheduleHoverClose()',
    '(keydown.enter)': '$event.stopPropagation()',
    '(keydown.space)': '$event.stopPropagation()',
  },
  template: `
    <ng-content />
    <span class="preview-icon" aria-hidden="true"><i class="ri-search-line"></i></span>
    @if (hoverImage(); as src) {
      <ng-template
        cdkConnectedOverlay
        [cdkConnectedOverlayOrigin]="origin"
        [cdkConnectedOverlayOpen]="true"
        [cdkConnectedOverlayPositions]="hoverPositions"
        [cdkConnectedOverlayViewportMargin]="12"
        [cdkConnectedOverlayFlexibleDimensions]="false"
        [cdkConnectedOverlayPush]="true"
        (detach)="dismissHover()"
      >
        <div
          class="preview-hover"
          aria-hidden="true"
          (pointerenter)="cancelHoverTimer()"
          (pointerleave)="scheduleHoverClose()"
        >
          <img
            appImage
            appImagePriority
            [src]="src"
            [appImageSources]="imagePreviewSources()"
            appImageSizes="260px"
            alt=""
            (appImageFailed)="dismissHover()"
          />
        </div>
      </ng-template>
    }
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
    .preview-hover {
      box-sizing: border-box;
      inline-size: min(17rem, calc(100vw - 24px));
      padding: var(--cj-space-2);
      border: 1px solid var(--cj-hairline);
      border-radius: var(--cj-radius-sm);
      background: var(--appSurfaceColor);
      box-shadow: var(--appCardShadow);
    }
    .preview-hover img {
      display: block;
      inline-size: 100%;
      block-size: min(16rem, 40dvh);
      border-radius: calc(var(--cj-radius-sm) / 2);
      background: var(--appMutedSurfaceColor);
      object-fit: contain;
    }
  `,
})
export class ImagePreviewComponent {
  readonly appImagePreview = input.required<string | null | undefined>();
  readonly imagePreviewLabel = input<string | null | undefined>();
  readonly imagePreviewHover = input(false);
  readonly imagePreviewSources = input<readonly ImageSource[]>();
  protected readonly origin = inject<ElementRef<HTMLButtonElement>>(ElementRef);
  protected readonly hoverPositions = HOVER_POSITIONS;
  private readonly dialog = inject(MatDialog);
  private readonly i18n = inject(I18nService);
  private readonly hoveredSrc = signal<string | null>(null);
  private hoverTimer?: ReturnType<typeof setTimeout>;

  protected readonly hoverImage = computed(() => {
    const src = this.hoveredSrc();
    return this.imagePreviewHover() && src === this.appImagePreview() ? src : null;
  });

  protected readonly accessibleLabel = translatedComputed(() => {
    const name = this.imagePreviewLabel()?.trim();
    return name
      ? this.i18n.instant('imagePreview.openNamed', { name })
      : this.i18n.instant('imagePreview.open');
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelHoverTimer());
  }

  protected showHover(event: PointerEvent): void {
    const src = this.appImagePreview();
    if (event.pointerType !== 'mouse' || !this.imagePreviewHover() || !src) return;
    this.cancelHoverTimer();
    this.hoverTimer = setTimeout(() => this.hoveredSrc.set(src), 240);
  }

  protected scheduleHoverClose(): void {
    this.cancelHoverTimer();
    if (this.hoveredSrc()) {
      // Allow the pointer to cross the gap between the thumbnail and its preview.
      this.hoverTimer = setTimeout(() => this.dismissHover(), 160);
    }
  }

  protected dismissHover(): void {
    this.cancelHoverTimer();
    this.hoveredSrc.set(null);
  }

  protected cancelHoverTimer(): void {
    clearTimeout(this.hoverTimer);
  }

  protected open(event: MouseEvent): void {
    event.stopPropagation();
    this.dismissHover();
    const src = this.appImagePreview();
    if (!src) return;

    this.dialog.open<ImagePreviewDialogComponent, ImagePreviewData>(ImagePreviewDialogComponent, {
      data: { src, label: this.imagePreviewLabel()?.trim() ?? '' },
      direction: this.i18n.direction(),
      width: '56rem',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 24px)',
      role: 'dialog',
      ariaModal: true,
      hasBackdrop: true,
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
  }
}
