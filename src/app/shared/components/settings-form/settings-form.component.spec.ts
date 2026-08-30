import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { SettingsFormComponent, SettingsFormEntry } from './settings-form.component';

describe('SettingsFormComponent', () => {
  let fixture: ComponentFixture<SettingsFormComponent>;
  let component: SettingsFormComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SettingsFormComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    });

    fixture = TestBed.createComponent(SettingsFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionLabels', { general: 'General' });
    fixture.componentRef.setInput('labels', { maintenance_mode: 'Maintenance mode' });
  });

  it('renders string boolean zero as off and emits a sparse dirty patch', () => {
    const saves: Record<string, unknown>[] = [];
    fixture.componentRef.setInput('entries', [
      entry('maintenance_mode', 'boolean', '0'),
      entry('title_en', 'string', 'CartJoin'),
      entry('logo', 'file', 'https://example.test/logo.png'),
    ]);
    component.save.subscribe((patch) => saves.push(patch));
    fixture.detectChanges();

    expect(component.form.get('maintenance_mode')?.value).toBe(false);

    const titleControl = component.form.get('title_en') as unknown as FormControl;
    titleControl.setValue('CartJoin Admin');
    titleControl.markAsDirty();
    (component.form.get('logo') as unknown as FormControl).setValue(
      'https://example.test/changed.png',
    );
    component.submit();

    expect(saves).toEqual([{ title_en: 'CartJoin Admin' }]);
  });

  it('disables every control when read-only', () => {
    fixture.componentRef.setInput('entries', [entry('maintenance_mode', 'boolean', 1)]);
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    expect(component.form.disabled).toBe(true);
  });

  it('renders backend-driven sections as tabs without changing sparse patch behavior', () => {
    const saves: Record<string, unknown>[] = [];
    fixture.componentRef.setInput('sectionLabels', {
      general: 'General',
      social_media: 'Social Media',
    });
    fixture.componentRef.setInput('entries', [
      entry('title_en', 'string', 'CartJoin'),
      { ...entry('facebook_link', 'string', ''), section: 'social_media' },
    ]);
    component.save.subscribe((patch) => saves.push(patch));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('General');
    expect(fixture.nativeElement.textContent).toContain('Social Media');

    const socialControl = component.form.get('facebook_link') as unknown as FormControl;
    socialControl.setValue('https://example.test/cartjoin');
    socialControl.markAsDirty();
    component.submit();

    expect(saves).toEqual([{ facebook_link: 'https://example.test/cartjoin' }]);
  });
});

function entry(
  key: string,
  type: SettingsFormEntry['type'],
  value: SettingsFormEntry['value'],
): SettingsFormEntry {
  return {
    key,
    type,
    value,
    validation: [],
    section: 'general',
    display_name: key,
  };
}
