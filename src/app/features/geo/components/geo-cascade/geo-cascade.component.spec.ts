import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { GeoLookupService } from '../../services/geo-lookup.service';
import { GeoCascadeComponent } from './geo-cascade.component';

@Component({
  standalone: true,
  imports: [GeoCascadeComponent, ReactiveFormsModule],
  template: `
    <app-geo-cascade [countryControl]="country" [stateControl]="state" [cityControl]="city" />
  `,
})
class GeoCascadeHostComponent {
  readonly country = new FormControl<number | null>(null);
  readonly state = new FormControl<number | null>(null);
  readonly city = new FormControl<number | null>(null);
}

describe('GeoCascadeComponent', () => {
  let fixture: ComponentFixture<GeoCascadeHostComponent>;
  let host: GeoCascadeHostComponent;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GeoCascadeHostComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideTranslateStub(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GeoCascadeHostComponent);
    host = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    flushDropdowns();
  });

  afterEach(() => {
    // Every parent change fires a scoped refetch; a test that asserts on the
    // control state rather than on the wire legitimately leaves some in
    // flight. Drain them before verifying so an unflushed picker request is
    // not reported as an unexpected one — and, more importantly, so a failure
    // here cannot leave the TestBed instantiated for the next file.
    flushDropdowns();
    TestBed.inject(GeoLookupService).invalidateAll();
    http.verify();
  });

  it('disables the dependent levels until their parent is chosen', () => {
    expect(host.country.enabled).toBe(true);
    // A disabled control is excluded from `value`, so a level with no parent
    // cannot contribute a stale id to the payload either.
    expect(host.state.disabled).toBe(true);
    expect(host.city.disabled).toBe(true);
  });

  it('enables the next level once a parent is chosen', () => {
    pickCountry(12);

    expect(host.state.enabled).toBe(true);
    expect(host.city.disabled).toBe(true);

    pickState(34);

    expect(host.city.enabled).toBe(true);
  });

  it('clears every level below a parent the operator changed', () => {
    pickCountry(12);
    pickState(34);
    host.city.setValue(77);
    fixture.detectChanges();

    pickCountry(13);

    expect(host.state.value).toBeNull();
    expect(host.city.value).toBeNull();
  });

  it('does not clear anything when the form is seeded programmatically', () => {
    // The edit screen patches a stored record with `reset()`, which leaves
    // every control pristine. Clearing there would wipe the very values being
    // loaded before the operator ever saw them.
    host.country.reset(12);
    host.state.reset(34);
    host.city.reset(77);
    fixture.detectChanges();
    flushDropdowns();

    expect(host.country.value).toBe(12);
    expect(host.state.value).toBe(34);
    expect(host.city.value).toBe(77);
  });

  it('refetches the child options scoped to the newly chosen parent', () => {
    pickCountry(12);
    const first = flushDropdowns();
    expect(
      first.some(
        (url) => url.includes('/area/states/list-dropdown') && url.includes('countryId=12'),
      ),
    ).toBe(true);

    pickCountry(13);
    const second = flushDropdowns();
    // Without the refetch the state list would keep country 12's options,
    // which look plausible and are wrong.
    expect(
      second.some(
        (url) => url.includes('/area/states/list-dropdown') && url.includes('countryId=13'),
      ),
    ).toBe(true);
  });

  it('offers only active regions for a new selection', () => {
    pickCountry(12);
    const urls = flushDropdowns();

    // Existing selections resolve by id independently of this filtered feed.
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(new URL(url, 'http://localhost').searchParams.get('isActive')).toBe('1');
    }
  });

  function pickCountry(id: number): void {
    host.country.setValue(id);
    host.country.markAsDirty();
    fixture.detectChanges();
  }

  function pickState(id: number): void {
    host.state.setValue(id);
    host.state.markAsDirty();
    fixture.detectChanges();
  }

  /** Answers active dropdown requests and reports the URLs that were served. */
  function flushDropdowns(): string[] {
    const requests = http.match((request) => request.url.includes('/list-dropdown'));
    const urls: string[] = [];

    requests.forEach((request) => {
      if (request.cancelled) return;
      urls.push(request.request.urlWithParams);
      request.flush({
        success: true,
        statusCode: 200,
        data: {
          data: [{ id: 12, name: 'Egypt' }],
          pagination: {
            total: 1,
            per_page: 100,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 1,
          },
        },
      });
    });

    // Resolving a saved id can read a detail even when it is outside the dropdown page.
    const details = http.match(
      (req) => req.method === 'GET' && /\/area\/(countries|states|cities)\/\d+$/.test(req.url),
    );
    for (const req of details) {
      if (req.cancelled) continue;
      const id = Number(req.request.url.split('/').pop());
      req.flush({ success: true, statusCode: 200, data: { id, name: 'Region ' + id } });
    }
    fixture.detectChanges();
    return urls;
  }
});
