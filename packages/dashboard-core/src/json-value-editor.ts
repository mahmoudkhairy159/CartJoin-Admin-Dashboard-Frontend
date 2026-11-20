import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  type OnChanges,
  type SimpleChanges,
  afterNextRender,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  type ControlValueAccessor,
  type ValidationErrors,
  type Validator,
} from '@angular/forms';
import { onDashboardLanguageChange } from './index.js';

export type JsonObject = { [key: string]: JsonValue };
export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
export type JsonEditorValue = JsonObject | JsonValue[] | null;

type ValueType = 'text' | 'number' | 'boolean' | 'null' | 'list' | 'object';
type CollectionType = 'list' | 'object';
type RowIssue = 'missingKey' | 'duplicateKey' | 'invalidNumber' | 'invalidChildren';
type RowIssues = Map<number, { key?: RowIssue; value?: RowIssue }>;

interface EditorRow {
  id: number;
  key: string;
  originalKey?: string;
  type: ValueType;
  raw: string;
  checked: boolean;
  children: EditorRow[];
  expanded: boolean;
}

const LABELS = {
  en: {
    group: 'Settings',
    key: 'Key',
    valueType: 'Value type',
    value: 'Value',
    addSetting: 'Add setting',
    addItem: 'Add item',
    remove: 'Remove row',
    empty: 'No settings yet',
    missingKey: 'Enter a key.',
    duplicateKey: 'This key is already in use.',
    invalidNumber: 'Enter a valid number.',
    invalidChildren: 'Check the values in this group.',
    invalidRoot: 'This field requires a settings object.',
    text: 'Text',
    number: 'Number',
    boolean: 'True/false',
    null: 'Null',
    list: 'List',
    object: 'Object',
    yes: 'True',
    no: 'False',
  },
  ar: {
    group: 'الإعدادات',
    key: 'المفتاح',
    valueType: 'نوع القيمة',
    value: 'القيمة',
    addSetting: 'إضافة إعداد',
    addItem: 'إضافة عنصر',
    remove: 'حذف الصف',
    empty: 'لا توجد إعدادات بعد',
    missingKey: 'أدخل مفتاحًا.',
    duplicateKey: 'هذا المفتاح مستخدم بالفعل.',
    invalidNumber: 'أدخل رقمًا صالحًا.',
    invalidChildren: 'تحقق من القيم في هذه المجموعة.',
    invalidRoot: 'يجب أن يحتوي هذا الحقل على كائن إعدادات.',
    text: 'نص',
    number: 'رقم',
    boolean: 'صح أو خطأ',
    null: 'قيمة خالية',
    list: 'قائمة',
    object: 'كائن',
    yes: 'صح',
    no: 'خطأ',
  },
} as const;

const NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
let nextRowId = 0;

@Component({
  selector: 'cj-json-value-editor',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => JsonValueEditorComponent),
      multi: true,
    },
    {
      provide: NG_VALIDATORS,
      useExisting: forwardRef(() => JsonValueEditorComponent),
      multi: true,
    },
  ],
  host: {
    role: 'group',
    '[attr.aria-label]': 'label() || copy().group',
  },
  templateUrl: './json-value-editor.html',
  styleUrl: './json-value-editor.css',
})
export class JsonValueEditorComponent implements ControlValueAccessor, OnChanges, Validator {
  readonly label = input('');
  readonly locale = input('');
  readonly allowArray = input(false);

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly documentLanguage = signal(this.document.documentElement.lang);
  protected readonly copy = computed(() =>
    (this.locale() || this.documentLanguage()).toLowerCase().startsWith('ar')
      ? LABELS.ar
      : LABELS.en,
  );
  protected readonly types: readonly ValueType[] = [
    'text',
    'number',
    'boolean',
    'null',
    'list',
    'object',
  ];

  protected rows: EditorRow[] = [];
  protected rootType: CollectionType = 'object';
  protected invalidRoot = false;
  protected disabled = false;
  protected issues: RowIssues = new Map();
  private lastValid: JsonEditorValue = null;
  private originallyAbsent = true;
  private onChange: (value: JsonEditorValue) => void = () => {};
  private onTouched: () => void = () => {};
  private onValidatorChange: () => void = () => {};

