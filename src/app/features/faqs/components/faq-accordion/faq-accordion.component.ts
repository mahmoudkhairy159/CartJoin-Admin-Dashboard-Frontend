import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface FaqAccordionItem {
  id: string | number;
  question: string;
  answer: string;
  eyebrow?: string | null;
  dir?: 'ltr' | 'rtl' | 'auto';
  lang?: string;
}

/**
 * Bilingual FAQ preview — Tagus course-details panel tokens, custom chrome
 * (not MatExpansion) so each locale owns its own `dir` without fighting the
 * header flex row that left-aligned Arabic titles.
 */
@Component({
  selector: 'app-faq-accordion',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './faq-accordion.component.html',
  styleUrl: './faq-accordion.component.scss',
})
export class FaqAccordionComponent {
  readonly idPrefix = `faq-preview-${nextAccordionId++}`;
  readonly items = input.required<readonly FaqAccordionItem[]>();
  /** When set, that panel starts expanded. Ignored when `expandAll` is true. */
  readonly expandedId = input<string | number | null>(null);
  /** Optionally open every panel by default. */
  readonly expandAll = input(false);
  /** Allow more than one panel open at once. */
  readonly multi = input(true);
  /** `split` places locale cards side-by-side on wide screens. */
  readonly layout = input<'stack' | 'split'>('stack');

  /** `null` = still using the expandAll / expandedId defaults. */
  private readonly openOverride = signal<ReadonlySet<string | number> | null>(null);

  readonly openIds = computed(() => {
    const override = this.openOverride();
    if (override) {
      return override;
    }

    const seeded = new Set<string | number>();
    if (this.expandAll()) {
      for (const item of this.items()) {
        seeded.add(item.id);
      }
      return seeded;
    }

    const focused = this.expandedId();
    if (focused !== null && focused !== undefined) {
      seeded.add(focused);
    }
    return seeded;
  });

  isOpen(id: string | number): boolean {
    return this.openIds().has(id);
  }

  toggle(id: string | number): void {
    const next = new Set(this.openIds());
    const willOpen = !next.has(id);

    if (!this.multi()) {
      next.clear();
      if (willOpen) {
        next.add(id);
      }
    } else if (willOpen) {
      next.add(id);
    } else {
      next.delete(id);
    }

    this.openOverride.set(next);
  }
}

let nextAccordionId = 0;
