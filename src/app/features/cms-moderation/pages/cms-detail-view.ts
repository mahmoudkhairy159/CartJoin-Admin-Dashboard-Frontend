import { DetailTabDescriptor } from '@shared/components/detail-tabs/detail-tabs.component';
import { TranslationMap } from '@shared/utils/translations';

/** One per-locale tab, paired with the locale it renders. */
export interface CmsLocaleTab extends DetailTabDescriptor {
  locale: string;
}

/**
 * The Overview tab every CMS detail screen opens on, as required by the
 * repo's relationship-navigation rules.
 */
export const CMS_OVERVIEW_TAB: DetailTabDescriptor = {
  id: 'overview',
  labelKey: 'relationships.overview',
  icon: 'ri-information-line',
};

/**
 * The locales a CMS detail screen can render a tab for.
 *
 * These are the locales the platform actually ships — `Modules/Cms/lang/en` and
 * `/ar`, matching `public/i18n/{en,ar}.json` — and each has a statically
 * declared `ng-template appDetailTabContent` on the three detail screens.
 * They are declared statically rather than generated in an `@for` because
 * `app-detail-tabs` resolves its panels through a **content query**
 * (`contentChildren(DetailTabContentDirective)`), and a template declared
 * inside a control-flow block is not reliably visible to one. Adding a third
 * platform locale therefore means adding one template per detail screen — a
 * cheap, explicit change, recorded in the feature doc rather than hidden behind
 * a tab that would silently render empty.
 */
export const CMS_SUPPORTED_LOCALES: readonly string[] = ['en', 'ar'];

/**
 * Builds one tab per locale that the resource's `translations` bundle actually
 * carries.
 *
 * Driven by the payload's own keys rather than by a fixed pair, because the
 * bundle is exactly `$translatedAttributes` × whatever rows exist
 * (`getTranslationsArray()`): a tenant that authored only an Arabic version
 * must not be given an empty English tab. Locales outside
 * {@link CMS_SUPPORTED_LOCALES} are skipped for the reason given there.
 *
 * The tabs exist at all because the top-level `title`/`content`/`name` fields
 * are **current-request-locale** values resolved by astrotomic: a moderator
 * running the UI in English would otherwise never see the Arabic body they were
 * asked to review.
 *
 * `en` is pinned first and `ar` second so tab order is stable across records.
 */
export function cmsLocaleTabs<TFields extends object>(
  translations: TranslationMap<TFields> | null | undefined,
): readonly CmsLocaleTab[] {
  return Object.keys(translations ?? {})
    .filter((locale) => CMS_SUPPORTED_LOCALES.includes(locale))
    .sort(byPreferredLocale)
    .map((locale) => ({
      id: `locale-${locale}`,
      labelKey: `cms.locales.${locale}`,
      icon: 'ri-translate-2',
      locale,
    }));
}

/** `rtl` for the RTL scripts the platform can carry; `ar` is the one it ships. */
export function localeDirection(locale: string): 'ltr' | 'rtl' {
  const base = (locale || '').toLowerCase().split(/[-_]/)[0] ?? '';
  return RTL_LANGUAGES.has(base) ? 'rtl' : 'ltr';
}

const LOCALE_ORDER: readonly string[] = ['en', 'ar'];
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);

function byPreferredLocale(left: string, right: string): number {
  const leftRank = LOCALE_ORDER.indexOf(left);
  const rightRank = LOCALE_ORDER.indexOf(right);

  if (leftRank === -1 && rightRank === -1) {
    return 0;
  }
  if (leftRank === -1) {
    return 1;
  }
  if (rightRank === -1) {
    return -1;
  }
  return leftRank - rightRank;
}
