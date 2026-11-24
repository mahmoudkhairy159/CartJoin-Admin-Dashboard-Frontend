import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** The same toggle opens the off-canvas drawer or collapses the desktop rail. */
@Injectable({ providedIn: 'root' })
export class SidebarCollapseService {
  private readonly view = inject(DOCUMENT).defaultView;
  private readonly destroyRef = inject(DestroyRef);
  private readonly collapsedSignal = signal(false);
  // Keep in sync with cj-down(xl) in _sidebar.scss.
  private readonly drawerQuery = this.view?.matchMedia?.('(max-width: 1279.98px)');
  private readonly drawerViewportSignal = signal(
    this.drawerQuery?.matches ?? (this.view?.innerWidth ?? 1280) < 1280,
  );

  readonly collapsed = this.collapsedSignal.asReadonly();
  readonly drawerViewport = this.drawerViewportSignal.asReadonly();
  readonly drawerOpen = computed(() => this.drawerViewport() && this.collapsed());

  constructor() {
    const query = this.drawerQuery;
    if (query) {
      const onChange = (event: MediaQueryListEvent): void => {
        this.drawerViewportSignal.set(event.matches);
      };
      query.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  toggle(): void {
    this.collapsedSignal.update((value) => !value);
  }

  close(): void {
    this.collapsedSignal.set(false);
  }
}
