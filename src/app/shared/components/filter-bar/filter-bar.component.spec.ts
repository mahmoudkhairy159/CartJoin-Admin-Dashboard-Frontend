import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import {
  FilterBarComponent,
  FilterBarViewOptionsDirective,
  FilterDefinition,
} from './filter-bar.component';

describe('FilterBarComponent', () => {
  let fixture: ComponentFixture<FilterBarComponent>;
  let component: FilterBarComponent;
  let emitted: Record<string, string | number | undefined>[];

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [FilterBarComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(FilterBarComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.queryChange.subscribe((query) => emitted.push(query));
    fixture.componentRef.setInput('filters', filters);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces search changes by 300 ms', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(299);
    expect(emitted).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(emitted).toEqual([{ search: 'admin' }]);
  });

  it('renders the search control and hides the selects behind the filters popover', () => {
    const searchInput = fixture.nativeElement.querySelector('.filter-bar__search-input');
    expect(searchInput).not.toBeNull();
    expect(searchInput.getAttribute('placeholder')).toBe('filters.search');

    // The filter selects exist only while the popover is open; before that
    // the toolbar shows just the pill triggers and the search box.
    expect(fixture.nativeElement.querySelector('.tagus-form-group mat-select')).toBeNull();

    openFiltersPopover();
    const select = document.querySelector('.tagus-form-group mat-select') as HTMLElement | null;
    expect(select).not.toBeNull();
    expect(select?.getAttribute('aria-label')).toBe('Active');

    // mat-select renders its options in a second overlay container, outside
    // the popover — open it and read them from the document body.
    (
      document.querySelector('.mat-mdc-select-trigger') as HTMLElement | null
    )?.click();
    fixture.detectChanges();

    const options = Array.from(document.body.querySelectorAll('mat-option')).map(
      (option) => option.textContent?.trim(),
    );
    expect(options).toContain('filters.all');
    expect(options).toContain('Active');
  });

  it('keeps optional search help inside the search control without adding visible toolbar text', () => {
    fixture.componentRef.setInput('searchHint', 'tenants.filters.searchHint');
    fixture.detectChanges();

    const search = fixture.nativeElement.querySelector('.filter-bar__search') as HTMLElement;
    const input = fixture.nativeElement.querySelector(
      '.filter-bar__search-input',
    ) as HTMLInputElement;
    const helpIcon = fixture.nativeElement.querySelector(
      '.filter-bar__search-hint-icon',
    ) as HTMLElement;
    const helpText = fixture.nativeElement.querySelector(
      '.filter-bar__search-hint',
    ) as HTMLElement;

    expect(search.classList.contains('has-hint')).toBe(true);
    expect(helpIcon.getAttribute('title')).toBe('tenants.filters.searchHint');
    // The icon is a hover affordance only — describedby is the accessible
    // path, so the icon must not add a second announcement or a tab stop.
    expect(helpIcon.getAttribute('aria-hidden')).toBe('true');
    expect(helpIcon.hasAttribute('tabindex')).toBe(false);
    expect(input.getAttribute('aria-describedby')).toBe(helpText.id);
    expect(helpText.textContent?.trim()).toBe('tenants.filters.searchHint');
  });

  it('omits the search help entirely when no hint is provided', () => {
    expect(fixture.nativeElement.querySelector('.filter-bar__search-hint')).toBeNull();
    expect(
      (fixture.nativeElement.querySelector('.filter-bar__search-input') as HTMLInputElement)
        .getAttribute('aria-describedby'),
    ).toBeNull();
  });

  it('emits immediately when a filter changes', () => {
    component.onFilterChange('isActive', 0);

    expect(emitted).toEqual([{ isActive: 0 }]);
  });

  it('clears all query values', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    emitted = [];

    component.clearAll();

    expect(emitted).toEqual([{}]);
  });

  it('keeps the popover clear action visible but disabled until a query value is set', () => {
    openFiltersPopover();
    const clear = document.querySelector('.filter-bar__clear') as HTMLButtonElement | null;
    expect(clear).not.toBeNull();
    expect(clear?.disabled).toBe(true);

    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(clear?.disabled).toBe(false);
  });

  it('shows the active filter count badge on the filters trigger', () => {
    expect(fixture.nativeElement.querySelector('.filter-bar__count')).toBeNull();

    component.onFilterChange('isActive', 0);
    fixture.detectChanges();

    const badge = fixture.nativeElement.querySelector('.filter-bar__count');
    expect(badge?.textContent?.trim()).toBe('1');
  });

  it('renders dismissible chips for active search and filters', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    component.onFilterChange('isActive', 0);
    fixture.detectChanges();

    const chips = Array.from(
      fixture.nativeElement.querySelectorAll('.filter-bar__chip:not(.filter-bar__chip--clear)'),
    ) as HTMLButtonElement[];
    expect(chips.length).toBe(2);

    chips[0]?.click();
    fixture.detectChanges();
    expect(emitted.at(-1)).toEqual({ isActive: 0 });
  });

  it('does not count the visible search box as a popover filter', () => {
    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.filter-bar__count')).toBeNull();
  });

  it('flips the filters pill chevron while the popover is open', async () => {
    const pill = fixture.nativeElement.querySelector(
      '.filter-bar__pill--filters',
    ) as HTMLButtonElement | null;
    expect(pill?.querySelector('.filter-bar__chevron')).not.toBeNull();
    expect(pill?.classList.contains('is-open')).toBe(false);

    openFiltersPopover();
    await fixture.whenStable();

    expect(pill?.classList.contains('is-open')).toBe(true);
  });

  it('omits the view options pill when no menu is projected', () => {
    expect(fixture.nativeElement.querySelector('.filter-bar__pill--view-options')).toBeNull();
  });

  it('syncs the toolbar when the URL-backed initial query changes', () => {
    fixture.componentRef.setInput('initialQuery', { search: 'ops', isActive: 1 });
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      '.filter-bar__search-input',
    ) as HTMLInputElement;
    expect(searchInput.value).toBe('ops');

    openFiltersPopover();
    const selected = document.querySelector('mat-select .mat-mdc-select-value-text');
    expect(selected?.textContent?.trim()).toBe('Active');
  });

  /**
   * The popover is a MatMenu attached to the CDK overlay on `document.body`,
   * outside the fixture element — click the pill trigger, then query the
   * document instead of the fixture.
   */
  function openFiltersPopover(): void {
    (
      fixture.nativeElement.querySelector('.filter-bar__pill--filters') as HTMLButtonElement | null
    )?.click();
    fixture.detectChanges();
  }
});

