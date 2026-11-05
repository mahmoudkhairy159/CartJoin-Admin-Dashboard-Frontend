import { Pipe, PipeTransform } from '@angular/core';

/**
 * The shared "no value" treatment for plain table cells and fact rows:
 * `null`, `undefined` and `''` render as a muted-style dash instead of a
 * blank cell. `0` and `'0'` are real values and render as themselves.
 *
 * Replaces the per-component `emptyValue()` helper duplicated across the
 * codebase; screens whose fallback text differs (e.g. a translated "not
 * registered" string) pass it as the second argument.
 */
@Pipe({
  name: 'emptyValue',
  standalone: true,
  pure: true,
})
export class EmptyValuePipe implements PipeTransform {
  transform(value: string | number | null | undefined, fallback = '—'): string {
    return value === null || value === undefined || value === '' ? fallback : String(value);
  }
}
