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
