import { TranslationMap } from '@shared/utils/translations';
import { FilterSpec, ListQuery, stringQueryValue } from '@shared/utils/list-query';

export interface ColorTranslationFields {
  title: string | null;
}

export type ColorTranslations = TranslationMap<ColorTranslationFields>;

export interface ColorTranslationRow {
  id?: number;
  color_id?: number;
  locale: string;
  title: string | null;
}

export interface Color {
  id: number;
  code: string;
  title: string;
  translations: ColorTranslations | readonly ColorTranslationRow[];
}

export interface ColorPayload {
  code: string;
  en: { title: string };
  ar: { title: string };
}

export interface ColorFilters {
  title: string;
  code: string;
}

export type ColorListQuery = ListQuery<ColorFilters>;

export interface ColorDropdownQuery {
  title?: string;
  code?: string;
  per_page?: number;
}

export const COLOR_FILTER_SPEC: FilterSpec<ColorFilters> = {
  title: stringQueryValue,
  code: stringQueryValue,
};

export const HEX_COLOR_PATTERN = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
