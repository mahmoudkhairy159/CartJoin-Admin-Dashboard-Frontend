import { TestBed } from '@angular/core/testing';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ImageDropzoneComponent } from './image-dropzone.component';

describe('ImageDropzoneComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateStub()] });
  });

  function create(multiple = false) {
    const fixture = TestBed.createComponent(ImageDropzoneComponent);
    fixture.componentRef.setInput('label', 'Upload image');
    fixture.componentRef.setInput('inputId', 'image');
    fixture.componentRef.setInput('removeLabel', 'Remove selection');
    fixture.componentRef.setInput('multiple', multiple);
    fixture.detectChanges();
    return fixture;
  }

  it('accepts only one dropped file in cover mode, and all files in gallery mode', () => {
    const files = [new File(['a'], 'a.png'), new File(['b'], 'b.png')];
    for (const multiple of [false, true]) {
      const fixture = create(multiple);
      const selected = vi.fn();
      fixture.componentInstance.filesSelected.subscribe(selected);
      fixture.componentInstance.drop({
        preventDefault() {},
        dataTransfer: { files },
      } as unknown as DragEvent);
      expect(selected).toHaveBeenCalledWith(multiple ? files : files.slice(0, 1));
      fixture.destroy();
    }
  });

  it('does not accept dropped files when disabled', () => {
    const fixture = create();
    fixture.componentRef.setInput('disabled', true);
    const selected = vi.fn();
    fixture.componentInstance.filesSelected.subscribe(selected);
    fixture.componentInstance.drop({
      preventDefault() {},
      dataTransfer: { files: [new File(['a'], 'a.png')] },
    } as unknown as DragEvent);
    expect(selected).not.toHaveBeenCalled();
  });

  it('renders the persisted preview without advertising an unsupported delete', () => {
    const fixture = create();
    fixture.componentRef.setInput('previews', ['/cover.png']);
    fixture.componentRef.setInput('removable', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe('/cover.png');
    expect(fixture.nativeElement.querySelector('button[aria-haspopup="dialog"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.image-dropzone__remove')).toBeNull();
    expect(fixture.nativeElement.querySelector('label').htmlFor).toBe('image');
  });
});