  constructor() {
    const unsubscribe = onDashboardLanguageChange(() =>
      this.documentLanguage.set(this.document.documentElement.lang),
    );
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  writeValue(value: JsonEditorValue | undefined): void {
    this.rootType = Array.isArray(value) ? 'list' : 'object';
    this.invalidRoot = value != null && typeof value !== 'object';
    this.rows = !value || this.invalidRoot ? [] : rowsFromCollection(value);
    this.issues = validateRows(this.rows, this.rootType);
    this.originallyAbsent = value == null;
    this.lastValid = value ?? null;
    this.changeDetector.markForCheck();
  }

  registerOnChange(callback: (value: JsonEditorValue) => void): void {
    this.onChange = callback;
  }

  registerOnTouched(callback: () => void): void {
    this.onTouched = callback;
  }

  registerOnValidatorChange(callback: () => void): void {
    this.onValidatorChange = callback;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['allowArray']) this.onValidatorChange();
  }

  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    this.changeDetector.markForCheck();
  }

  validate(): ValidationErrors | null {
    return this.issues.size || this.unsupportedRoot() ? { jsonSettings: true } : null;
  }

  protected unsupportedRoot(): boolean {
    return this.invalidRoot || (this.rootType === 'list' && !this.allowArray());
  }

  protected touch(): void {
    this.onTouched();
  }

  protected add(rows: EditorRow[], kind: CollectionType): void {
    const row = makeRow('', '');
    rows.push(row);
    this.publish();
    this.focus(kind === 'object' ? '#cj-json-key-' + row.id : '#cj-json-value-' + row.id);
  }

  protected remove(rows: EditorRow[], index: number, kind: CollectionType, add: HTMLElement): void {
    rows.splice(index, 1);
    this.publish();
    const next = rows[index] ?? rows[index - 1];
    const field = kind === 'object' ? 'key' : 'type';
    this.focus(next ? '#cj-json-' + field + '-' + next.id : null, add);
  }

  protected changeType(row: EditorRow, type: string): void {
    const chosen = this.types.find((choice) => choice === type);
    if (!chosen) return;
    const keepRaw = scalarText(row.type) && scalarText(chosen);
    row.type = chosen;
    row.raw = keepRaw ? row.raw : '';
    row.checked = false;
    row.children = [];
    row.expanded = chosen === 'object' || chosen === 'list';
    this.publish();
  }

  protected changeKey(row: EditorRow, key: string): void {
    row.key = key;
    this.publish();
  }

  protected changeValue(row: EditorRow, value: string): void {
    row.raw = value;
    this.publish();
  }

  protected changeBoolean(row: EditorRow, checked: boolean): void {
    row.checked = checked;
    this.publish();
  }

  private publish(): void {
    this.issues = validateRows(this.rows, this.rootType);
    if (!this.issues.size && !this.unsupportedRoot()) {
      this.lastValid =
        !this.rows.length && this.originallyAbsent
          ? null
          : collectionValue(this.rows, this.rootType);
    }
    this.onChange(this.lastValid);
  }

  private focus(selector: string | null, fallback?: HTMLElement): void {
    afterNextRender(
      () =>
        (selector
          ? this.host.nativeElement.querySelector<HTMLElement>(selector)
          : fallback
        )?.focus(),
      { injector: this.injector },
    );
  }
}

function scalarText(type: ValueType): boolean {
  return type === 'text' || type === 'number';
}

function rowsFromCollection(value: JsonObject | JsonValue[]): EditorRow[] {
  return Array.isArray(value)
    ? value.map((entry) => makeRow('', entry))
    : Object.entries(value).map(([key, entry]) => makeRow(key, entry, key));
}

function makeRow(key: string, value: JsonValue, originalKey?: string): EditorRow {
  const type = valueType(value);
  return {
    id: ++nextRowId,
    key,
    originalKey,
    type,
    raw: scalarText(type) ? String(value) : '',
    checked: value === true,
    children: value !== null && typeof value === 'object' ? rowsFromCollection(value) : [],
    expanded: false,
  };
}

function valueType(value: JsonValue): ValueType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'list';
  switch (typeof value) {
    case 'object':
      return 'object';
    case 'boolean':
      return 'boolean';
    case 'number':
      return 'number';
    default:
      return 'text';
  }
}

function validateRows(
  rows: EditorRow[],
  kind: CollectionType,
  issues: RowIssues = new Map(),
): RowIssues {
  const counts = new Map<string, number>();
  if (kind === 'object') {
    for (const row of rows) counts.set(row.key, (counts.get(row.key) ?? 0) + 1);
  }

  for (const row of rows) {
    const rowIssues: { key?: RowIssue; value?: RowIssue } = {};
    if (kind === 'object') {
      if (!row.key.trim() && row.key !== row.originalKey) rowIssues.key = 'missingKey';
      else if ((counts.get(row.key) ?? 0) > 1) rowIssues.key = 'duplicateKey';
    }
    if (
      row.type === 'number' &&
      (!NUMBER_PATTERN.test(row.raw.trim()) || !Number.isFinite(Number(row.raw)))
    ) {
      rowIssues.value = 'invalidNumber';
    }
    if (row.type === 'object' || row.type === 'list') {
      const before = issues.size;
      validateRows(row.children, row.type, issues);
      if (issues.size > before) rowIssues.value = 'invalidChildren';
    }
    if (rowIssues.key || rowIssues.value) issues.set(row.id, rowIssues);
  }

  return issues;
}

function collectionValue(rows: EditorRow[], kind: CollectionType): JsonObject | JsonValue[] {
  return kind === 'list'
    ? rows.map(rowValue)
    : Object.fromEntries(rows.map((row) => [row.key, rowValue(row)]));
}

function rowValue(row: EditorRow): JsonValue {
  switch (row.type) {
    case 'text':
      return row.raw;
    case 'number':
      return Number(row.raw);
    case 'boolean':
      return row.checked;
    case 'null':
      return null;
    case 'list':
    case 'object':
      return collectionValue(row.children, row.type);
  }
}
