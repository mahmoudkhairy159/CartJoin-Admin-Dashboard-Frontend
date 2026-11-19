import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NavigationEnd, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Subject, filter, firstValueFrom, of } from 'rxjs';

import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { REPORT_PERMISSIONS } from '../../reports.permissions';
import { ReportResponse } from '../../reports.types';
import { ReportExportAdapter } from '../../services/report-export.adapter';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

describe('ReportViewComponent browser history', () => {
  it('records filter edits and cancels old snapshots when history restores them', async () => {
    const daily = new Subject<ReportResponse>();
    const monthly = new Subject<ReportResponse>();
    const reads = [NEVER, daily, monthly, NEVER];
    const read = vi.fn(() => reads.shift() ?? NEVER);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'reports/:type', component: ReportViewComponent }]),
        provideLocationMocks(),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ReportsApiService, useValue: { read } },
        {
          provide: ReportExportAdapter,
          useValue: { startAndPoll: () => of(), pollStatus: () => of() },
        },
      ],
    });
    signInWith([REPORT_PERMISSIONS.show, REPORT_PERMISSIONS.export]);
    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    const location = TestBed.inject(Location);
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(
      '/reports/revenue?from=2026-11-01&to=2026-11-07',
      ReportViewComponent,
    );
    const navigate = async (change: () => void) => {
      const finished = firstValueFrom(
        router.events.pipe(filter((event) => event instanceof NavigationEnd)),
      );
      change();
      await finished;
    };

    await navigate(() => component.toControl.setValue('2026-11-15'));
    await navigate(() => component.selectPeriod('monthly'));
    expect(daily.observed).toBe(false);
    expect(monthly.observed).toBe(true);

    await navigate(() => location.back());
    expect(component.period()).toBe('daily');
    expect(component.toControl.value).toBe('2026-11-15');
    expect(monthly.observed).toBe(false);

    await navigate(() => location.back());
    expect(component.toControl.value).toBe('2026-11-07');
    await navigate(() => location.forward());
    expect(component.period()).toBe('daily');
    expect(component.toControl.value).toBe('2026-11-15');
    await navigate(() => location.forward());
    expect(component.period()).toBe('monthly');
    expect(component.toControl.value).toBe('2026-11-15');
    expect(read).toHaveBeenCalledTimes(7);
  });
});
