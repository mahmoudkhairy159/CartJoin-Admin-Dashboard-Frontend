import { onDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { Observable } from 'rxjs';

/** Refresh mounted API reads after the request language has changed. */
export const dashboardLanguageChanges = new Observable<void>((subscriber) =>
  onDashboardLanguageChange(() => subscriber.next()),
);
