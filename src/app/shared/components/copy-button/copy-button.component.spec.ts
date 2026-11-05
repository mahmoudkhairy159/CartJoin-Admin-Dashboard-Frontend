import { Clipboard } from '@angular/cdk/clipboard';
import { TestBed } from '@angular/core/testing';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { CopyButtonComponent } from './copy-button.component';

describe('CopyButtonComponent', () => {
  const copy = vi.fn();
  beforeEach(() => {
    copy.mockReset();
    TestBed.configureTestingModule({
      providers: [provideTranslateStub(), { provide: Clipboard, useValue: { copy } }],
    });
  });
  it('copies the exact identifier and announces success', async () => {
    copy.mockReturnValue(true);
    const fixture = TestBed.createComponent(CopyButtonComponent);
    fixture.componentRef.setInput('value', '0000123');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button').click();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(copy).toHaveBeenCalledWith('0000123');
    expect(fixture.nativeElement.querySelector('[aria-live]').textContent).toContain(
      'detailPresentation.copied',
    );
  });
  it('reports clipboard failure instead of claiming success', async () => {
    copy.mockReturnValue(false);
    const fixture = TestBed.createComponent(CopyButtonComponent);
    fixture.componentRef.setInput('value', 0);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button').click();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(copy).toHaveBeenCalledWith('0');
    expect(fixture.componentInstance.feedback()).toBe('detailPresentation.copyFailed');
  });
  it('disables copying absent values', () => {
    const fixture = TestBed.createComponent(CopyButtonComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button').disabled).toBe(true);
    fixture.componentInstance.copy();
    expect(copy).not.toHaveBeenCalled();
  });
});
