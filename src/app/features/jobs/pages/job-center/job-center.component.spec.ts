import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { JobRegistryService } from '@core/api/job-registry.service';
import { ReportsApiService } from '@features/reports/services/reports-api.service';
import { ReportExportAdapter } from '@features/reports/services/report-export.adapter';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { JobCenterComponent } from './job-center.component';

describe('JobCenterComponent', () => {
  let fixture: ComponentFixture<JobCenterComponent>;
  let registry: JobRegistryService;

  async function configure() {
    await TestBed.configureTestingModule({
      imports: [JobCenterComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ReportsApiService, useValue: { download: () => of(new Blob()) } },
        { provide: ReportExportAdapter, useValue: { pollStatus: () => of() } },
      ],
    }).compileComponents();

    signInWith(['reports.export']);
    registry = TestBed.inject(JobRegistryService);
    registry.clear();
    fixture = TestBed.createComponent(JobCenterComponent);
    fixture.detectChanges();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function testId(id: string): HTMLElement | null {
    return host().querySelector(`[data-testid="${id}"]`);
  }

  it('states the session-scope limitation and shows an empty state', async () => {
    await configure();

    // The absence of a backend jobs-list is surfaced, not hidden.
    expect(testId('job-center-scope-note')).not.toBeNull();
    expect(testId('job-center-empty')).not.toBeNull();
    expect(testId('job-center-table')).toBeNull();
  });

  it('announces polling progress in a polite live region', async () => {
    await configure();

    const live = testId('job-center-live');
    expect(live?.getAttribute('aria-live')).toBe('polite');
    expect(live?.getAttribute('role')).toBe('status');
    expect(live?.textContent).toContain('jobs.live.idle');

    registry.recordStandard({
      jobId: 'j1',
      resourceKey: 'admins',
      kind: 'export',
      phase: 'polling',
      status: 'PROCESSING',
    });
    fixture.detectChanges();

    expect(testId('job-center-live')?.textContent).toContain('jobs.live.active');
  });

  it('reads a standard job from the uppercase namespace and offers no download here', async () => {
    await configure();
    registry.recordStandard({
      jobId: 'j1',
      resourceKey: 'admins',
      kind: 'export',
      phase: 'ready',
      status: 'COMPLETED',
    });
    fixture.detectChanges();

    expect(testId('job-status-export:j1')?.textContent).toContain('export.status.COMPLETED');
    expect(testId('job-download-export:j1')).toBeNull();
    // Re-running a filtered export belongs to its own list screen.
    expect(host().textContent).toContain('jobs.reRunElsewhere');
  });

  it('reads a report job from the lowercase namespace and offers the JSON download', async () => {
    await configure();
    registry.recordReportExport({
      jobId: '11111111-1111-4111-8111-111111111111',
      resourceKey: 'reports.revenue',
      phase: 'ready',
      status: 'ready',
      expiresAt: '2026-09-06T10:00:00+00:00',
    });
    fixture.detectChanges();

    expect(
      testId('job-status-report-export:11111111-1111-4111-8111-111111111111')?.textContent,
    ).toContain('reports.export.status.ready');
    // The download is offered from the job id alone; the entry carries no URL.
    expect(
      testId('job-download-report-export:11111111-1111-4111-8111-111111111111'),
    ).not.toBeNull();
  });

  it('never offers a download for an expired report job', async () => {
    await configure();
    registry.recordReportExport({
      jobId: 'r2',
      resourceKey: 'reports.orders',
      phase: 'expired',
      message: 'reports.export.gone',
    });
    fixture.detectChanges();

    expect(testId('job-download-report-export:r2')).toBeNull();
    expect(host().textContent).toContain('reports.export.gone');
  });

  it('downloads a ready report artifact by job id, never by a stored URL', async () => {
    const download = vi.fn(() => of(new Blob()));
    await configure();
    (TestBed.inject(ReportsApiService) as { download: unknown }).download = download;
    registry.recordReportExport({
      jobId: '22222222-2222-4222-8222-222222222222',
      resourceKey: 'reports.revenue',
      phase: 'ready',
      status: 'ready',
    });
    fixture.detectChanges();

    (
      testId('job-download-report-export:22222222-2222-4222-8222-222222222222') as HTMLButtonElement
    ).click();

    expect(download).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222');
  });
});
