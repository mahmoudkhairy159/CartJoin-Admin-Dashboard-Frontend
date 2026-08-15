import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { TypeToConfirmDialogComponent } from './type-to-confirm-dialog.component';

describe('TypeToConfirmDialogComponent', () => {
  let fixture: ComponentFixture<TypeToConfirmDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TypeToConfirmDialogComponent],
      providers: [
        provideNoopAnimations(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: { title: 'Close', prompt: 'Type it', expectedValue: 'admin01' },
        },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            onTranslationRefresh: of(undefined),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TypeToConfirmDialogComponent);
  });

  it('keeps confirm disabled until the typed value matches exactly', () => {
    fixture.detectChanges();
    let button = confirmButton();
    expect(button.disabled).toBe(true);

    fixture.componentInstance.typed.set('admin0l');
    fixture.detectChanges();
    button = confirmButton();
    expect(button.disabled).toBe(true);

    fixture.componentInstance.typed.set('admin01');
    fixture.detectChanges();
    button = confirmButton();
    expect(button.disabled).toBe(false);
  });

  function confirmButton(): HTMLButtonElement {
    return Array.from(fixture.nativeElement.querySelectorAll('button')).at(-1) as HTMLButtonElement;
  }
});
