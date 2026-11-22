import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { apiUrl } from '../../../../testing/api-url';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { SettingsHistoryComponent } from './settings-history.component';

describe('SettingsHistoryComponent', () => {
  let fixture: ComponentFixture<SettingsHistoryComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SettingsHistoryComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(true) }) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(SettingsHistoryComponent);
    fixture.componentRef.setInput('path', 'settings/platform');
    fixture.componentRef.setInput('revision', '7');
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads history on demand and sends the current revision when restoring', () => {
    const path = apiUrl('/settings/platform/history');
    http.expectNone(path);
    fixture.componentInstance.toggle();
    http.expectOne(path).flush({
      success: true,
      data: [
        {
          id: 2,
          revision: 6,
          actor_type: 'admin',
          actor_id: 8,
          changed_at: '2026-11-22T10:00:00Z',
          changes: { return_window_days: { old: 14, new: 30 } },
          restorable: true,
        },
      ],
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.entries()[0]?.revision).toBe(6);
    fixture.componentInstance.restore(2);
    const restore = http.expectOne(path + '/2/restore');
    expect(restore.request.method).toBe('POST');
    expect(restore.request.headers.get('X-Settings-Revision')).toBe('7');
    restore.flush({ success: true });
    http.expectOne(path).flush({ success: true, data: [] });
  });
});
