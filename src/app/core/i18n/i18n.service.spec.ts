import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { DirectionService } from './direction.service';
import { I18nService } from './i18n.service';

describe('i18n and direction services', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TranslateService,
          useValue: {
            addLangs: vi.fn(),
            setFallbackLang: vi.fn(() => of({})),
            use: vi.fn(() => of({})),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });
  });

  it('derives RTL direction from Arabic language', () => {
    const i18n = TestBed.inject(I18nService);
    const direction = TestBed.inject(DirectionService);

    i18n.use('ar');

    expect(direction.direction()).toBe('rtl');
    expect(document.documentElement.dir).toBe('rtl');
  });
});
