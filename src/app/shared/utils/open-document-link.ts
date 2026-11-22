import { Observable, defer, finalize, map } from 'rxjs';

export function openDocumentLink(
  document: Document,
  read: () => Observable<{ url: string | null } | undefined>,
): Observable<void> {
  return defer(() => {
    const browser = document.defaultView;
    if (!browser) throw new Error('Document links require a browser.');

    // Open during the click so browsers can apply their normal popup rules.
    const tab = browser.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    let opened = false;
    return read().pipe(
      map((details) => {
        if (!details?.url) throw new Error('The document file is unavailable.');
        const url = new URL(details.url, document.baseURI);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
          throw new Error('The document link is invalid.');
        }
        (tab ?? browser).location.assign(url.href);
        opened = true;
      }),
      finalize(() => {
        if (!opened) tab?.close();
      }),
    );
  });
}
