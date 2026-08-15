import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    TestBed.configureTestingModule({});
  });

  it('persists and applies presentation options without reload', () => {
    const theme = TestBed.inject(ThemeService);

    theme.update('appearance', 'dark');
    theme.update('sidebarHidden', true);

    expect(theme.state().appearance).toBe('dark');
    expect(document.documentElement.classList.contains('app-theme-dark')).toBe(true);
    expect(localStorage.getItem('ui.theme')).toContain('sidebarHidden');
  });
});
