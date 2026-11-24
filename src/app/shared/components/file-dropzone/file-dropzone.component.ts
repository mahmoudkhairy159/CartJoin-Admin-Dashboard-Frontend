import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-file-dropzone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div (dragover)="dragOver($event)" (dragleave)="dragging.set(false)" (drop)="drop($event)">
      <button
        type="button"
        class="file-dropzone__button"
        [class.is-dragging]="dragging() && !disabled()"
        [disabled]="disabled()"
        (click)="fileInput.click()"
      >
        <i class="ri-upload-cloud-2-line" aria-hidden="true"></i>
        <span class="file-dropzone__copy">
          <span class="file-dropzone__label">{{ label() }}</span>
          @if (hint()) {
            <span class="file-dropzone__hint">{{ hint() }}</span>
          }
        </span>
      </button>
      <input
        #fileInput
        type="file"
        hidden
        multiple
        [accept]="accept()"
        [disabled]="disabled()"
        (change)="pick(fileInput)"
      />
    </div>
  `,
  styleUrl: './file-dropzone.component.scss',
})
export class FileDropzoneComponent {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly accept = input('');
  readonly disabled = input(false);
  readonly filesAdded = output<readonly File[]>();

  protected readonly dragging = signal(false);

  protected dragOver(event: DragEvent): void {
    const transfer = event.dataTransfer;
    if (!transfer?.types.includes('Files')) return;

    event.preventDefault();
    const canDrop = !this.disabled();
    transfer.dropEffect = canDrop ? 'copy' : 'none';
    this.dragging.set(canDrop);
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.emitFiles(event.dataTransfer?.files);
  }

  protected pick(input: HTMLInputElement): void {
    this.emitFiles(input.files);
    input.value = '';
  }

  private emitFiles(files: FileList | null | undefined): void {
    if (!this.disabled() && files?.length) {
      this.filesAdded.emit(Array.from(files));
    }
  }
}
