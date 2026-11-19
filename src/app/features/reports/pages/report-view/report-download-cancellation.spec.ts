import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';

import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ReportExportAdapter } from '../../services/report-export.adapter';
import { ReportsApiService } from '../../services/reports-api.service';
import { ReportViewComponent } from './report-view.component';

// Root-owned regression for a response arriving after the operator has changed
// the report window. Neither a file save nor an error may revive the old export.
describe('ReportViewComponent private download cancellation', () => {
  let fixture: ComponentFixture<ReportViewComponent>;

  afterEach(() => vi.restoreAllMocks());

  it.each(['resolve', 'reject'] as const)(
    'ignores a late download %s after changing period',
    async (outcome) => {
      const download = new Subject<Blob>();
      await TestBed.configureTestingModule({
        imports: [ReportViewComponent],
        providers: [
          provideRouter([]),
          provideNoopAnimations(),
          provideTranslateStub(),
          {
            provide: ReportsApiService,
            useValue: {
              read: () => of({ report_type: 'orders', available: true, data: { total: 1 } }),
              download: () => download,
            },
          },
          {
            provide: ReportExportAdapter,
            useValue: { startAndPoll: () => of(), pollStatus: () => of() },
          },
          {
            provide: ActivatedRoute,
            useValue: {
              paramMap: of(convertToParamMap({ type: 'orders' })),
              queryParamMap: of(convertToParamMap({})),
              queryParams: of({}),
              snapshot: {
                queryParamMap: convertToParamMap({}),
                paramMap: convertToParamMap({ type: 'orders' }),
              },
            },
          },
        ],
      }).compileComponents();
      signInWith(['reports.show', 'reports.export']);
      fixture = TestBed.createComponent(ReportViewComponent);
      fixture.detectChanges();
      const save = vi
        .spyOn(URL, 'createObjectURL')
        .mockReturnValue('blob:cancelled-report')
        .mockClear();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const component = fixture.componentInstance;
      component.exportState.set({
        phase: 'ready',
        jobId: '12345678-1234-4234-9234-123456789abc',
      });
      component.downloadExport();
      expect(download.observed).toBe(true);

      component.selectPeriod('monthly');
      if (outcome === 'resolve') {
        download.next(new Blob(['old report']));
        download.complete();
      } else {
        download.error({ statusCode: 404, message: 'old report expired' });
      }

      expect(save).not.toHaveBeenCalled();
      expect(download.observed).toBe(false);
      expect(component.exportState()).toBeNull();
      expect(component.downloading()).toBe(false);
    },
  );
});
