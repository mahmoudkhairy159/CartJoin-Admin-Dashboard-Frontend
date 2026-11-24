import { TestBed } from '@angular/core/testing';

import { FileDropzoneComponent } from './file-dropzone.component';

describe('FileDropzoneComponent', () => {
  const files = [new File(['a'], 'receipt.pdf'), new File(['b'], 'image.png')];

  function setup(disabled = false) {
    const fixture = TestBed.createComponent(FileDropzoneComponent);
    fixture.componentRef.setInput('label', 'Drop files here or browse');
    fixture.componentRef.setInput('accept', 'application/pdf,image/png');
    fixture.componentRef.setInput('disabled', disabled);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('button')!;
    const input = host.querySelector('input')!;
    const added = vi.fn();
    fixture.componentInstance.filesAdded.subscribe(added);

    return { fixture, button, input, added };
  }

  function dragEvent(type: string, types: string[], droppedFiles: File[] = []) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', {
      value: { types, files: droppedFiles, dropEffect: 'none' },
    });
    return event;
  }

  it('opens the multiple-file picker and emits the selected files', () => {
    const { button, input, added } = setup();
    const openPicker = vi.spyOn(input, 'click');

    button.click();
    expect(openPicker).toHaveBeenCalledOnce();
    expect(input.multiple).toBe(true);
    expect(input.accept).toBe('application/pdf,image/png');

    Object.defineProperty(input, 'files', { value: files });
    input.dispatchEvent(new Event('change'));
    expect(added).toHaveBeenCalledExactlyOnceWith(files);
  });

  it('highlights file drags and emits every dropped file', () => {
    const { fixture, button, added } = setup();
    const drag = dragEvent('dragover', ['Files']);

    button.dispatchEvent(drag);
    fixture.detectChanges();
    expect(drag.defaultPrevented).toBe(true);
    expect(button.classList.contains('is-dragging')).toBe(true);

    button.dispatchEvent(dragEvent('drop', ['Files'], files));
    fixture.detectChanges();
    expect(button.classList.contains('is-dragging')).toBe(false);
    expect(added).toHaveBeenCalledExactlyOnceWith(files);
  });

  it('ignores text drags and blocks file input while disabled', () => {
    const enabled = setup();
    enabled.button.dispatchEvent(dragEvent('dragover', ['text/plain']));
    enabled.fixture.detectChanges();
    expect(enabled.button.classList.contains('is-dragging')).toBe(false);

    const { button, input, added } = setup(true);
    const drag = dragEvent('dragover', ['Files']);
    button.parentElement!.dispatchEvent(drag);
    button.parentElement!.dispatchEvent(dragEvent('drop', ['Files'], files));

    expect(drag.defaultPrevented).toBe(true);
    expect(button.disabled).toBe(true);
    expect(input.disabled).toBe(true);
    expect(added).not.toHaveBeenCalled();
  });
});
