import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { FilterBarComponent, FilterDefinition } from './filter-bar.component';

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

  it('renders the Tagus search-box and select toolbar', () => {
    const searchInput = fixture.nativeElement.querySelector('.search-box .input-search');
    expect(searchInput).not.toBeNull();
    expect(searchInput.getAttribute('placeholder')).toBe('filters.search');
    const select = fixture.nativeElement.querySelector('.tagus-form-group mat-select');
    expect(select).not.toBeNull();

    // mat-select renders its options in the overlay container, outside the
    // fixture element — open it and read them from the document body.
    const selectInstance = fixture.debugElement.query((element) =>
      element.nativeElement === select,
    )?.componentInstance as { open?: () => void } | undefined;
    selectInstance?.open?.();
    fixture.detectChanges();

    const options = Array.from(document.body.querySelectorAll('mat-option')).map(
      (option) => option.textContent?.trim(),
    );
    expect(options).toContain('filters.all');
    expect(options).toContain('Active');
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

  it('hides the clear action until a filter is active', () => {
    expect(fixture.nativeElement.querySelector('button.gray')).toBeNull();

    component.onSearch('admin');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button.gray')).not.toBeNull();
  });

  it('syncs the toolbar when the URL-backed initial query changes', () => {
    fixture.componentRef.setInput('initialQuery', { search: 'ops' });
    fixture.detectChanges();

    const searchInput = fixture.nativeElement.querySelector(
      '.search-box .input-search',
    ) as HTMLInputElement;
    expect(searchInput.value).toBe('ops');
  });
});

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
