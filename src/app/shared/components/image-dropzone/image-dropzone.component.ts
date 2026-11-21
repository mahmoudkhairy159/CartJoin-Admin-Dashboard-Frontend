import { AppImageComponent } from '@cartjoin/dashboard-core/image';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ImagePreviewComponent } from '@shared/components/image-preview/image-preview.component';

/** Presentation only: the owning form keeps validation, file lifetimes and upload requests. */
@Component({
  imports: [AppImageComponent, ImagePreviewComponent],
  selector: 'app-image-dropzone',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="image-dropzone"
      [class.is-dragging]="dragging()"
      [class.is-disabled]="disabled()"
      (dragover)="dragOver($event)"
      (dragleave)="dragging.set(false)"
      (drop)="drop($event)"
    >
      @if (previews().length) {
        <div class="image-dropzone__previews">
          @for (url of previews(); track $index) {
            <figure>
              <button [appImagePreview]="url" [imagePreviewLabel]="label()">
                <img appImage appImagePlaceholder [src]="url" [alt]="label()" />
              </button>
              @if (removable()) {
                <button
                  type="button"
                  class="image-dropzone__remove"
                  [disabled]="disabled()"
                  [attr.aria-label]="removeLabel()"
                  [title]="removeLabel()"
                  (click)="removed.emit($index)"
                >
                  <i class="ri-close-line" aria-hidden="true"></i>
                </button>
              }
            </figure>
          }
        </div>
      }
      <input
        #fileInput
        type="file"
        [id]="inputId()"
        [accept]="accept()"
        [multiple]="multiple()"
        [disabled]="disabled()"
        (change)="select(fileInput)"
        [attr.data-testid]="testId()"
        [attr.aria-label]="label()"
      />
      <label [for]="inputId()" class="image-dropzone__target">
        <i class="ri-upload-cloud-2-line" aria-hidden="true"></i>
        <span>{{ label() }}</span>
      </label>
      @if (hint()) {
        <p>{{ hint() }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .image-dropzone {
      position: relative;
      padding: 20px;
      min-block-size: 160px;
      box-sizing: border-box;
      border: 1px dashed var(--appControlBorderColor);
      border-radius: var(--cj-radius-md);
      background: var(--appMutedSurfaceColor);
    }
    .image-dropzone.is-dragging,
    .image-dropzone:focus-within {
      outline: 2px solid var(--appFocusRingColor);
      outline-offset: 2px;
    }
    .image-dropzone:is(.is-dragging, :focus-within) .image-dropzone__target i {
      color: var(--heraBlueColor);
    }
    .image-dropzone.is-disabled {
      opacity: 0.6;
    }
    input {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .image-dropzone__target {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-block-size: 64px;
      padding: 12px;
      color: var(--appTextColor);
      cursor: pointer;
      border-radius: var(--cj-radius-sm);
    }
    .image-dropzone__target:hover {
      background: var(--appHoverSurfaceColor);
    }
    .image-dropzone__target i {
      font-size: var(--cj-text-2xl);
      color: var(--appMutedTextColor);
    }
    p {
      margin: 8px 0 0;
      color: var(--appMutedTextColor);
      font-size: var(--cj-text-xs);
      line-height: 1.6;
    }
    .image-dropzone__previews {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-block-end: 12px;
    }
    figure {
      position: relative;
      margin: 0;
      inline-size: 104px;
      block-size: 104px;
    }
    img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
      border-radius: var(--cj-radius-sm);
      border: 1px solid var(--appBorderColor);
    }
    .image-dropzone__remove {
      position: absolute;
      inset-block-start: 0;
      inset-inline-end: 0;
      inline-size: 44px;
      block-size: 44px;
      display: grid;
      place-items: center;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--cj-radius-sm);
      background: var(--appElevatedSurfaceColor);
      color: var(--appTextColor);
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--appFocusRingColor);
      outline-offset: 2px;
    }
  `,
})
export class ImageDropzoneComponent {
  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly removeLabel = input.required<string>();
  readonly hint = input('');
  readonly testId = input<string | null>(null);
  readonly accept = input('image/jpeg,image/png,image/jpg,image/webp');
  readonly previews = input<readonly string[]>([]);
  readonly multiple = input(false);
  readonly disabled = input(false);
  readonly removable = input(true);
  readonly filesSelected = output<readonly File[]>();
  readonly removed = output<number>();
  readonly dragging = signal(false);

  select(input: HTMLInputElement): void {
    this.emitFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  dragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.disabled()) this.dragging.set(true);
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.emitFiles(Array.from(event.dataTransfer?.files ?? []));
  }

  private emitFiles(files: readonly File[]): void {
    if (!this.disabled() && files.length)
      this.filesSelected.emit(this.multiple() ? files : files.slice(0, 1));
  }
}
