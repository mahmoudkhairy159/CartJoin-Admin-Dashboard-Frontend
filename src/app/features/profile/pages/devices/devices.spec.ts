import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { DevicesComponent } from './devices.component';

describe('DevicesComponent', () => {
  it('renders count and current-browser status without token values', async () => {
    await TestBed.configureTestingModule({
      imports: [DevicesComponent],
      providers: [
        provideRouter([]),
        {
          provide: ProfileApiService,
          useValue: {
            devices: vi.fn(() => of(['secret-token'])),
            registerDevice: vi.fn(() => of(undefined)),
          },
        },
        provideTranslateStub(),
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DevicesComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('profile.devices.count: 1');
    expect(text).not.toContain('secret-token');
  });
});
