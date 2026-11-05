import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { apiUrl } from '../../../testing/api-url';
import { VendorNamePipe } from './vendor-name.pipe';

@Component({
  imports: [VendorNamePipe],
  template: `<span data-testid="cell">{{ vendorId() | vendorName }}</span>`,
})
class Host {
  readonly vendorId = signal<number | null>(7);
}

describe('VendorNamePipe', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'session-a',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 120_000,
    });
  });

  afterEach(() => http.verify());

  it('renders #id first, then swaps in the resolved vendor name', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    expect(cell(fixture)).toBe('#7');
    http.expectOne(apiUrl('/vendors/list-dropdown?per_page=100')).flush(dropdownEnvelope());

    // The lookup's revision bump is deliberately deferred to a microtask (see
    // TenantLookup) — let it run before the next CD pass.
    await Promise.resolve();
    fixture.detectChanges();
    expect(cell(fixture)).toBe('Acme Corp');
  });

  it('keeps the #id fallback for vendors the lookup does not know', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.vendorId.set(404);
    fixture.detectChanges();
    http.expectOne(apiUrl('/vendors/list-dropdown?per_page=100')).flush(dropdownEnvelope());

    fixture.detectChanges();
    expect(cell(fixture)).toBe('#404');
  });

  it('renders the dash for a missing vendor id', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.vendorId.set(null);
    fixture.detectChanges();

    expect(cell(fixture)).toBe('—');
    http.expectNone(apiUrl('/vendors/list-dropdown?per_page=100'));
  });

  function cell(fixture: ComponentFixture<Host>): string | null {
    const element = fixture.nativeElement.querySelector('[data-testid="cell"]') as HTMLElement;
    return element?.textContent?.trim();
  }
});

function dropdownEnvelope() {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: [{ id: 7, name: 'Acme Corp', image_url: null }],
      pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
    },
  };
}
