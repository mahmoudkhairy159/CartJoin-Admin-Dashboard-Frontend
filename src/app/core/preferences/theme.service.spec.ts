import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = '';
    document.body.classList.remove('dark-theme');
    TestBed.configureTestingModule({});
  });

  it('persists and applies the appearance without reload', () => {
    const theme = TestBed.inject(ThemeService);

    theme.update('appearance', 'dark');

    expect(theme.state().appearance).toBe('dark');
    // Tagus theme contract: dark mode is the body class, not an html class.
    expect(document.body.classList.contains('dark-theme')).toBe(true);
    expect(localStorage.getItem('ui.theme')).toContain('dark');
  });

  it('ignores retired customizer flags in stored preferences', () => {
    localStorage.setItem(
      'ui.theme',
      JSON.stringify({ appearance: 'dark', sidebarDark: true, headerDark: true }),
    );
    const theme = TestBed.inject(ThemeService);

    expect(theme.state()).toEqual({ appearance: 'dark' });
    expect(localStorage.getItem('ui.theme')).not.toContain('sidebarDark');
  });
});
