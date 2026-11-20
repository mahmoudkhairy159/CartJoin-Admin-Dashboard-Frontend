import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import type { NotificationData } from '../../models/notification.model';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { NotificationEditComponent } from './notification-edit.component';

describe('NotificationEditComponent extra data', () => {
  async function open(data?: NotificationData | null) {
    const record = {
      id: 12,
      title: 'Maintenance',
      channel: 'database',
      status: 'sent',
      ...(data === undefined ? {} : { data }),
    };
    const api = {
      showForEdit: vi.fn(() => of(record)),
      updateRecord: vi.fn(() => of(record)),
    };

    await TestBed.configureTestingModule({
      imports: [NotificationEditComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        provideTranslateStub(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '12' }) } },
        },
        { provide: NotificationsApiService, useValue: api },
      ],
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(NotificationEditComponent);
    fixture.detectChanges();

    return {
      component: fixture.componentInstance,
      fixture,
      host: fixture.nativeElement as HTMLElement,
      api,
    };
  }

  it('prefills saved rows and omits untouched data from the update', async () => {
    const data = { reference: '0012', delivery: { priority: 2, confirmed: false } };
    const { component, host, api } = await open(data);

    expect(api.showForEdit).toHaveBeenCalledWith(12);
    const editor = host.querySelector('cj-json-value-editor')!;
    expect(editor.querySelector<HTMLTextAreaElement>('textarea[aria-label]')?.value).toBe('0012');
    expect(component.form.controls.data.value).toEqual(data);
    expect(component.form.controls.data.pristine).toBe(true);
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledWith(
      12,
      { channel: 'database', status: 'sent' },
      expect.anything(),
    );
  });

  it('preserves a legacy list root and its nested types when updating values', async () => {
    const { component, api } = await open([{ reference: '0012' }, false, null]);
    const data = [{ reference: '0013' }, false, null];

    expect(component.allowArrayData()).toBe(true);
    component.form.controls.data.setValue(data);
    component.form.controls.data.markAsDirty();
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledWith(
      12,
      { channel: 'database', status: 'sent', data },
      expect.anything(),
    );
  });

  it('explicitly clears stored data when the final entry is removed', async () => {
    const { component, fixture, host, api } = await open({ url: '/orders/12' });

    host.querySelector<HTMLButtonElement>('cj-json-value-editor .remove')!.click();
    fixture.detectChanges();
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledWith(
      12,
      { channel: 'database', status: 'sent', data: [] },
      expect.anything(),
    );
  });

  it('requires an explicit replacement before showing an editor for an older response', async () => {
    const { component, fixture, host, api } = await open();

    expect(host.querySelector('cj-json-value-editor')).toBeNull();
    host.querySelector<HTMLButtonElement>('[data-testid="notification-replace-data"]')!.click();
    fixture.detectChanges();
    expect(host.querySelector('cj-json-value-editor')).not.toBeNull();
    component.submit();

    expect(api.updateRecord).toHaveBeenCalledWith(
      12,
      { channel: 'database', status: 'sent' },
      expect.anything(),
    );
  });
});
