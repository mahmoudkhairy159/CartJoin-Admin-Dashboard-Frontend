import { I18nService } from '@core/i18n/i18n.service';
import { FilterDefinition } from '@shared/components/filter-bar/filter-bar.component';

export function colorFilters(i18n: I18nService): readonly FilterDefinition[] {
  return [
    {
      kind: 'text',
      key: 'title',
      label: i18n.instant('colors.filters.title'),
      placeholder: i18n.instant('colors.filters.titlePlaceholder'),
      dir: 'auto',
    },
    {
      kind: 'text',
      key: 'code',
      label: i18n.instant('colors.filters.code'),
      placeholder: i18n.instant('colors.filters.codePlaceholder'),
      dir: 'ltr',
    },
  ];
}
