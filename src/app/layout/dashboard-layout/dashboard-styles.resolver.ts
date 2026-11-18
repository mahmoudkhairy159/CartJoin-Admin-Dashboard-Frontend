import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';

/** Load workspace styles before mounting the shell, keeping shared theme overrides later in the cascade. */
export function loadDashboardStyles(): Promise<boolean> | boolean {
  const document = inject(DOCUMENT);
  const existing = document.getElementById('dashboard-chrome') as HTMLLinkElement | null;
  if (existing?.sheet) return true;
  const link = existing ?? document.createElement('link');
  return new Promise<boolean>((resolve, reject) => {
    link.addEventListener('load', () => resolve(true), { once: true });
    link.addEventListener(
      'error',
      () => {
        link.remove();
        reject(new Error('Unable to load dashboard styles.'));
      },
      { once: true },
    );
    if (!existing) {
      link.id = 'dashboard-chrome';
      link.rel = 'stylesheet';
      const url = new URL('dashboard-chrome.css', document.baseURI);
      url.searchParams.set('v', new URL(import.meta.url).pathname.split('/').pop() ?? '');
      link.href = url.href;
      document.head.insertBefore(
        link,
        document.head.querySelector('style, link[rel="stylesheet"]'),
      );
    }
  });
}
