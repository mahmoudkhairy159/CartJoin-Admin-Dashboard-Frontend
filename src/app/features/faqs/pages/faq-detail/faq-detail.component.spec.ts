import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { FaqDetail } from '@domain/models/faq.model';
import { TENANT_PERMISSIONS } from '@features/tenants/tenants.permissions';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { FAQ_CATEGORY_PERMISSIONS } from '../../faq-categories.permissions';
import { FAQ_PERMISSIONS } from '../../faqs.permissions';
import { FaqsApiService } from '../../services/faqs-api.service';
import { FaqDetailComponent } from './faq-detail.component';

describe('FaqDetailComponent', () => {
  const locale = signal<'en' | 'ar'>('en');
  let record: FaqDetail;

  beforeEach(() => {
    locale.set('en');
    record = {
      id: 22,
      tenant_id: 1,
      tenant_name: 'Northstar Marketplace',
      faq_category_id: 3,
      faq_category: { id: 3, name: 'Gift cards' },
      question: 'Fallback question',
      answer: 'Fallback answer',
      sort_order: 2,
      is_active: 0,
      created_at: '2026-11-01T12:00:00Z',
      updated_at: '2026-11-10T12:00:00Z',
      translations: {
        en: { question: 'How do gift cards work?', answer: '<p>Use your balance at checkout.</p>' },
        ar: { question: 'Arabic question', answer: '<p>Arabic answer</p>' },
      },
    };
    TestBed.configureTestingModule({
      imports: [FaqDetailComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: I18nService,
          useValue: {
            language: locale,
            catalogueVersion: signal(0),
            instant: (key: string) => key,
          },
        },
        { provide: TenantLookup, useValue: { nameFor: () => undefined } },
        { provide: FaqsApiService, useValue: { preview: () => of(record) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: '22' })),
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id: '22' }) },
          },
        },
      ],
    });
    signInWith([FAQ_PERMISSIONS.show, FAQ_CATEGORY_PERMISSIONS.show, TENANT_PERMISSIONS.show]);
  });

  function render() {
    const fixture = TestBed.createComponent(FaqDetailComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('shows metadata and dates once, with the inactive storefront explanation', () => {
    const fixture = render();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h1')?.textContent).toContain('How do gift cards work?');
    expect(host.querySelectorAll('a[href="/faq-categories/3"]')).toHaveLength(1);
    expect(host.querySelectorAll('a[href="/tenants/1"]')).toHaveLength(1);
    expect(host.querySelectorAll('app-relative-date')).toHaveLength(2);
    expect(host.querySelector('app-summary-strip')).toBeNull();
    expect(host.textContent).toContain('faqs.detail.hidden');
    expect(host.querySelector('.app-detail-tabs--single')).not.toBeNull();
  });

  it.each(['en', 'ar'] as const)(
    'opens only the current %s locale and retains accessible toggling',
    (language) => {
      locale.set(language);
      const fixture = render();
      const host = fixture.nativeElement as HTMLElement;
      const selected = host.querySelector(`article[lang="${language}"]`)!;
      const other = host.querySelector(`article[lang="${language === 'en' ? 'ar' : 'en'}"]`)!;
      const button = selected.querySelector('button')!;
      const body = selected.querySelector<HTMLElement>('[role="region"]')!;
      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(other.querySelector('button')?.getAttribute('aria-expanded')).toBe('false');
      expect(button.getAttribute('aria-controls')).toBe(body.id);
      expect(body.getAttribute('aria-labelledby')).toBe(button.id);
      expect(selected.getAttribute('dir')).toBe(language === 'ar' ? 'rtl' : 'ltr');
      expect(host.querySelector('h1')?.textContent).toContain(
        language === 'ar' ? 'Arabic question' : 'How do gift cards work?',
      );
      button.click();
      fixture.detectChanges();
      expect(body.hidden).toBe(true);
      expect(button.textContent).toContain(
        language === 'ar' ? 'Arabic question' : 'How do gift cards work?',
      );
    },
  );

  it('sanitizes rich answers and omits the hidden-storefront hint for an active FAQ', () => {
    record = {
      ...record,
      is_active: 1,
      translations: {
        en: {
          question: 'Question',
          answer: '<p>Answer</p><script>alert(1)</script><img src="x" onerror="alert(1)">',
        },
      },
    };
    const host = render().nativeElement as HTMLElement;
    expect(host.querySelector('.faq-detail__visibility-hint')).toBeNull();
    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('[onerror]')).toBeNull();
    expect(host.querySelector('.faq-preview__answer p')?.textContent).toBe('Answer');
  });
});
