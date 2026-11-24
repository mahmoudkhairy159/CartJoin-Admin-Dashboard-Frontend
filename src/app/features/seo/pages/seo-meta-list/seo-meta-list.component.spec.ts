import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { SeoMeta } from '@domain/models/seo.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { SeoApiService } from '../../services/seo-api.service';
import { adaptSeoMetaPage } from '../../services/seo-meta-page.adapter';
import { SeoMetaListComponent } from './seo-meta-list.component';

describe('SeoMetaListComponent', () => {
  let fixture: ComponentFixture<SeoMetaListComponent>;
  let api: { listMeta: ReturnType<typeof vi.fn> };
  let router: Router;

  /** Builds the page shape the service really produces from a bare array. */
  function adapted(rows: readonly SeoMeta[], page = 1, perPage = 15): Paginated<SeoMeta> {
    return adaptSeoMetaPage([...rows], { page, per_page: perPage });
  }

  function configure(
    result: Paginated<SeoMeta>,
    options: { locale?: string; params?: Record<string, string> } = {},
  ) {
    const queryParamMap = convertToParamMap(options.params ?? { page: '1' });
    api = { listMeta: vi.fn(() => of(result)) };

    return TestBed.configureTestingModule({
      imports: [SeoMetaListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: LOCALE_ID, useValue: options.locale ?? 'en' },
        { provide: SeoApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdownPage([{ id: 3, name: 'Acme' }])) },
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
    signInWith(['seo.meta.show']);
    fixture = TestBed.createComponent(SeoMetaListComponent);
    router = TestBed.inject(Router);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('round-trips the URL query through the list request', async () => {
    await render(adapted([metaRow()]));
    expect(api.listMeta).toHaveBeenCalled();
    expect(api.listMeta.mock.calls[0]![0].page).toBe(1);
  });

  /** Read-only, and with no `GET /seo/meta/{id}` there is not even a row link. */
  it('renders no create, edit, delete, toggle, export or row-detail control', async () => {
    const host = await render(adapted([metaRow()]));

    expect(host.querySelector('app-export-button')).toBeNull();
    expect(host.querySelector('app-action-button')).toBeNull();
    expect(host.querySelector('a[href*="/seo/meta/"]')).toBeNull();
    expect(host.querySelector('[data-testid*="delete"]')).toBeNull();
    expect(host.querySelector('[data-testid*="toggle"]')).toBeNull();
    expect(host.querySelector('mat-slide-toggle')).toBeNull();
    expect(host.textContent).not.toContain('actions.create');
    expect(host.textContent).not.toContain('actions.edit');
    expect(host.textContent).not.toContain('actions.delete');
    expect(host.textContent).not.toContain('export.');
  });

  it('renders no clickable column header and exposes no sort api', async () => {
    const host = await render(adapted([metaRow()]));

    expect(host.querySelectorAll('th.mat-sort-header:not(.mat-sort-header-disabled)').length).toBe(
      0,
    );
    expect('applySort' in fixture.componentInstance).toBe(false);
  });

  it('declares only the filters SeoMetaOverrideFilter implements', async () => {
    await render(adapted([metaRow()]));
    const keys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(keys).toEqual(['tenantId', 'entityType', 'entityId', 'noindex', 'dateRange']);
  });

  /**
   * The `entityType` select carries the **int** even though its labels come
   * from the slugs: the filter compares against the raw tinyint column.
   */
  it('offers entityType options valued by the int, never the slug', async () => {
    await render(adapted([metaRow()]));
    const entityType = fixture.componentInstance
      .filterDefinitions()
      .find((filter) => filter.key === 'entityType');

    const values = 'options' in entityType! ? entityType.options.map((o) => o.value) : [];
    expect(values).toEqual([1, 2, 3, 4]);
  });

  it('renders noindex from a real boolean, not a 0|1 tinyint', async () => {
    await render(adapted([metaRow()]));
    expect(fixture.componentInstance.noindexValue(metaRow({ noindex: true }))).toBe(1);
    expect(fixture.componentInstance.noindexValue(metaRow({ noindex: false }))).toBe(0);
    expect(fixture.componentInstance.noindexVariant(metaRow({ noindex: true }))).toBe('danger');
  });

  it('resolves the owning tenant from the dropdown and degrades to #id', async () => {
    await render(adapted([metaRow()]));
    expect(fixture.componentInstance.tenantName(metaRow())).toBe('Acme');
    expect(fixture.componentInstance.tenantName(metaRow({ tenant_id: 404 }))).toBe('#404');
  });

  it('renders the canonical url LTR-isolated under an ar locale', async () => {
    const host = await render(adapted([metaRow()]), { locale: 'ar' });

    const paths = [...host.querySelectorAll('app-path-cell bdi')];
    expect(paths.length).toBeGreaterThan(0);
    paths.forEach((node) => expect(node.getAttribute('dir')).toBe('ltr'));
  });

  // --- The missing pagination envelope ---------------------------------------

  describe('without pagination metadata', () => {
    it('shows a step footer instead of a numbered pager, and claims no total', async () => {
      const host = await render(adapted(fullPage(), 1, 15));

      expect(host.querySelector('[data-testid="seo-meta-pager"]')).not.toBeNull();
      // A numbered pager would have to invent `total`/`last_page`.
      expect(host.querySelector('app-paginator')).toBeNull();
      expect(host.querySelector('mat-paginator')).toBeNull();
      expect(fixture.componentInstance.rowCount()).toBeNull();
      expect(fixture.componentInstance.hasTotal()).toBe(false);
    });

    it('enables "next" on a full page, and never "previous" on page one', async () => {
      const host = await render(adapted(fullPage(), 1, 15));
      expect(host.querySelector<HTMLButtonElement>('[data-testid="seo-meta-next"]')!.disabled).toBe(
        false,
      );
      expect(
        host.querySelector<HTMLButtonElement>('[data-testid="seo-meta-previous"]')!.disabled,
      ).toBe(true);
    });

    /** A short page is the only proof available that this is the last one. */
    it('disables "next" on a partial page', async () => {
      const host = await render(adapted([metaRow()], 1, 15));
      expect(host.querySelector<HTMLButtonElement>('[data-testid="seo-meta-next"]')!.disabled).toBe(
        true,
      );
    });

    /**
     * `?page=99` returns `data: []` with no way to know `last_page`. Rendering
     * the ordinary empty state there would tell the operator the list is empty
     * when the earlier pages plainly were not.
     */
    it('offers a "back to first page" recovery on an empty page beyond the end', async () => {
      const host = await render(adapted([], 4, 15), { params: { page: '4' } });

      expect(fixture.componentInstance.isBeyondEnd()).toBe(true);
      expect(host.textContent).toContain('seo.meta.list.beyondEnd.title');
      expect(host.textContent).not.toContain('seo.meta.list.empty.title');

      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      fixture.componentInstance.firstPage();
      const params = navigate.mock.calls[0]![1]!.queryParams as Record<string, unknown>;
      expect(params['page']).toBe(1);
    });

    it('shows the ordinary empty state on an empty first page', async () => {
      const host = await render(adapted([], 1, 15));
      expect(fixture.componentInstance.isBeyondEnd()).toBe(false);
      expect(host.textContent).toContain('seo.meta.list.empty.title');
    });

    /** The moment the backend fix lands, the real count is shown again. */
    it('shows a real count as soon as the envelope carries a pagination block', async () => {
      await render({
        items: [metaRow()],
        pagination: {
          total: 42,
          per_page: 15,
          current_page: 1,
          last_page: 3,
          from: 1,
          to: 15,
        },
      });

      expect(fixture.componentInstance.hasTotal()).toBe(true);
      expect(fixture.componentInstance.rowCount()).toBe(42);
      expect(fixture.nativeElement.querySelector('[data-testid="seo-meta-pager"]')).toBeNull();
    });
  });
});

function metaRow(overrides: Partial<SeoMeta> = {}): SeoMeta {
  return {
    id: 5,
    tenant_id: 3,
    entity_type: 'product',
    entity_type_label: 'Product',
    entity_id: 91,
    title: 'حذاء رياضي أزرق',
    description: 'وصف',
    canonical_url: 'https://shop.example.test/ar/shoes',
    noindex: false,
    created_at: '2026-07-01T09:00:00.000000Z',
    updated_at: '2026-07-04T11:00:00.000000Z',
    ...overrides,
  };
}

/** Exactly `per_page` rows — the only evidence that more may exist. */
function fullPage(): SeoMeta[] {
  return Array.from({ length: 15 }, (_, index) => metaRow({ id: index + 1 }));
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
