import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { throwError } from 'rxjs';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CouponsApiService } from '../../services/coupons-api.service';
import { CouponDeleteDialogComponent } from './coupon-delete-dialog.component';

describe('CouponDeleteDialogComponent', () => {
  let fixture: ComponentFixture<CouponDeleteDialogComponent>;
  const close = vi.fn();
  const destroy = vi.fn();

  beforeEach(async () => {
    close.mockReset();
    destroy.mockReset();

    await TestBed.configureTestingModule({
      imports: [CouponDeleteDialogComponent],
      providers: [
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: MAT_DIALOG_DATA, useValue: { id: 5, code: 'SAVE10' } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: CouponsApiService, useValue: { destroy } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CouponDeleteDialogComponent);
    fixture.detectChanges();
  });

  it('keeps the dialog open and displays a redeemed-coupon 422 refusal', () => {
    destroy.mockReturnValue(
      throwError(() => ({
        statusCode: 422,
        message: 'Coupon has redemptions and cannot be deleted.',
      })),
    );

    fixture.componentInstance.confirm();
    fixture.detectChanges();

    expect(destroy).toHaveBeenCalledWith(5);
    expect(close).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('[data-testid="coupon-delete-error"]')?.textContent,
    ).toContain('Coupon has redemptions and cannot be deleted.');
  });

  it('closes with a not-found result for a 404 so the parent can refresh', () => {
    const error = { statusCode: 404, message: 'gone' };
    destroy.mockReturnValue(throwError(() => error));

    fixture.componentInstance.confirm();

    expect(close).toHaveBeenCalledWith({ kind: 'not-found', error });
  });
});