describe('FilterBarComponent view options slot', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FilterBarComponent, FilterBarViewOptionsDirective, MatMenuModule, ViewOptionsHost],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();
  });

  it('renders the pill only when a menu is projected, and triggers it', () => {
    const host = TestBed.createComponent(ViewOptionsHost);
    host.detectChanges();

    // No `filters` bound and no popover pill; the projected slot is what
    // makes the View options pill appear.
    expect(host.nativeElement.querySelector('.filter-bar__pill--filters')).toBeNull();
    const pill = host.nativeElement.querySelector(
      '.filter-bar__pill--view-options',
    ) as HTMLButtonElement | null;
    expect(pill).not.toBeNull();

    pill?.click();
    host.detectChanges();

    expect(document.querySelector('[data-testid="view-option-item"]')).not.toBeNull();
  });
});

@Component({
  selector: 'app-view-options-host',
  standalone: true,
  imports: [FilterBarComponent, FilterBarViewOptionsDirective, MatMenuModule, MatButtonModule],
  template: `
    <app-filter-bar>
      <mat-menu filterBarViewOptions #viewMenu="matMenu">
        <button mat-menu-item type="button" data-testid="view-option-item">Density</button>
      </mat-menu>
    </app-filter-bar>
  `,
})
class ViewOptionsHost {}

const filters: readonly FilterDefinition[] = [
  {
    key: 'isActive',
    label: 'Active',
    options: [
      { label: 'Inactive', value: 0 },
      { label: 'Active', value: 1 },
    ],
  },
];
