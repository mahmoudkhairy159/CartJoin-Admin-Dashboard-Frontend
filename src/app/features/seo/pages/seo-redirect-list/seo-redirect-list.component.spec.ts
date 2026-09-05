import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { SeoRedirectType } from '@domain/enums/seo-redirect-type';
import { SeoRedirect } from '@domain/models/seo.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SeoApiService } from '../../services/seo-api.service';
import { SeoRedirectListComponent } from './seo-redirect-list.component';

describe('SeoRedirectListComponent', () => {
  let fixture: ComponentFixture<SeoRedirectListComponent>;
  let api: { listRedirects: ReturnType<typeof vi.fn> };

  function configure(
    rows: readonly SeoRedirect[] = [redirectRow()],
    options: { locale?: string; tenants?: readonly { id: number; name: string }[] } = {},
  ) {
    const queryParamMap = convertToParamMap({ page: '1' });
    api = { listRedirects: vi.fn(() => of(page(rows))) };

    return TestBed.configureTestingModule({
      imports: [SeoRedirectListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: LOCALE_ID, useValue: options.locale ?? 'en' },
        { provide: SeoApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: {
            listDropdown: () => of(dropdownPage(options.tenants ?? [{ id: 3, name: 'Acme' }])),
          },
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
  }

  async function render(...args: Parameters<typeof configure>) {
    await configure(...args);
    signInWith(['seo.redirects.show']);
    fixture = TestBed.createComponent(SeoRedirectListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('round-trips the URL query through the list request', async () => {
    await render();
    expect(api.listRedirects).toHaveBeenCalled();
    expect(api.listRedirects.mock.calls[0]![0].page).toBe(1);
  });

  /**
   * `Modules/Seo/routes/admin-api.php` declares three `Route::get` and nothing
   * else; `config/acl.php:9-16` grants only `*.show`. Nothing that mutates may
   * appear on this screen.
   */
  it('renders no create, edit, delete, toggle or export affordance', async () => {
    const host = await render();

    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('app-action-button')).toBeNull();
    expect(host.querySelector('a[href*="/create"]')).toBeNull();
    expect(host.querySelector('a[href*="/edit"]')).toBeNull();
    expect(host.querySelector('[data-testid*="delete"]')).toBeNull();
    expect(host.querySelector('[data-testid*="toggle"]')).toBeNull();
    expect(host.querySelector('mat-slide-toggle')).toBeNull();
    expect(host.textContent).not.toContain('actions.create');
    expect(host.textContent).not.toContain('actions.delete');
    expect(host.textContent).not.toContain('actions.edit');
    expect(host.textContent).not.toContain('export.');
  });

  /** Both repositories paginate a fixed `latest()` builder — nothing sorts. */
  it('renders no clickable column header and exposes no sort api', async () => {
    const host = await render();

    expect(
      host.querySelectorAll('th.mat-sort-header:not(.mat-sort-header-disabled)').length,
    ).toBe(0);
    expect('applySort' in fixture.componentInstance).toBe(false);
    expect(host.querySelector('[data-testid="filter-sort-field"]')).toBeNull();
  });

  it('declares only the filters SeoRedirectFilter implements', async () => {
    await render();
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['tenantId', 'type', 'isActive', 'dateRange']);
  });

  /**
   * `SeoRedirectResource.php:24` casts to a real boolean, unlike the `0|1`
   * tinyints the rest of the platform sends.
   */
  it('renders is_active from a real boolean without a 0|1 converter', async () => {
    await render([redirectRow({ is_active: true })]);
    expect(fixture.componentInstance.activeValue(redirectRow({ is_active: true }))).toBe(1);
    expect(fixture.componentInstance.activeValue(redirectRow({ is_active: false }))).toBe(0);
  });

  /**
   * The label already reads "Moved Permanently (301)" — the server copy embeds
   * the numeral — so a separate 301 badge would render the code twice.
   */
  it('renders the type label alone, never label plus numeric badge', async () => {
    const host = await render();
    const chips = [...host.querySelectorAll('app-status-chip')].map((chip) => chip.textContent);
    expect(chips.some((text) => text?.includes('Moved Permanently (301)'))).toBe(true);
    expect(chips.filter((text) => text?.trim() === '301').length).toBe(0);
  });

  it('resolves the owning tenant from the dropdown and degrades to #id', async () => {
    await render([redirectRow()], { tenants: [{ id: 3, name: 'Acme' }] });
    expect(fixture.componentInstance.tenantName(redirectRow())).toBe('Acme');
    // No `tenant` object is serialised, so an id outside the cached dropdown
    // has no name to fall back to — only the id itself.
    expect(fixture.componentInstance.tenantName(redirectRow({ tenant_id: 404 }))).toBe('#404');
  });

  /**
   * `from_path`/`to_path` are LTR technical strings. Under `ar` they must stay
   * isolated or the leading slash migrates to the far end of the cell.
   */
  it('renders paths LTR-isolated under an ar locale', async () => {
    const host = await render([redirectRow()], { locale: 'ar' });

    const paths = [...host.querySelectorAll('app-path-cell bdi')];
    expect(paths.length).toBeGreaterThan(0);
    paths.forEach((node) => {
      expect(node.tagName.toLowerCase()).toBe('bdi');
      expect(node.getAttribute('dir')).toBe('ltr');
    });

    // The pair's separator is a mirrored-by-stylesheet glyph in a flex row,
    // never a hard-coded physical arrow position.
    expect(host.querySelector('.app-path-pair__arrow')?.classList).toContain(
      'ri-arrow-right-line',
    );
  });

  it('flags the cross-tenant view until a tenantId narrows it', async () => {
    const host = await render();
    expect(host.querySelector('[data-testid="seo-redirects-all-tenants"]')).not.toBeNull();

    fixture.componentInstance.query.set({ tenantId: 3 });
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="seo-redirects-all-tenants"]')).toBeNull();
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

function page(items: readonly SeoRedirect[]): Paginated<SeoRedirect> {
  return {
    items: [...items],
    pagination: {
      total: items.length,
      per_page: 15,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
    },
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
