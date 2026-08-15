import { DestroyRef, Injectable, inject } from '@angular/core';
import { Observable, take } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class RefreshScheduler {
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.cancel());
  }

  schedule(expiresAt: number, refresh: () => Observable<unknown>): void {
    this.cancel();

    const dueInMs = Math.max(0, expiresAt - Date.now() - 120_000);
    this.timer = setTimeout(() => {
      this.timer = null;
      refresh()
        .pipe(take(1))
        .subscribe({ error: () => undefined });
    }, dueInMs);
  }

  cancel(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
