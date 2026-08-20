import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { DeviceIdentityService } from '@core/preferences/device-identity.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { DevicesComponent } from './devices.component';

describe('DevicesComponent', () => {
  it('renders loading then device rows with truncated tokens', async () => {
    await TestBed.configureTestingModule({
      imports: [DevicesComponent],
      providers: [
        provideRouter([]),
        {
          provide: ProfileApiService,
          useValue: {
            devices: vi.fn(() => of(['abcdefghij1234567890xyz'])),
            registerDevice: vi.fn(() => of(undefined)),
          },
        },
        {
          provide: DeviceIdentityService,
          useValue: { deviceId: 'other-browser' },
        },
        provideTranslateStub(),
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DevicesComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('profile.devices.count');
    expect(text).toContain('abcdefghij…890xyz');
    expect(text).not.toContain('abcdefghij1234567890xyz');
    expect(fixture.nativeElement.querySelector('app-loading-block')).toBeNull();
    expect(fixture.nativeElement.querySelector('.devices__list')).not.toBeNull();
  });
});
