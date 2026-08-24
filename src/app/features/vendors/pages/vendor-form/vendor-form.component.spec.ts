import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Vendor } from '@domain/models/vendor.model';
import { VENDOR_LOGO_MAX_BYTES } from '@shared/validators/vendor.validators';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorsApiService } from '../../services/vendors-api.service';
import { VendorFormComponent } from './vendor-form.component';

describe('VendorFormComponent', () => {
  let fixture: ComponentFixture<VendorFormComponent>;
  let vendorsApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({}));
    vendorsApi = {
      show: vi.fn(() => of(vendorDetail())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    toast = { success: vi.fn(), error: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [VendorFormComponent],
      providers: [
        provideRouter([{ path: 'vendors', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorsApiService, useValue: vendorsApi },
        { provide: ToastService, useValue: toast },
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

  describe('create', () => {
    beforeEach(() => create());

    it('requires a name in each locale plus an email', () => {
      fillValid();
      fixture.componentInstance.form.get('ar.name')?.setValue('');
      fixture.componentInstance.submit();
      expect(fixture.componentInstance.form.get('ar.name')?.hasError('required')).toBe(true);
      expect(vendorsApi.create).not.toHaveBeenCalled();

      fillValid();
      fixture.componentInstance.form.controls.email.setValue('');
      fixture.componentInstance.submit();
      expect(fixture.componentInstance.form.controls.email.hasError('required')).toBe(true);
      expect(vendorsApi.create).not.toHaveBeenCalled();
    });

    it('treats slug, phone and website as optional — unlike email', () => {
      fillValid();
      fixture.componentInstance.form.patchValue({ slug: '', phone: '', website: '' });
      fixture.componentInstance.submit();

      expect(vendorsApi.create).toHaveBeenCalledOnce();
    });

    it('submits translations, contact fields and is_active, and never a tenant_id', () => {
      fillValid();
      fixture.componentInstance.submit();

      const payload = vendorsApi.create.mock.calls[0]?.[0];
      expect(payload).toEqual({
        en: { name: 'Acme', description: 'Global seller' },
        ar: { name: 'أكمي', description: null },
        slug: 'acme',
        is_active: 1,
        email: 'ops@acme.com',
        phone: '+201234567890',
        website: 'https://acme.example',
      });
      expect(payload).not.toHaveProperty('tenant_id');
      expect(payload).not.toHaveProperty('logo');
    });

    it('normalises a blank description to null rather than an empty string', () => {
      fillValid();
      fixture.componentInstance.form.get('en.description')?.setValue('   ');
      fixture.componentInstance.submit();

      expect(vendorsApi.create.mock.calls[0]?.[0].en.description).toBeNull();
    });

    it('rejects an oversized logo before any request is attempted', () => {
      fillValid();
      fixture.componentInstance.onLogoFile(fileOfSize(VENDOR_LOGO_MAX_BYTES + 1));
      fixture.componentInstance.submit();

      expect(fixture.componentInstance.formError()).toBe('vendors.logo.tooLarge');
      expect(vendorsApi.create).not.toHaveBeenCalled();
    });

    it('rejects a logo whose type is outside the accepted image set', () => {
      fixture.componentInstance.onLogoFile(new File(['x'], 'logo.gif', { type: 'image/gif' }));

      expect(fixture.componentInstance.logoError()).toBe('vendors.logo.invalidType');
    });

    it('accepts webp, which the vendor rule allows even though the avatar rule does not', () => {
      fixture.componentInstance.onLogoFile(new File(['x'], 'logo.webp', { type: 'image/webp' }));

      expect(fixture.componentInstance.logoError()).toBeNull();
      expect(fixture.componentInstance.logoFile()).not.toBeNull();
    });

    it('maps a 422 onto the exact backend field names, including dotted locale keys', () => {
      vendorsApi.create.mockReturnValueOnce(
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'invalid',
              errors: {
                email: ['Taken.'],
                slug: ['Taken.'],
                'en.name': ['Required.'],
              },
            }) satisfies ApiError,
        ),
      );
      fillValid();
      fixture.componentInstance.submit();

      expect(fixture.componentInstance.form.controls.email.hasError('api')).toBe(true);
      expect(fixture.componentInstance.form.controls.slug.hasError('api')).toBe(true);
      expect(fixture.componentInstance.form.get('en.name')?.hasError('api')).toBe(true);
    });

    it('surfaces an unmapped 422 key, such as logo, as the inline form summary', () => {
      vendorsApi.create.mockReturnValueOnce(
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'invalid',
              // No `logo` control exists, so this key cannot map to a field.
              errors: { logo: ['Logo must be 15 MB or smaller.'] },
            }) satisfies ApiError,
        ),
      );
      fillValid();
      fixture.componentInstance.submit();

      expect(fixture.componentInstance.formError()).toBe('Logo must be 15 MB or smaller.');
    });

    it('reports unsaved changes once the form is dirty or a logo is staged', () => {
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

      fixture.componentInstance.onLogoFile(new File(['x'], 'logo.png', { type: 'image/png' }));
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    });

    it('clears the unsaved-changes guard and toasts once the write succeeds', () => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      fillValid();
      fixture.componentInstance.submit();

      expect(toast.success).toHaveBeenCalledWith('vendors.form.created');
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
      expect(navigate).toHaveBeenCalledWith(['/vendors']);
    });
  });

  describe('edit', () => {
    beforeEach(() => {
      paramMap$.next(convertToParamMap({ id: '7' }));
      create();
    });

    it('pre-fills the description for BOTH locales, not just Arabic', () => {
      // Regression: `form.reset()` omitted `en.description`, so saving an edit
      // silently cleared the English description that was already stored.
      expect(fixture.componentInstance.form.get('en.description')?.value).toBe('Global seller');
      expect(fixture.componentInstance.form.get('ar.description')?.value).toBe('بائع عالمي');
    });

    it('pre-fills the slug, which stays editable unlike a tenant code', () => {
      expect(fixture.componentInstance.form.controls.slug.value).toBe('acme');

      fixture.componentInstance.form.controls.slug.setValue('acme-renamed');
      fixture.componentInstance.submit();

      expect(vendorsApi.update.mock.calls[0]?.[1].slug).toBe('acme-renamed');
    });

    it('round-trips an untouched record without dropping a stored value', () => {
      fixture.componentInstance.submit();

      expect(vendorsApi.update).toHaveBeenCalledWith(
        7,
        {
          en: { name: 'Acme', description: 'Global seller' },
          ar: { name: 'أكمي', description: 'بائع عالمي' },
          slug: 'acme',
          is_active: 1,
          email: 'ops@acme.com',
          phone: '+201234567890',
          website: 'https://acme.example',
        },
        expect.anything(),
      );
    });

    it('attaches the logo only when a new file is staged, leaving JSON updates alone', () => {
      const logo = new File(['x'], 'logo.png', { type: 'image/png' });
      fixture.componentInstance.onLogoFile(logo);
      fixture.componentInstance.submit();

      expect(vendorsApi.update.mock.calls[0]?.[1].logo).toBe(logo);
    });

    it('renders the not-found state for an unknown id instead of ending the session', () => {
      vendorsApi.show.mockReturnValueOnce(
        throwError(() => ({ statusCode: 404, message: 'gone' }) satisfies ApiError),
      );
      paramMap$.next(convertToParamMap({ id: '999' }));
      fixture.detectChanges();

      expect(fixture.componentInstance.status()).toBe('not-found');
    });

    it('falls back to the error state for a server failure, with retry available', () => {
      vendorsApi.show.mockReturnValueOnce(
        throwError(() => ({ statusCode: 500, message: 'errors.server' }) satisfies ApiError),
      );
      paramMap$.next(convertToParamMap({ id: '8' }));
      fixture.detectChanges();

      expect(fixture.componentInstance.status()).toBe('error');
      expect(fixture.componentInstance.loadError()).toBe('errors.server');
    });
  });

  function create(): void {
    fixture = TestBed.createComponent(VendorFormComponent);
    fixture.detectChanges();
  }

  function fillValid(): void {
    fixture.componentInstance.form.setValue({
      en: { name: 'Acme', description: 'Global seller' },
      ar: { name: 'أكمي', description: '' },
      slug: 'acme',
      is_active: 1,
      email: 'ops@acme.com',
      phone: '+201234567890',
      website: 'https://acme.example',
    });
  }
});

function vendorDetail(): Vendor {
  return {
    id: 7,
    name: 'Acme',
    slug: 'acme',
    email: 'ops@acme.com',
    phone: '+201234567890',
    logo_url: null,
    website: 'https://acme.example',
    is_active: 1,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-02T09:12:44+00:00',
    description: 'Global seller',
    translations: [
      { locale: 'en', name: 'Acme', description: 'Global seller' },
      { locale: 'ar', name: 'أكمي', description: 'بائع عالمي' },
    ],
  };
}

function fileOfSize(bytes: number): File {
  const file = new File(['x'], 'logo.png', { type: 'image/png' });
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}
