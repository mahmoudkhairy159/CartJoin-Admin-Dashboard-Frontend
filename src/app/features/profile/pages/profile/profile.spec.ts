import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProfileComponent } from './profile.component';

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let profileApi: {
    updateProfile: ReturnType<typeof vi.fn>;
    closeAccount: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    profileApi = {
      updateProfile: vi.fn(() => of(undefined)),
      closeAccount: vi.fn(() => of(undefined)),
    };
    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProfileApiService, useValue: profileApi },
        provideTranslateStub(),
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setAdmin(null);
    component = TestBed.createComponent(ProfileComponent).componentInstance;
  });

  it('reports required, phone and uniqueness field errors', () => {
    component.form.controls.name.markAsTouched();
    expect(component.fieldError('name')).toBe('validation.required');

    component.form.controls.phone.setValue('01001001001');
    component.form.controls.phone.markAsTouched();
    expect(component.fieldError('phone')).toBe('validation.e164');

    component.form.controls.email.setErrors({ api: 'Email has already been taken.' });
    component.form.controls.email.markAsTouched();
    expect(component.fieldError('email')).toBe('Email has already been taken.');
  });

  it('rejects oversized avatars before any request is issued', () => {
    const file = new File(['x'], 'avatar.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 });
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file] });

    component.selectAvatar({ target: input } as unknown as Event);
    component.submit();

    expect(component.avatarError()).toBe('profile.avatar.tooLarge');
    expect(profileApi.updateProfile).not.toHaveBeenCalled();
  });
});
