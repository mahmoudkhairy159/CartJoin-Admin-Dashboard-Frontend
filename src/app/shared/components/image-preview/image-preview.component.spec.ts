import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ImagePreviewComponent } from './image-preview.component';

@Component({
  imports: [ImagePreviewComponent],
  template: `
    <div>
      <button [appImagePreview]="source" imagePreviewLabel="Chair" [imagePreviewHover]="true">
        <img src="/chair-thumb.webp" alt="" />
      </button>
    </div>
  `,
})
class PreviewHostComponent {
  readonly source = '/chair-full.webp';
}

describe('ImagePreviewComponent', () => {
  it('opens a dismissible hover preview without opening a dialog or moving focus', async () => {
    TestBed.configureTestingModule({ providers: [provideTranslateStub()] });
    const fixture = TestBed.createComponent(PreviewHostComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    button.focus();
    const enter = (pointerType: string) =>
      button.dispatchEvent(new PointerEvent('pointerenter', { pointerType }));
    const hover = () => document.querySelector('.preview-hover');

    vi.useFakeTimers();
    try {
      enter('touch');
      await vi.advanceTimersByTimeAsync(250);
      fixture.detectChanges();
      expect(hover()).toBeNull();

      enter('mouse');
      button.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
      await vi.advanceTimersByTimeAsync(250);
      fixture.detectChanges();
      expect(hover()).toBeNull();

      enter('mouse');
      await vi.advanceTimersByTimeAsync(250);
      fixture.detectChanges();
      expect(hover()?.querySelector('img')?.getAttribute('src')).toBe('/chair-full.webp');
      expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
      expect(document.activeElement).toBe(button);

      const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
      Object.defineProperty(escape, 'keyCode', { value: 27 });
      button.dispatchEvent(escape);
      fixture.detectChanges();
      expect(hover()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens the original in a named dialog without triggering the surrounding row', async () => {
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideTranslateStub()],
    });
    const fixture = TestBed.createComponent(PreviewHostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('button')!;
    const rowInteraction = vi.fn();
    button.parentElement?.addEventListener('click', rowInteraction);
    button.parentElement?.addEventListener('keydown', rowInteraction);

    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-label')).toBe('imagePreview.openNamed');
    button.focus();
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(rowInteraction).not.toHaveBeenCalled();
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector('h2')?.textContent).toContain('Chair');
    expect(dialog.querySelector('button')?.getAttribute('aria-label')).toBe('actions.close');
    const fullImage = dialog.querySelector('img')!;
    expect(fullImage.getAttribute('src')).toBe('/chair-full.webp');
    fullImage.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(dialog.querySelector('[role="status"]')?.textContent).toContain(
      'imagePreview.unavailable',
    );

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    Object.defineProperty(escape, 'keyCode', { value: 27 });
    dialog.querySelector<HTMLButtonElement>('button')!.dispatchEvent(escape);
    await fixture.whenStable();
    expect(TestBed.inject(MatDialog).openDialogs).toHaveLength(0);
    expect(document.activeElement).toBe(button);
  });
});
