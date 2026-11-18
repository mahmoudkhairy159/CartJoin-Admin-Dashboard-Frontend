import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { I18nService } from '@core/i18n/i18n.service';
import { DiscoveryStatus } from '@domain/enums/discovery-status';
import { DiscoveryComponent } from './discovery.component';
import { DiscoveryApiService, DiscoveryOfferReview } from './discovery-api.service';
describe('Discovery review source binding', () => {
  it('requires an explicit review and carries the viewed revision and source hash; conflicts do not retry approval', async () => {
    const api = {
      queue: vi.fn(() =>
        of({ stores: [], offers: [], pagination: { current_page: 1, last_page: 1 } }),
      ),
      reviewOffer: vi.fn(() => throwError(() => ({ statusCode: 409 }))),
    };
    await TestBed.configureTestingModule({
      providers: [
        { provide: I18nService, useValue: { language: signal('en') } },
        { provide: DiscoveryApiService, useValue: api },
      ],
    })
      .overrideComponent(DiscoveryComponent, { set: { template: '', imports: [] } })
      .compileComponents();
    const component = TestBed.createComponent(DiscoveryComponent).componentInstance;
    const offer: DiscoveryOfferReview = {
      id: 1,
      tenant_id: 9,
      product_id: 17,
      name: { en: 'Reviewed lamp' },
      store: { en: 'Store' },
      opted_in: 1,
      status: DiscoveryStatus.PENDING,
      revision: 3,
      source_hash: 'a'.repeat(64),
      review_notes: null,
      synced_at: null,
      sync_error: null,
    };
    component.choose('offer', offer);
    component.notes = 'Reviewed current public details.';
    component.submit();
    expect(api.reviewOffer).not.toHaveBeenCalled();
    component.verified = true;
    component.submit();
    expect(api.reviewOffer).toHaveBeenCalledWith(9, 17, {
      approved: true,
      revision: 3,
      notes: 'Reviewed current public details.',
      source_hash: 'a'.repeat(64),
    });
    expect(component.error()).toContain('Refresh');
    expect(api.reviewOffer).toHaveBeenCalledOnce();
  });
});
