import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { WeekDay } from '@domain/enums/week-day';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { Tenant } from '@domain/models/tenant.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantWorkingHoursComponent } from './tenant-working-hours.component';

describe('TenantWorkingHoursComponent', () => {
  let fixture: ComponentFixture<TenantWorkingHoursComponent>;
  let tenantsApi: {
    show: ReturnType<typeof vi.fn>;
    updateWorkingHours: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    tenantsApi = {
      show: vi.fn(() => of(tenantDetail(7))),
      updateWorkingHours: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [TenantWorkingHoursComponent],
      providers: [
        // Successful saves navigate back to the tenant detail. Keep that
        // asynchronous navigation inside the test router instead of leaving
        // an unhandled NG04002 rejection after the assertion completes.
        provideRouter([{ path: 'tenants/:id', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantsApiService, useValue: tenantsApi },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();
  });

  it('renders the replace-not-amend notice before any data entry (FR-033)', () => {
    createComponent();

    expect(query('[data-testid="working-hours-replace-notice"]')).not.toBeNull();
    expect(text()).toContain('tenants.workingHours.replaceNotice');
  });

  it('pre-fills stored hours in weekday order and closes missing days', () => {
    tenantsApi.show.mockReturnValueOnce(
      of({
        ...tenantDetail(7),
        working_hours: [
          workingHour(WeekDay.Wednesday, 1, [{ id: 30, from: '10:00:00', to: '18:00:00' }]),
          workingHour(WeekDay.Monday, 1, [{ id: 10, from: '09:00', to: '17:00' }]),
        ],
      }),
    );
    createComponent();

    const days = fixture.componentInstance.editor()?.toWorkingDays() ?? [];
    expect(days.map((day) => day.day)).toEqual([
      WeekDay.Sunday,
      WeekDay.Monday,
      WeekDay.Tuesday,
      WeekDay.Wednesday,
      WeekDay.Thursday,
      WeekDay.Friday,
      WeekDay.Saturday,
    ]);
    expect(days.find((day) => day.day === WeekDay.Monday)).toEqual({
      day: WeekDay.Monday,
      is_open: 1,
      slots: [{ from: '09:00', to: '17:00' }],
    });
    expect(days.find((day) => day.day === WeekDay.Wednesday)?.slots).toEqual([
      { from: '10:00', to: '18:00' },
    ]);
    expect(days.filter((day) => day.is_open === 0)).toHaveLength(5);
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('shows a never-configured state and a seven-day closed editor for an empty payload', () => {
    createComponent();

    expect(query('[data-testid="working-hours-never-configured"]')).not.toBeNull();
    const days = fixture.componentInstance.editor()?.toWorkingDays() ?? [];
    expect(days).toHaveLength(7);
    expect(days.every((day) => day.is_open === 0 && day.slots.length === 0)).toBe(true);
  });

  it('requires an explicit confirmation before saving (FR-040)', () => {
    createComponent();
    openMondayWithSlot();

    fixture.componentInstance.confirmSave();

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(tenantsApi.updateWorkingHours).toHaveBeenCalledTimes(1);
  });

  it('sends no request when the confirmation is dismissed', () => {
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    createComponent();
    openMondayWithSlot();

    fixture.componentInstance.confirmSave();

    expect(tenantsApi.updateWorkingHours).not.toHaveBeenCalled();
  });

  it('submits all seven days, not just the open ones (FR-038)', () => {
    createComponent();
    openMondayWithSlot();

    fixture.componentInstance.confirmSave();

    const [id, payload] = tenantsApi.updateWorkingHours.mock.calls[0] as [
      number,
      { working_days: { day: number; is_open: 0 | 1 }[] },
    ];
    expect(id).toBe(7);
    expect(payload.working_days).toHaveLength(7);
    expect(payload.working_days.filter((day) => day.is_open === 1)).toHaveLength(1);
  });

  it('blocks save while an open day has no slot, without asking to confirm (B-002)', () => {
    createComponent();

    const editor = fixture.componentInstance.editor();
    editor?.setDayOpen(WeekDay.Monday, true);
    editor?.removeSlot(WeekDay.Monday, 0);
    fixture.detectChanges();

    fixture.componentInstance.confirmSave();

    expect(dialog.open).not.toHaveBeenCalled();
    expect(tenantsApi.updateWorkingHours).not.toHaveBeenCalled();
  });

  it('reports unsaved changes once the editor is touched, and clears them after a save', () => {
    createComponent();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    openMondayWithSlot();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);

    fixture.componentInstance.confirmSave();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('renders the not-found state on a 404 without ending the session', () => {
    const notFound: ApiError = { statusCode: 404, message: 'Not found' };
    tenantsApi.show.mockReturnValueOnce(throwError(() => notFound));
    createComponent();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(text()).toContain('tenants.detail.notFound.title');
  });

  function createComponent(): void {
    fixture = TestBed.createComponent(TenantWorkingHoursComponent);
    fixture.detectChanges();
  }

  /** Opens Monday and fills its auto-added slot with a valid range. */
  function openMondayWithSlot(): void {
    const editor = fixture.componentInstance.editor();
    editor?.setDayOpen(WeekDay.Monday, true);
    fixture.detectChanges();

    const inputs = Array.from(
      fixture.nativeElement.querySelectorAll(
        `[data-testid="working-day-${WeekDay.Monday}-slots"] input`,
      ),
    ) as HTMLInputElement[];

    setValue(inputs[0] as HTMLInputElement, '09:00');
    setValue(inputs[1] as HTMLInputElement, '17:00');
  }

  function setValue(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function tenantDetail(id: number): Tenant {
  return {
    id,
    code: 'TEN001',
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    email: 'ops@acme.com',
    phone: '+201234567890',
    image_url: null,
    name: 'Acme Storefront',
    slug: 'acme-storefront',
    users_count: 0,
    translations: [
      { locale: 'en', name: 'Acme Storefront', slug: 'acme-storefront' },
      { locale: 'ar', name: 'أكمي', slug: 'أكمي' },
    ],
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    working_hours: [],
    owners: [],
  };
}

function workingHour(
  day: WeekDay,
  is_open: 0 | 1,
  slots: { id: number; from: string; to: string }[],
) {
  return { id: day, day, day_name: `day-${day}`, is_open, slots };
}
