import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { SeoRedirectType } from '@domain/enums/seo-redirect-type';
import { SeoRedirect } from '@domain/models/seo.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SeoApiService } from '../../services/seo-api.service';
import { SeoRedirectDetailComponent } from './seo-redirect-detail.component';

describe('SeoRedirectDetailComponent', () => {
  let fixture: ComponentFixture<SeoRedirectDetailComponent>;

  function configure(
    response: Observable<SeoRedirect | undefined>,
    options: { id?: string; locale?: string } = {},
  ) {
    return TestBed.configureTestingModule({
      imports: [SeoRedirectDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: LOCALE_ID, useValue: options.locale ?? 'en' },
        { provide: SeoApiService, useValue: { showRedirect: vi.fn(() => response) } },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdownPage([{ id: 3, name: 'Acme' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: options.id ?? '17' })),
            queryParamMap: of(convertToParamMap({})),
          },
        },
      ],
    }).compileComponents();
  }

  async function render(...args: Parameters<typeof configure>) {
    await configure(...args);
    signInWith(['seo.redirects.show']);
    fixture = TestBed.createComponent(SeoRedirectDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders the record returned by GET /seo/redirects/{id}', async () => {
    const host = await render(of(redirectRow()));
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host.textContent).toContain('/old-shoes');
    expect(host.textContent).toContain('/shoes');
  });

  /**
   * The controller `abort(404, …)`s and `bootstrap/app.php:88-157` registers no
   * `NotFoundHttpException` renderer, so the body carries **no `statusCode`
   * and no `success`** — classification must come from the HTTP status alone.
   */
  it('classifies the raw-body 404 as not-found, with no statusCode in the body', async () => {
    const rawBody404: ApiError = { statusCode: 404, message: 'SEO resource not found.' };
    // Mirrors what `mapHttpError()` produces from `{ "message": "…" }`: there
    // are no `errors`, and the value came from `error.status`, not the body.
    expect(rawBody404.errors).toBeUndefined();

    await render(throwError(() => rawBody404));

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.record()).toBeNull();
  });

  it('renders the error state, not not-found, for any other failure', async () => {
    await render(throwError(() => ({ statusCode: 500, message: 'errors.generic' }) as ApiError));
    expect(fixture.componentInstance.status()).toBe('error');
  });

  it('treats a non-numeric route id as not-found without calling the api', async () => {
    await configure(of(redirectRow()), { id: 'abc' });
    signInWith(['seo.redirects.show']);
    fixture = TestBed.createComponent(SeoRedirectDetailComponent);
    fixture.detectChanges();

    const api = TestBed.inject(SeoApiService) as unknown as {
      showRedirect: ReturnType<typeof vi.fn>;
    };
    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(api.showRedirect).not.toHaveBeenCalled();
  });

  /** No write route exists on this guard — only "back to list". */
  it('renders no edit, delete or toggle action', async () => {
    const host = await render(of(redirectRow()));

    const actions = [...host.querySelectorAll('app-action-button')].map((node) => node.textContent);
    expect(actions.length).toBe(1);
    expect(actions[0]).toContain('seo.redirects.actions.backToList');
    expect(host.querySelector('[data-testid*="delete"]')).toBeNull();
    expect(host.querySelector('[data-testid*="toggle"]')).toBeNull();
    expect(host.querySelector('mat-slide-toggle')).toBeNull();
    expect(host.querySelector('form')).toBeNull();
    expect(host.textContent).not.toContain('actions.edit');
    expect(host.textContent).not.toContain('actions.delete');
  });

  it('renders is_active from a real boolean, not a 0|1 tinyint', async () => {
    await render(of(redirectRow()));
    expect(fixture.componentInstance.activeValue(redirectRow({ is_active: true }))).toBe(1);
    expect(fixture.componentInstance.activeValue(redirectRow({ is_active: false }))).toBe(0);
  });

  it('degrades the owning tenant to #id when the dropdown has no entry', async () => {
    await render(of(redirectRow()));
    expect(fixture.componentInstance.tenantName(redirectRow())).toBe('Acme');
    expect(fixture.componentInstance.tenantName(redirectRow({ tenant_id: 404 }))).toBe('#404');
  });

  it('renders both paths LTR-isolated with a copy control under an ar locale', async () => {
    const host = await render(of(redirectRow()), { locale: 'ar' });

    const paths = [...host.querySelectorAll('app-path-cell bdi')];
    expect(paths.length).toBe(2);
    paths.forEach((node) => expect(node.getAttribute('dir')).toBe('ltr'));

    // Copying the path is the only "action" a read-only surface can support.
    expect(host.querySelectorAll('[data-testid="path-cell-copy"]').length).toBe(2);
  });
});

function redirectRow(overrides: Partial<SeoRedirect> = {}): SeoRedirect {
  return {
    id: 17,
    tenant_id: 3,
    from_path: '/old-shoes',
    to_path: '/shoes',
    type: SeoRedirectType.MOVED_PERMANENTLY,
    type_label: 'Moved Permanently (301)',
    is_active: true,
    hit_count: 128,
    created_at: '2026-07-01T09:00:00.000000Z',
    updated_at: '2026-07-04T11:00:00.000000Z',
    ...overrides,
  };
}

function dropdownPage(entries: readonly { id: number; name: string }[]) {
  return {
    items: entries.map((entry) => ({ ...entry, image_url: null })),
    pagination: {
      total: entries.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: entries.length,
    },
  };
}
