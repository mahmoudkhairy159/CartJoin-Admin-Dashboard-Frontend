import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { TitleStrategy, provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { AuthService } from '@core/auth/auth.service';
import { GlobalErrorHandler } from '@core/errors/global-error-handler';
import { APP_LOCALE_ID } from '@core/i18n/app-locale';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatedTitleStrategy } from '@core/i18n/translated-title.strategy';
import { ThemeService } from '@core/preferences/theme.service';
import { authTokenInterceptor } from '@core/interceptors/auth-token.interceptor';
import { errorInterceptor } from '@core/interceptors/error.interceptor';
import { httpActivityInterceptor } from '@core/interceptors/http-activity.interceptor';
import { loadingInterceptor } from '@core/interceptors/loading.interceptor';
import { localeInterceptor } from '@core/interceptors/locale.interceptor';
import { tenantScopeInterceptor } from '@core/interceptors/tenant-scope.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideAnimationsAsync(),
    provideHttpClient(
      withInterceptors([
        authTokenInterceptor,
        localeInterceptor,
        // Query-param only (`?tenantId=`); the chain still never sends X-Tenant-ID.
        tenantScopeInterceptor,
        loadingInterceptor,
        // Lets a language switch wait for its refetch before un-dimming.
        httpActivityInterceptor,
        errorInterceptor,
      ]),
    ),
    provideTranslateService({
      fallbackLang: 'en',
      lang: 'en',
      loader: provideTranslateHttpLoader({
        prefix: '/i18n/',
        suffix: '.json',
      }),
    }),
    APP_LOCALE_ID,
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
    ),
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    provideAppInitializer(() => {
      // Constructed eagerly so <html lang/dir> reflects a stored Arabic
      // preference on the very first paint rather than whenever some component
      // happens to inject the service first.
      inject(I18nService);
      inject(ThemeService);
      return inject(AuthService).restore();
    }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
};
