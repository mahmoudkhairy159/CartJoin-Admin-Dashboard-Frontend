import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';

import { SessionStore } from '@core/auth/session.store';
import { apiUrl } from '../../../testing/api-url';
import { TenantNamePipe } from './tenant-name.pipe';

@Component({
  imports: [TenantNamePipe],
  template: `<span data-testid="cell">{{ tenantId() | tenantName }}</span>`,
})
class Host {
  readonly tenantId = signal<number | null>(7);
}

describe('TenantNamePipe', () => {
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

  it('renders #id first, then swaps in the resolved tenant name', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();

    // First render starts the shared lookup; the id is the fallback meanwhile.
    expect(cell(fixture)).toBe('#7');
    http.expectOne(apiUrl('/tenants/list-dropdown?per_page=100')).flush(dropdownEnvelope());

    // Impure pipe: the lookup's revision bump — deliberately deferred to a
    // microtask so a synchronous source can never write a signal mid-render —
    // re-runs it on the next CD pass.
    await Promise.resolve();
    fixture.detectChanges();
    expect(cell(fixture)).toBe('Acme');
  });

  it('keeps the #id fallback for tenants the lookup does not know', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.tenantId.set(404);
    fixture.detectChanges();
    http.expectOne(apiUrl('/tenants/list-dropdown?per_page=100')).flush(dropdownEnvelope());

    fixture.detectChanges();
    expect(cell(fixture)).toBe('#404');
  });

  it('renders the dash for a missing tenant id', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.tenantId.set(null);
    fixture.detectChanges();

    expect(cell(fixture)).toBe('—');
    http.expectNone(apiUrl('/tenants/list-dropdown?per_page=100'));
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
      data: [{ id: 7, name: 'Acme', image_url: null }],
      pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1, from: 1, to: 1 },
    },
  };
}
