import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { TenantScopeService } from '@core/tenant-scope/tenant-scope.service';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { StorefrontSettings } from '@domain/models/storefront-settings.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { StorefrontSettingsApiService } from '../../services/storefront-settings-api.service';
import { StorefrontSettingsViewerComponent } from './storefront-settings-viewer.component';

describe('StorefrontSettingsViewerComponent', () => {
  let fixture: ComponentFixture<StorefrontSettingsViewerComponent>;
  let api: { show: ReturnType<typeof vi.fn> };

  const tenants: DropdownOption[] = [
    { id: 4, name: 'Acme Retail' },
    { id: 9, name: 'Nile Bazaar' },
  ];

  async function configure(
    options: {
      settings?: StorefrontSettings;
      error?: ApiError;
      tenantQueryParam?: string;
      scopedTenantId?: number;
    } = {},
  ) {
    api = {
      show: vi.fn((): Observable<StorefrontSettings | undefined> =>
        options.error
          ? throwError(() => options.error as ApiError)
          : of(options.settings ?? storefrontSettings()),
      ),
    };

    const queryParamMap = convertToParamMap(
      options.tenantQueryParam === undefined ? {} : { tenant: options.tenantQueryParam },
    );

    // A few cases re-`configure()` inside the test body with a different
    // fixture after the suite's own `beforeEach` already built one.
    TestBed.resetTestingModule();

    await TestBed.configureTestingModule({
      imports: [StorefrontSettingsViewerComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: StorefrontSettingsApiService, useValue: api },
        {
          provide: TenantScopeService,
          useValue: {
            tenantId: () => options.scopedTenantId ?? null,
            isScoped: () => options.scopedTenantId !== undefined,
          },
        },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdownPage(tenants)) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    signInWith(['storefront.settings.show']);
    fixture = TestBed.createComponent(StorefrontSettingsViewerComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  /** What the operator does: pick a tenant out of the dropdown. */
  function selectTenant(option: DropdownOption): void {
    fixture.componentInstance.onTenantSelected(option);
    fixture.detectChanges();
  }

  it('resolves the header tenant instead of a stale storefront bookmark', async () => {
    await configure({ tenantQueryParam: '4', scopedTenantId: 9 });

    expect(api.show).toHaveBeenCalledExactlyOnceWith(9);
    expect(fixture.componentInstance.selectedTenant()?.id).toBe(9);
    expect(host().querySelector<HTMLInputElement>('app-entity-select input')?.disabled).toBe(true);
  });

  it('keeps the latest store visible when a previous settings request finishes late', async () => {
    await configure();
    const slow = new Subject<StorefrontSettings>();
    api.show
      .mockReturnValueOnce(slow)
      .mockReturnValueOnce(of(storefrontSettings({ announcement_bar_text: 'Nile Bazaar offer' })));
    selectTenant(tenants[0]!);
    selectTenant(tenants[0]!);
    expect(api.show).toHaveBeenCalledTimes(1);
    selectTenant(tenants[1]!);
    slow.next(storefrontSettings({ announcement_bar_text: 'Old store offer' }));
    await fixture.whenStable();

    expect(host().textContent).toContain('Nile Bazaar offer');
    expect(host().textContent).not.toContain('Old store offer');
    expect(slow.observed).toBe(false);
  });

  it('cancels an in-flight request on clear and ignores late errors', async () => {
    await configure();
    const slow = new Subject<StorefrontSettings>();
    api.show.mockReturnValueOnce(slow);
    selectTenant(tenants[0]!);
    fixture.componentInstance.onTenantSelected(null);
    slow.error({ statusCode: 500, message: 'errors.generic' });
    await fixture.whenStable();

    expect(host().querySelector('[data-testid="storefront-tenant-prompt"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="storefront-error"]')).toBeNull();
  });

  it('identifies a store that disappeared after selection without offering retry', async () => {
    await configure({ error: { statusCode: 404, message: 'Gone' } });
    selectTenant(tenants[0]!);

    expect(host().querySelector('[data-testid="storefront-not-found"]')).not.toBeNull();
    expect(host().querySelector('[data-testid="storefront-error"]')).toBeNull();
  });

  describe('before a tenant is selected', () => {
    beforeEach(async () => {
      await configure();
    });

    it('issues no request and renders the tenant prompt', () => {
      expect(api.show).not.toHaveBeenCalled();
      expect(host().querySelector('[data-testid="storefront-tenant-prompt"]')).not.toBeNull();
      expect(fixture.componentInstance.status()).toBe('no-tenant');
    });

    it('offers a tenant dropdown and no free-text tenant id input', () => {
      expect(host().querySelector('[data-testid="storefront-tenant-select"]')).not.toBeNull();
      expect(host().querySelector('input[name="tenant_id"]')).toBeNull();
      expect(host().querySelector('input[type="number"]')).toBeNull();
    });
  });

  describe('when a tenant is selected', () => {
    beforeEach(async () => {
      await configure();
      selectTenant(tenants[0]!);
    });

    it('fetches exactly once, with the picked tenant id', () => {
      expect(api.show).toHaveBeenCalledTimes(1);
      expect(api.show).toHaveBeenCalledWith(4);
      expect(fixture.componentInstance.status()).toBe('ready');
    });

    it('does not refetch when the picker re-emits the same tenant', () => {
      selectTenant(tenants[0]!);
      expect(api.show).toHaveBeenCalledTimes(1);
    });

    it('refetches for a different tenant', () => {
      selectTenant(tenants[1]!);
      expect(api.show).toHaveBeenCalledTimes(2);
      expect(api.show).toHaveBeenLastCalledWith(9);
    });

    /** `tenant_id` is omitted from the resource; the dropdown pick is the label. */
    it('names the owning tenant from the selection, not from the payload', () => {
      const scope = host().querySelector('[data-testid="storefront-scope"]');
      expect(scope?.textContent).toContain('Acme Retail');
    });

    /** Read-only viewer: no editor of any kind may render. */
    it('renders no save, edit, form or preview control', () => {
      const element = host();
      expect(element.querySelector('form')).toBeNull();
      expect(element.querySelector('button[type="submit"]')).toBeNull();
      expect(element.querySelector('mat-slide-toggle')).toBeNull();
      expect(element.querySelector('textarea')).toBeNull();
      expect(element.querySelector('iframe')).toBeNull();
      expect(element.querySelector('app-settings-form')).toBeNull();
      expect(element.textContent).not.toContain('actions.save');
      // Only the tenant picker's own input may exist.
      expect(element.querySelectorAll('input').length).toBe(1);
    });

    it('renders social_links and home_config through the shared JSON viewer', () => {
      expect(host().querySelector('[data-testid="storefront-social-links"]')).not.toBeNull();
      expect(host().querySelector('[data-testid="storefront-home-config"]')).not.toBeNull();
    });

    it('renders the flags as booleans, not as 0/1', () => {
      const enabled = host().querySelector('[data-testid="storefront-announcement-enabled"]');
      expect(enabled?.textContent?.trim()).toBe('storefrontSettings.values.enabled');
      expect(enabled?.textContent).not.toContain('1');
    });
  });

  it('lists social URLs and uses quiet missing-asset and empty-layout text', async () => {
    await configure({
      settings: storefrontSettings({
        social_links: { instagram: 'https://instagram.example/shop' },
        home_config: { sections: [] },
      }),
    });
    selectTenant(tenants[0]!);
    const element = host();
    expect(
      element.querySelector('[data-testid="storefront-social-links"] a')?.getAttribute('href'),
    ).toBe('https://instagram.example/shop');
    expect(element.querySelector('[data-testid="storefront-social-links"]')?.textContent).toContain(
      'instagram',
    );
    expect(element.querySelector('[data-testid="storefront-home-config"]')?.textContent).toContain(
      'storefrontSettings.layout.empty',
    );
    expect(
      element.querySelector('[data-testid="storefront-asset-logo_url"]')?.textContent,
    ).toContain('storefrontSettings.assets.logo_url.empty');
    expect(element.querySelector('[data-testid="storefront-asset-logo_url"] img')).toBeNull();
  });

  describe('custom_css', () => {
    /** A hostile stylesheet: escape attempts for <style>, </pre> and a URL sink. */
    const hostileCss = [
      '</pre><style>body{display:none}</style>',
      '<img src=x onerror="alert(1)">',
      'body{background:url("javascript:alert(1)")}',
    ].join('\n');

    beforeEach(async () => {
      await configure({ settings: storefrontSettings({ custom_css: hostileCss }) });
      selectTenant(tenants[0]!);
    });

    it('renders it as inert text and injects no style or markup', () => {
      const element = host();
      const block = element.querySelector('[data-testid="storefront-custom-css"]');

      expect(block?.closest('details')?.open).toBe(false);
      expect(block?.tagName).toBe('PRE');
      expect(block?.getAttribute('dir')).toBe('ltr');
      // Interpolated, so the payload is text content and not parsed markup.
      expect(block?.textContent).toBe(hostileCss);
      expect(block?.children.length).toBe(0);
      expect(block?.querySelector('style')).toBeNull();
      expect(block?.querySelector('img')).toBeNull();

      // Nothing anywhere on the page turned it into CSS or markup.
      expect(element.querySelector('style')).toBeNull();
      expect(element.innerHTML).not.toContain('<style>');
      expect(element.querySelector('[style*="display"]')).toBeNull();
      expect(element.querySelector('img[src="x"]')).toBeNull();
    });

    it('shows an empty note instead of a block when there is no CSS', async () => {
      await configure({ settings: storefrontSettings({ custom_css: null }) });
      selectTenant(tenants[0]!);

      expect(host().querySelector('[data-testid="storefront-custom-css"]')).toBeNull();
      expect(host().querySelector('[data-testid="storefront-custom-css-empty"]')).not.toBeNull();
    });
  });

  describe('asset URLs', () => {
    it('never binds a javascript: or data: URL to an img src or an href', async () => {
      await configure({
        settings: storefrontSettings({
          logo_url: 'javascript:alert(1)',
          favicon_url: 'data:text/html;base64,PHNjcmlwdD4=',
          og_default_image_url: '//evil.example/pixel.png',
        }),
      });
      selectTenant(tenants[0]!);

      const element = host();
      element.querySelectorAll('img').forEach((image) => {
        expect(image.getAttribute('src')).not.toMatch(/^\s*(javascript|data|vbscript):/i);
      });
      element.querySelectorAll('a').forEach((anchor) => {
        expect(anchor.getAttribute('href')).not.toMatch(/^\s*(javascript|data|vbscript):/i);
      });

      // Each unsafe value falls back rather than silently disappearing…
      expect(
        element.querySelector('[data-testid="storefront-asset-fallback-logo_url"]'),
      ).not.toBeNull();
      expect(
        element.querySelector('[data-testid="storefront-asset-fallback-favicon_url"]'),
      ).not.toBeNull();
      // …and the raw value is still shown, as inert LTR-isolated text.
      expect(element.textContent).toContain('javascript:alert(1)');
    });

    it('renders a safe https asset as an image with alt text and a copyable link', async () => {
      await configure({
        settings: storefrontSettings({ logo_url: 'https://cdn.example/logo.png' }),
      });
      selectTenant(tenants[0]!);

      const image = host().querySelector<HTMLImageElement>(
        '[data-testid="storefront-asset-logo_url"] img',
      );
      expect(image?.getAttribute('src')).toBe('https://cdn.example/logo.png');
      expect(image?.getAttribute('alt')).toBe('storefrontSettings.assets.logo_url.alt');

      const anchor = host().querySelector<HTMLAnchorElement>(
        '[data-testid="storefront-asset-logo_url"] a',
      );
      expect(anchor?.getAttribute('href')).toBe('https://cdn.example/logo.png');
      expect(anchor?.getAttribute('rel')).toBe('noopener noreferrer');
      expect(anchor?.querySelector('bdi')?.getAttribute('dir')).toBe('ltr');
    });

    it('falls back when the image fails to load', async () => {
      await configure({
        settings: storefrontSettings({ logo_url: 'https://cdn.example/missing.png' }),
      });
      selectTenant(tenants[0]!);

      host()
        .querySelector<HTMLImageElement>('[data-testid="storefront-asset-logo_url"] img')!
        .dispatchEvent(new Event('error'));
      fixture.detectChanges();

      expect(
        host().querySelector('[data-testid="storefront-asset-fallback-logo_url"]'),
      ).not.toBeNull();
    });
  });

  describe('error handling', () => {
    it('shows an inline validation message and no page crash on 422', async () => {
      await configure({
        error: {
          statusCode: 422,
          message: 'The tenant id is required.',
          errors: { tenant_id: ['The tenant id is required.'] },
        },
      });
      selectTenant(tenants[0]!);

      expect(fixture.componentInstance.status()).toBe('no-tenant');
      const message = host().querySelector('[data-testid="storefront-validation"]');
      expect(message?.textContent).toContain('The tenant id is required.');
      expect(host().querySelector('[data-testid="storefront-error"]')).toBeNull();
    });

    it('shows a retryable error state on 500 and refetches on retry', async () => {
      await configure({ error: { statusCode: 500, message: 'errors.generic' } });
      selectTenant(tenants[0]!);

      expect(fixture.componentInstance.status()).toBe('error');
      expect(host().querySelector('[data-testid="storefront-error"]')).not.toBeNull();

      fixture.componentInstance.retry();
      expect(api.show).toHaveBeenCalledTimes(2);
    });

    it('keeps the session on 403 and renders the error state, never a sign-out', async () => {
      await configure({ error: { statusCode: 403, message: 'errors.forbidden.toast' } });
      selectTenant(tenants[0]!);

      expect(fixture.componentInstance.status()).toBe('error');
      expect(host().querySelector('[data-testid="storefront-error"]')).not.toBeNull();
    });
  });

  describe('the ?tenant= query parameter', () => {
    it('fetches once when the linked tenant exists in the dropdown', async () => {
      await configure({ tenantQueryParam: '9' });

      expect(api.show).toHaveBeenCalledTimes(1);
      expect(api.show).toHaveBeenCalledWith(9);
      expect(fixture.componentInstance.selectedTenant()?.name).toBe('Nile Bazaar');
    });

    it('fetches nothing for an id the dropdown does not know, and says why', async () => {
      await configure({ tenantQueryParam: '4242' });

      expect(api.show).not.toHaveBeenCalled();
      expect(fixture.componentInstance.status()).toBe('no-tenant');
      expect(fixture.componentInstance.unresolvedLinkTenantId()).toBe(4242);
      expect(host().querySelector('[data-testid="storefront-unresolved-link"]')).not.toBeNull();
    });

    it.each([['0'], ['-3'], ['abc'], ['1.5'], ['']])(
      'fetches nothing for the non-id query value %p',
      async (raw) => {
        await configure({ tenantQueryParam: raw });
        expect(api.show).not.toHaveBeenCalled();
      },
    );
  });

  describe('the just-upserted hint', () => {
    it('is shown when updated_at sits at the request time', async () => {
      await configure({
        settings: storefrontSettings({ updated_at: new Date().toISOString() }),
      });
      selectTenant(tenants[0]!);

      expect(fixture.componentInstance.justUpsertedHint()).toBe(true);
      expect(host().querySelector('[data-testid="storefront-upsert-hint"]')).not.toBeNull();
    });

    it('is hidden for a row last touched long ago', async () => {
      await configure({
        settings: storefrontSettings({ updated_at: '2024-01-01T00:00:00+00:00' }),
      });
      selectTenant(tenants[0]!);

      expect(fixture.componentInstance.justUpsertedHint()).toBe(false);
      expect(host().querySelector('[data-testid="storefront-upsert-hint"]')).toBeNull();
    });
  });
});

function storefrontSettings(overrides: Partial<StorefrontSettings> = {}): StorefrontSettings {
  return {
    announcement_bar_enabled: true,
    announcement_bar_text: 'Free shipping over 500',
    announcement_bar_url: 'https://tenant.example/sale',
    maintenance_mode: false,
    maintenance_message: null,
    cookie_consent_enabled: true,
    footer_copyright_text: '© Acme Retail',
    social_links: [{ platform: 'x', url: 'https://x.example/acme' }],
    custom_css: '.header { color: #333; }',
    favicon_url: null,
    logo_url: null,
    og_default_image_url: null,
    home_config: { sections: [{ type: 'banner', id: 3 }] },
    updated_at: '2024-01-01T00:00:00+00:00',
    ...overrides,
  };
}

function dropdownPage(items: readonly DropdownOption[]): Paginated<DropdownOption> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
  };
}
