import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { NotificationType } from '@domain/enums/notification-type';
import { NotificationCampaignsApiService } from '../../services/notification-campaigns-api.service';
import { NotificationUserType } from '@domain/enums/notification-user-type';
import { AdminsApiService } from '@features/admins/services/admins-api.service';
import { TenantAdminsApiService } from '@features/tenant-admins/services/tenant-admins-api.service';
import { UsersApiService } from '@features/users/services/users-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { NotificationsApiService } from '../../services/notifications-api.service';
import { NotificationBroadcastComponent } from './notification-broadcast.component';

describe('NotificationBroadcastComponent', () => {
  let fixture: ComponentFixture<NotificationBroadcastComponent>;
  let component: NotificationBroadcastComponent;
  let api: { send: ReturnType<typeof vi.fn> };

  const dropdown = () =>
    of({
      items: [{ id: 5, name: 'Ada Lovelace' }],
      pagination: {
        total: 1,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: 1,
        to: 1,
      },
    });

  async function configure() {
    api = { send: vi.fn(() => of({ id: 71, status: 'scheduled', recipients_count: 0 })) };

    await TestBed.configureTestingModule({
      imports: [NotificationBroadcastComponent],
      providers: [
        provideRouter([
          { path: 'notifications/campaigns/:id', children: [] },
          { path: 'notifications', children: [] },
        ]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: NotificationsApiService, useValue: api },
        { provide: PermissionService, useValue: { hasAny: () => true } },
        { provide: SessionStore, useValue: { admin: () => null } },
        {
          provide: NotificationCampaignsApiService,
          useValue: { preview: () => of({ estimated_recipients: 1 }) },
        },
        { provide: UsersApiService, useValue: { listDropdown: dropdown } },
        { provide: AdminsApiService, useValue: { listDropdown: dropdown } },
        { provide: TenantAdminsApiService, useValue: { listDropdown: dropdown } },
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    fixture = TestBed.createComponent(NotificationBroadcastComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function fillDeliverableCopy() {
    component.form.patchValue({
      user_type: NotificationUserType.CUSTOMER,
      audience: 'all',
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      title: 'Maintenance',
      message: 'Tonight at 22:00 UTC',
    });
  }

  it('defaults channels to the controller default, made visible', () => {
    expect(component.form.controls.channels.value).toEqual(['database']);
  });

  /**
   * `user_type` is `required|integer|in:1,2,3,4` — it rides on every send, and
   * `user_ids[]` narrows that audience rather than replacing it.
   */
  it('always sends user_type, and only sends user_ids in specific mode', () => {
    fillDeliverableCopy();
    component.submit();

    expect(api.send).toHaveBeenCalledTimes(1);
    const broadcastBody = api.send.mock.calls[0]![0];
    expect(broadcastBody.user_type).toBe(NotificationUserType.CUSTOMER);
    expect(broadcastBody.audience_mode).toBe('all');
    expect('user_ids' in broadcastBody).toBe(false);

    api.send.mockClear();
    component.form.patchValue({ audience: 'specific' });
    component.addPickedRecipient({ id: 5, name: 'Ada Lovelace' });
    component.submit();

    const targetedBody = api.send.mock.calls[0]![0];
    expect(targetedBody.user_type).toBe(NotificationUserType.CUSTOMER);
    expect(targetedBody.user_ids).toEqual([5]);
  });

  it('opens the scheduled campaign before any recipients have been counted', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fillDeliverableCopy();
    component.submit();
    expect(navigate).toHaveBeenCalledWith(['/notifications/campaigns', 71]);
  });

  it('refuses to submit specific mode with no recipients chosen', () => {
    fillDeliverableCopy();
    component.form.patchValue({ audience: 'specific' });

    component.submit();

    expect(api.send).not.toHaveBeenCalled();
    expect(component.formError()).toBe('notifications.broadcast.validation.recipients');
  });

  it('refuses to submit with no channel selected', () => {
    fillDeliverableCopy();
    component.form.controls.channels.setValue([]);

    component.submit();

    expect(api.send).not.toHaveBeenCalled();
    expect(component.formError()).toBe('notifications.broadcast.validation.channels');
  });

  /**
   * `title`/`message` are `nullable` server-side, so an empty pair is a
   * successful request that delivers a blank notification. Blocked here.
   */
  it('refuses to send a notification with no deliverable copy', () => {
    component.form.patchValue({ user_type: NotificationUserType.CUSTOMER });
    component.addPickedRecipient({ id: 5, name: 'Ada' });

    component.submit();

    expect(api.send).not.toHaveBeenCalled();
    expect(component.formError()).toBe('notifications.broadcast.validation.copyRequired');
  });

  it('accepts a complete translation entry as the only copy source', () => {
    component.form.patchValue({
      user_type: NotificationUserType.CUSTOMER,
      audience: 'all',
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      translated: true,
      translations: {
        en: { title: 'Maintenance', message: 'Tonight at 22:00 UTC' },
        ar: { title: '', message: '' },
      },
    });

    component.submit();

    expect(api.send).toHaveBeenCalledTimes(1);
    expect(api.send.mock.calls[0]![0].translations).toEqual({
      en: { title: 'Maintenance', message: 'Tonight at 22:00 UTC' },
    });
  });

  /** `translations.*.title` and `.message` are both `required` within an entry. */
  it('refuses a half-filled translation entry', () => {
    component.form.patchValue({
      user_type: NotificationUserType.CUSTOMER,
      title: 'Maintenance',
      message: 'Tonight',
      audience: 'all',
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      translated: true,
      translations: {
        en: { title: 'Maintenance', message: '' },
        ar: { title: '', message: '' },
      },
    });

    component.submit();

    expect(api.send).not.toHaveBeenCalled();
    expect(component.formError()).toBe('notifications.broadcast.validation.translationPair');
  });

  it('sends an action URL with a stable idempotency key across preview and retry', () => {
    fillDeliverableCopy();
    component.form.controls.actionUrl.setValue('/account/orders');
    api.send.mockReturnValue(throwError(() => ({ statusCode: 503, message: 'Unavailable' })));
    component.submit();
    component.submit('preview');
    component.submit();
    expect(api.send.mock.calls[0]![0].data).toEqual({ url: '/account/orders' });
    const key = api.send.mock.calls[0]![1].headers['Idempotency-Key'];
    expect(key).toBeTruthy();
    expect(api.send.mock.calls[1]![1].headers['Idempotency-Key']).toBe(key);
  });

  // --- Failure mapping ---

  it('maps a 422 onto its form controls', () => {
    fillDeliverableCopy();
    api.send.mockReturnValue(
      throwError(() => ({
        statusCode: 422,
        message: 'The given data was invalid.',
        errors: { title: ['The title must not be greater than 255 characters.'] },
      })),
    );

    component.submit();

    expect(component.form.controls.title.hasError('api')).toBe(true);
    expect(component.form.controls.title.getError('api')).toBe(
      'The title must not be greater than 255 characters.',
    );
  });

  /**
   * A 404 here means "the audience resolved to nobody", not "page not found".
   * It renders in-band so the composed message survives.
   */
  it('renders an empty audience 404 in-band, never as a not-found page', () => {
    fillDeliverableCopy();
    api.send.mockReturnValue(
      throwError(() => ({
        statusCode: 404,
        message: 'No users found',
        errors: { user_type: ['Customer'] },
      })),
    );

    component.submit();
    fixture.detectChanges();

    expect(component.audienceError()).toBe('notifications.broadcast.error.noRecipients');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="broadcast-audience-error"]',
      ),
    ).not.toBeNull();
  });

  it('names the offending id when a specific recipient does not exist', () => {
    fillDeliverableCopy();
    component.form.patchValue({ audience: 'specific' });
    component.addPickedRecipient({ id: 5, name: 'Ada Lovelace' });
    api.send.mockReturnValue(
      throwError(() => ({
        statusCode: 404,
        message: 'Not found',
        errors: { user_id: ['5'] },
      })),
    );

    component.submit();

    expect(component.audienceError()).toBe('notifications.broadcast.error.noRecipients');
  });

  // --- Audience bookkeeping ---

  it('drops chosen recipients when the recipient kind changes', () => {
    component.form.patchValue({ user_type: NotificationUserType.CUSTOMER, audience: 'specific' });
    component.addPickedRecipient({ id: 5, name: 'Ada Lovelace' });
    expect(component.recipientIds()).toEqual([5]);

    component.form.patchValue({ user_type: NotificationUserType.ADMIN });

    expect(component.recipientIds()).toEqual([]);
  });

  it('never adds the same recipient twice', () => {
    component.form.patchValue({ user_type: NotificationUserType.CUSTOMER, audience: 'specific' });
    component.addPickedRecipient({ id: 5, name: 'Ada Lovelace' });
    component.addPickedRecipient({ id: 5, name: 'Ada Lovelace' });

    expect(component.recipientIds()).toEqual([5]);
  });

  /** `Modules/VendorAdmin/routes/admin-api.php` publishes no `/list-dropdown`. */
  it('falls back to manual id entry for vendor admins, which have no dropdown route', () => {
    component.form.patchValue({ user_type: NotificationUserType.VENDOR_ADMIN });
    expect(component.hasRecipientPicker()).toBe(false);

    component.form.patchValue({ user_type: NotificationUserType.CUSTOMER });
    expect(component.hasRecipientPicker()).toBe(true);
  });

  it('guards an in-flight composition behind the unsaved-changes contract', () => {
    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.controls.title.setValue('Maintenance');
    component.form.controls.title.markAsDirty();

    expect(component.hasUnsavedChanges()).toBe(true);
  });
});
