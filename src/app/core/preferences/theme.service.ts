import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

import { PreferenceStorage } from './preference.storage';

export type Appearance = 'light' | 'dark';

export interface ThemePreferences {
  appearance: Appearance;
}

/**
 * Light/dark is the only presentation choice: the Tagus theme customizer
 * (dark header, dark sidebar, right sidebar, card border/rounding) was retired
 * so the product has one look (design-unification/DESIGN.md §10).
 * `dark-theme` lives on <body>, as in the Tagus contract.
 */
const DEFAULTS: ThemePreferences = {
  appearance: 'light',
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly preferences = inject(PreferenceStorage);
  private readonly document = inject(DOCUMENT);
  private readonly stateSignal = signal<ThemePreferences>({
    appearance: this.storedAppearance() ?? this.initialAppearance(),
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

  /** Earlier builds persisted customizer flags alongside `appearance`; only the latter is read. */
  private storedAppearance(): Appearance | null {
    const stored = this.preferences.read<{ appearance?: unknown }>('theme', {});
    return stored.appearance === 'dark' || stored.appearance === 'light' ? stored.appearance : null;
  }

  private initialAppearance(): Appearance {
    if (typeof matchMedia === 'undefined') {
      return DEFAULTS.appearance;
    }

    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private apply(state: ThemePreferences): void {
    this.preferences.write('theme', state);
    this.document.body.classList.toggle('dark-theme', state.appearance === 'dark');
  }
}
