import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';

import { provideTranslateStub } from '../../../testing/translate.stub';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  const snackBar = { open: vi.fn() };
  const announcer = { announce: vi.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    snackBar.open.mockClear();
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

    expect(snackBar.open).toHaveBeenCalledWith(
      'Saved',
      'actions.dismiss',
      expect.objectContaining({
        panelClass: ['app-toast', 'app-toast-success'],
        direction: 'ltr',
        horizontalPosition: 'center',
        verticalPosition: 'bottom',
      }),
    );
    expect(announcer.announce).toHaveBeenCalledWith('Saved', 'polite');
  });

  it('announces errors assertively so they are not missed', () => {
    TestBed.inject(ToastService).error('Boom');

    expect(announcer.announce).toHaveBeenCalledWith('Boom', 'assertive');
  });
});
