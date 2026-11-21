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
      <button [appImagePreview]="source" imagePreviewLabel="Chair">
        <img src="/chair-thumb.webp" alt="" />
      </button>
    </div>
  `,
})
class PreviewHostComponent {
  readonly source = '/chair-full.webp';
}

describe('ImagePreviewComponent', () => {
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
