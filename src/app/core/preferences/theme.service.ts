import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

import { PreferenceStorage } from './preference.storage';

export type Appearance = 'light' | 'dark';

export interface ThemePreferences {
  appearance: Appearance;
  sidebarDark: boolean;
  headerDark: boolean;
  sidebarRight: boolean;
  sidebarHidden: boolean;
  cardBorder: boolean;
  cardRounded: boolean;
}

const DEFAULTS: ThemePreferences = {
  appearance: 'light',
  sidebarDark: false,
  headerDark: false,
  sidebarRight: false,
  sidebarHidden: false,
  cardBorder: true,
  cardRounded: true,
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly preferences = inject(PreferenceStorage);
  private readonly document = inject(DOCUMENT);
  private readonly stateSignal = signal<ThemePreferences>({
    ...DEFAULTS,
    appearance: this.initialAppearance(),
    ...this.preferences.read<Partial<ThemePreferences>>('theme', {}),
  });

  readonly state = this.stateSignal.asReadonly();

  constructor() {
    this.apply(this.stateSignal());
  }

  update<K extends keyof ThemePreferences>(key: K, value: ThemePreferences[K]): void {
    const next = { ...this.stateSignal(), [key]: value };
    this.stateSignal.set(next);
    this.apply(next);
  }

  toggleAppearance(): void {
    this.update('appearance', this.stateSignal().appearance === 'dark' ? 'light' : 'dark');
  }

  private initialAppearance(): Appearance {
    if (typeof matchMedia === 'undefined') {
      return DEFAULTS.appearance;
    }

    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private apply(state: ThemePreferences): void {
    this.preferences.write('theme', state);
    this.document.documentElement.classList.toggle('app-theme-dark', state.appearance === 'dark');
    this.document.documentElement.classList.toggle('app-card-borderless', !state.cardBorder);
    this.document.documentElement.classList.toggle('app-card-square', !state.cardRounded);
  }
}
