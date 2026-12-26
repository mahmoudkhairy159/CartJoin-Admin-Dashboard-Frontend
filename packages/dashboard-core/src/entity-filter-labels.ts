import {
  DestroyRef,
  Signal,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, map, take } from 'rxjs';
import { ListFilterValues, onDashboardLanguageChange } from './index.js';
import { MAX_PAGE_SIZE, Paginated } from './pagination.js';

interface Option {
  id: number;
  name: string;
}

interface Source {
  (query: { per_page: number }): Observable<Paginated<Option> | undefined>;
  resolve?: (id: number) => Observable<Option | undefined>;
}

interface Filter {
  key: string;
  kind?: string;
  source?: Source;
}

interface Selection {
  id: number;
  source: Source;
  name?: string;
}

/** One label per visible selection. A restored view can change IDs while its menu is closed. */
export function createEntityFilterLabels(
  filters: Signal<readonly Filter[]>,
  query: Signal<ListFilterValues>,
) {
  const destroyRef = inject(DestroyRef);
  const language = signal(0);
  destroyRef.onDestroy(onDashboardLanguageChange(() => language.update((version) => version + 1)));

  const selections = linkedSignal<number, Map<string, Selection>>({
    source: language,
    computation: (version, previous) => {
      const prior = previous?.source === version ? previous.value : undefined;
      const values = query();
      const next = new Map<string, Selection>();
      for (const { kind, key, source } of filters()) {
        const id = values[key];
        if (kind !== 'entity' || !source || typeof id !== 'number') continue;
        const existing = prior?.get(key);
        next.set(
          key,
          existing?.id === id && existing.source === source ? existing : { id, source },
        );
      }
      return next;
    },
  });

  function select(key: string, option: Option | null): void {
    const current = selections().get(key);
    if (!option || current?.id !== option.id || !option.name?.trim()) return;
    selections.update((items) => new Map(items).set(key, { ...current, name: option.name }));
  }

  // Keep unrelated lookups alive across search, paging or another chip changing.
  const requests = new Map<string, { selection: Selection; subscription: Subscription }>();
  effect(() => {
    const active = selections();
    untracked(() => {
      for (const [key, request] of requests) {
        if (active.get(key) !== request.selection) {
          request.subscription.unsubscribe();
          requests.delete(key);
        }
      }
      for (const [key, selection] of active) {
        if (selection.name || requests.has(key)) continue;
        const { source, id } = selection;
        const lookup = source.resolve
          ? source.resolve(id)
          : source({ per_page: MAX_PAGE_SIZE }).pipe(
              map((page) => page?.items.find((item) => item.id === id)),
            );
        const subscription = lookup.pipe(take(1), takeUntilDestroyed(destroyRef)).subscribe({
          next: (option) => {
            if (option && selections().get(key) === selection) select(key, option);
          },
          // Keep the ID fallback until a new selection or picker result is available.
          error: () => undefined,
        });
        requests.set(key, { selection, subscription });
      }
    });
  });

  const names = computed(() => {
    const result: Record<string, string> = {};
    for (const [key, selection] of selections()) {
      if (selection.name) result[key] = selection.name;
    }
    return result;
  });
  return { names, select };
}
