import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';

/** Keeps the opener available while Material replaces a menu with a dialog. */
@Injectable({ providedIn: 'root' })
export class MenuDialogFocusService {
  private opener: HTMLElement | null = null;
  private dialogOpener: HTMLElement | null = null;

  constructor() {
    const doc = inject(DOCUMENT);
    const abort = new AbortController();
    const capture = (event: Event) => {
      if (
        event instanceof KeyboardEvent &&
        !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)
      )
        return;
      const target = event.target;
      if (!(target instanceof Element)) return;

      const trigger = target.closest<HTMLElement>('[aria-haspopup="menu"]');
      if (trigger) {
        this.opener = trigger;
        this.dialogOpener = null;
        return;
      }
      const menu = target.closest<HTMLElement>('[role="menu"]');
      this.dialogOpener = menu
        ? (doc.querySelector<HTMLElement>('[aria-controls="' + CSS.escape(menu.id) + '"]') ??
          this.opener)
        : null;
      if (!menu) this.opener = null;
    };
    const options = { capture: true, signal: abort.signal };
    doc.addEventListener('click', capture, options);
    doc.addEventListener('keydown', capture, options);
    inject(DestroyRef).onDestroy(() => abort.abort());
  }

  takeOpener(): HTMLElement | null {
    const opener = this.dialogOpener;
    this.dialogOpener = null;
    return opener?.isConnected ? opener : null;
  }
}
