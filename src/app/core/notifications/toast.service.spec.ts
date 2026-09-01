import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';

import { provideTranslateStub } from '../../../testing/translate.stub';
import { ToastComponent } from './toast.component';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  const snackBar = { openFromComponent: vi.fn() };
  const announcer = { announce: vi.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    snackBar.openFromComponent.mockClear();
    announcer.announce.mockClear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        ToastService,
        provideTranslateStub(),
        { provide: MatSnackBar, useValue: snackBar },
        { provide: LiveAnnouncer, useValue: announcer },
      ],
    });
  });

  it('opens a snackbar with a translated action and announces politely', () => {
    TestBed.inject(ToastService).success('Saved');

    expect(snackBar.openFromComponent).toHaveBeenCalledWith(
      ToastComponent,
      expect.objectContaining({
        data: {
          action: 'actions.dismiss',
          kind: 'success',
          message: 'Saved',
        },
        panelClass: ['app-toast-shell', 'app-toast-shell-success'],
        direction: 'ltr',
        horizontalPosition: 'end',
        verticalPosition: 'top',
      }),
    );
    expect(announcer.announce).toHaveBeenCalledWith('Saved', 'polite');
  });

  it('announces errors assertively so they are not missed', () => {
    TestBed.inject(ToastService).error('Boom');

    expect(announcer.announce).toHaveBeenCalledWith('Boom', 'assertive');
  });
});
