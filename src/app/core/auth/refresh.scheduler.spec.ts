import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { RefreshScheduler } from './refresh.scheduler';

describe('RefreshScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('schedules renewal two minutes before expiry and can cancel it', () => {
    const scheduler = TestBed.inject(RefreshScheduler);
    const refresh = vi.fn(() => of(undefined));

    scheduler.schedule(Date.now() + 180_000, refresh);
    vi.advanceTimersByTime(59_000);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(refresh).toHaveBeenCalledTimes(1);

    scheduler.schedule(Date.now() + 180_000, refresh);
    scheduler.cancel();
    vi.advanceTimersByTime(60_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
