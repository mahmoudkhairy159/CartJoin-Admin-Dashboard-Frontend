import { TestBed } from '@angular/core/testing';
import { UserInfoComponent } from './user-info.component';

describe('UserInfoComponent', () => {
  it('isolates bilingual names and subtitles without changing their visible content', () => {
    const fixture = TestBed.createComponent(UserInfoComponent);
    fixture.componentRef.setInput('name', '???? Smith');
    fixture.componentRef.setInput('subtitle', 'layla@example.com');
    fixture.detectChanges();
    const values = fixture.nativeElement.querySelectorAll('bdi[dir="auto"]');
    expect(values.length).toBe(2);
    expect(values[0].textContent).toBe('???? Smith');
    expect(values[1].textContent).toBe('layla@example.com');
    expect(fixture.nativeElement.querySelector('.user-info__initials')).not.toBeNull();
  });

  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(UserInfoComponent);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('always renders the media slot first, before the text block', () => {
    for (const imageUrl of [null, 'avatar.png']) {
      const { el } = render({ name: 'Omar Salah', imageUrl });
      const row = el.querySelector('.app-media-cell')!;
      expect(row.firstElementChild?.classList.contains('app-media-cell__media')).toBe(true);
      expect(row.lastElementChild?.classList.contains('app-media-cell__text')).toBe(true);
      // The row inherits the document direction; only text is isolated.
      expect(row.hasAttribute('dir')).toBe(false);
    }
  });

  it('renders initials when there is no image', () => {
    const { el } = render({ name: 'Omar Salah', imageUrl: null });
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.user-info__initials')?.textContent?.trim()).toBe('OS');
  });

  it('renders a lazy, decorative image when one is supplied', () => {
    const { el } = render({ name: 'Omar Salah', imageUrl: 'avatar.png' });
    const img = el.querySelector('.app-media-cell__media img')!;
    expect(img.getAttribute('src')).toBe('avatar.png');
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
  });

  it('falls back to initials when the image fails to load, and retries a new URL', () => {
    const { fixture, el } = render({ name: 'Omar Salah', imageUrl: 'broken.png' });
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.user-info__initials')).not.toBeNull();
    fixture.componentRef.setInput('imageUrl', 'fresh.png');
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('fresh.png');
  });

  it('renders the catalog variant with a rounded slot and icon fallback', () => {
    const { fixture, el } = render({
      name: 'Running shoe',
      imageUrl: null,
      shape: 'rounded',
      size: 'sm',
      fallbackIcon: 'ri-shopping-bag-3-line',
    });
    const row = el.querySelector('.app-media-cell')!;
    expect(row.classList.contains('app-media-cell--rounded')).toBe(true);
    expect(row.classList.contains('app-media-cell--sm')).toBe(true);
    const icon = el.querySelector('.app-media-cell__media i')!;
    expect(icon.classList.contains('ri-shopping-bag-3-line')).toBe(true);
    expect(el.querySelector('.user-info__initials')).toBeNull();
    fixture.componentRef.setInput('imageUrl', 'shoe.png');
    fixture.detectChanges();
    expect(el.querySelector('.app-media-cell__media img')).not.toBeNull();
  });

  it('omits the subtitle row when there is no subtitle', () => {
    const { el } = render({ name: 'Omar Salah', subtitle: null });
    expect(el.querySelector('.app-media-cell__subtitle')).toBeNull();
  });
});
