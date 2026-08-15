import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { throwError } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';
import { ApiError } from '@core/models/api-error.model';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: AuthService,
          useValue: { login: vi.fn(() => throwError(() => ({ statusCode: 401 }))) },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => '/dashboard' } } },
        },
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => () => key,
            instant: (key: string) => key,
            onTranslationRefresh: of(undefined),
          },
        },
      ],
    }).compileComponents();

    component = TestBed.createComponent(LoginComponent).componentInstance;
  });

  it('maps every documented refusal to a distinct message', () => {
    const presenter = component as unknown as { presentError(error: ApiError): void };

    presenter.presentError({ statusCode: 401, message: 'Invalid' });
    expect(component.formError()).toBe('auth.login.errors.invalid');

    presenter.presentError({ statusCode: 400, message: 'Blocked' });
    expect(component.formError()).toBe('auth.login.errors.blocked');

    presenter.presentError({ statusCode: 403, message: 'Inactive' });
    expect(component.formError()).toBe('auth.login.errors.inactive');

    presenter.presentError({ statusCode: 429, message: 'Too many', retryAfter: 3 });
    expect(component.formError()).toBe('auth.login.errors.throttled');
    expect(component.cooldownRemaining()).toBe(3);

    presenter.presentError({
      statusCode: 422,
      message: 'Invalid',
      errors: { identity: ['validation.required'] },
    });
    component.form.controls.identity.markAsTouched();
    expect(component.fieldError('identity')).toBe('validation.required');
  });

  it('shows attempt warning and permanent blocked copy', () => {
    const presenter = component as unknown as { presentError(error: ApiError): void };

    presenter.presentError({ statusCode: 401, message: 'Invalid' });
    expect(component.attemptWarning()).toBe(true);

    presenter.presentError({ statusCode: 400, message: 'Blocked' });
    expect(component.formError()).toContain('blocked');
  });
});
