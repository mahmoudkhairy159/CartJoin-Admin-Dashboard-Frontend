import { TestBed } from '@angular/core/testing';
import { NEVER, finalize, map, of, timer } from 'rxjs';
import { TestScheduler } from 'rxjs/testing';

import { JobRegistryService } from '@core/api/job-registry.service';
import { ReportExportAdapter, ReportExportState } from './report-export.adapter';
import { ReportsApiService } from './reports-api.service';

// Root-owned regression: a request that never answers must not leave an
// operator watching a permanent spinner after the polling budget expires.
describe('ReportExportAdapter stalled network safety', () => {
  function configure(exportStatus: ReportsApiService['exportStatus']): ReportExportAdapter {
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportsApiService, useValue: { exportStatus } },
        { provide: JobRegistryService, useValue: { recordReportExport: vi.fn() } },
      ],
    });
    return TestBed.inject(ReportExportAdapter);
  }

  it('terminates and releases a stalled status request within a bounded time', () => {
    let released = 0;
    const api = {
      exportStatus: vi.fn(() => NEVER.pipe(finalize(() => released++))),
    };
    const adapter = configure(api.exportStatus);
    const states: ReportExportState[] = [];
    let completed = false;
    const scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));

    scheduler.run(() => {
      adapter
        .pollStatus('12345678-1234-4234-9234-123456789abc', 'orders', {
          intervalMs: 10,
          maxPolls: 2,
        })
        .subscribe({ next: (state) => states.push(state), complete: () => (completed = true) });

      scheduler.schedule(() => {
        expect(['timeout', 'failed']).toContain(states.at(-1)?.phase);
        expect(completed).toBe(true);
        expect(released).toBe(api.exportStatus.mock.calls.length);
      }, 20_000);
    });
  });

  it('allows a slow response to finish without overlapping requests and still times out', () => {
    const request = vi.fn(() =>
      timer(5_000).pipe(
        map(() => ({ status: 'processing' as const, actor_type: 'admin-api', actor_id: 1 })),
      ),
    );
    const adapter = configure(request);
    const states: ReportExportState[] = [];
    let completed = false;
    const scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));
    scheduler.run(() => {
      adapter
        .pollStatus('12345678-1234-4234-9234-123456789abc', 'orders', {
          intervalMs: 10,
          maxPolls: 2,
        })
        .subscribe({ next: (state) => states.push(state), complete: () => (completed = true) });
      scheduler.schedule(() => {
        expect(request).toHaveBeenCalledTimes(1);
        expect(states.map((state) => state.phase)).toEqual(['polling', 'timeout']);
        expect(completed).toBe(true);
      }, 20_000);
    });
  });

  it('does not overwrite a ready result with a later deadline', () => {
    const request = vi.fn(() =>
      of({ status: 'ready' as const, actor_type: 'admin-api', actor_id: 1 }),
    );
    const adapter = configure(request);
    const states: ReportExportState[] = [];
    let completed = false;
    const scheduler = new TestScheduler((actual, expected) => expect(actual).toEqual(expected));
    scheduler.run(() => {
      adapter
        .pollStatus('12345678-1234-4234-9234-123456789abc', 'orders', {
          intervalMs: 10,
          maxPolls: 2,
        })
        .subscribe({ next: (state) => states.push(state), complete: () => (completed = true) });
      scheduler.schedule(() => {
        expect(request).toHaveBeenCalledTimes(1);
        expect(states.map((state) => state.phase)).toEqual(['ready']);
        expect(completed).toBe(true);
      }, 20_000);
    });
  });
});
