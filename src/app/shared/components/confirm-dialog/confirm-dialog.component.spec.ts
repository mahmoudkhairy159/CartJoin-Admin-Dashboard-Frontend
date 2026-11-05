import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateService } from '@ngx-translate/core';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ConfirmDialogComponent, ConfirmDialogData } from './confirm-dialog.component';

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<ConfirmDialogComponent>;
  let close: ReturnType<typeof vi.fn>;
  let data: ConfirmDialogData;

  beforeEach(async () => {
    close = vi.fn();
    data = { title: 'roles.delete.title', body: 'roles.delete.body' };

    await TestBed.configureTestingModule({
      imports: [ConfirmDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ConfirmDialogComponent);
    fixture.detectChanges();
  });

  it('renders the translated title and body keys', () => {
    expect(textContent()).toContain('roles.delete.title');
    expect(textContent()).toContain('roles.delete.body');
    expect(closeButton()?.getAttribute('aria-label')).toBe('dialog.close');
  });

  it('forwards bodyParams to the translate pipe for body interpolation', () => {
    const translateSpy = vi.spyOn(TestBed.inject(TranslateService), 'translate');
    // OnPush + the shared `data` object: mutate before render so the pipe
    // receives the params during the fixture's first change detection.
    data.bodyParams = { name: 'Senior Admin' };
    const withParams = TestBed.createComponent(ConfirmDialogComponent);
    withParams.detectChanges();

    expect(translateSpy).toHaveBeenCalledWith('roles.delete.body', { name: 'Senior Admin' });
  });

  it('closes with `true` from the confirm button', () => {
    confirmButton()?.click();

    expect(close).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith(true);
  });

  it('closes with `false` from the cancel button', () => {
    cancelButton()?.click();

    expect(close).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith(false);
  });

  it('closes with `false` from the title-row close button', () => {
    closeButton()?.click();

    expect(close).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith(false);
  });

  it('applies the destructive class to the confirm button only when asked', () => {
    // Set before render — the dialog is OnPush over the shared `data` object.
    data.destructive = true;
    const destructive = TestBed.createComponent(ConfirmDialogComponent);
    destructive.detectChanges();

    expect(
      destructive.nativeElement.querySelector('button.app-dialog__destructive'),
    ).not.toBeNull();
    expect(cancelButton()?.classList.contains('app-dialog__destructive')).toBe(false);
    expect(
      destructive.nativeElement.querySelector('app-dialog-shell')?.getAttribute('data-tone'),
    ).toBe('danger');
  });

  it('labels the action row with the default dialog.confirm/dialog.cancel keys', () => {
    expect(textContent()).toContain('dialog.confirm');
    expect(textContent()).toContain('dialog.cancel');
  });

  it('prefers the custom confirm/cancel labels when the data supplies them', () => {
    data.confirmLabel = 'roles.actions.delete';
    data.cancelLabel = 'roles.actions.keep';
    const custom = TestBed.createComponent(ConfirmDialogComponent);
    custom.detectChanges();

    expect((custom.nativeElement as HTMLElement).textContent).toContain('roles.actions.delete');
    expect((custom.nativeElement as HTMLElement).textContent).toContain('roles.actions.keep');
    expect(
      Array.from(
        (custom.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
      ).find((button) => button.textContent?.includes('roles.actions.delete')),
    ).not.toBeNull();
    expect(
      Array.from(
        (custom.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
      ).find((button) => button.textContent?.includes('roles.actions.keep')),
    ).not.toBeNull();
  });

  function textContent(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function buttonByText(fragment: string): HTMLButtonElement | null {
    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    );
    return buttons.find((button) => button.textContent?.includes(fragment)) ?? null;
  }

  function confirmButton(): HTMLButtonElement | null {
    return buttonByText('dialog.confirm');
  }

  function cancelButton(): HTMLButtonElement | null {
    return buttonByText('dialog.cancel');
  }

  function closeButton(): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.close-btn');
  }
});
