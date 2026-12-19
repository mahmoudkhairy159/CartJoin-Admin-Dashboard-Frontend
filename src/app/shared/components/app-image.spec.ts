import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppImageComponent, imageSrcset } from '@cartjoin/dashboard-core/image';

@Component({
  imports: [AppImageComponent],
  template: `
    <img
      appImage
      appImagePlaceholder
      [appImageFallback]="fallback"
      [appImageSources]="sources"
      appImageSizes="120px"
      src="initial.png"
      alt="Catalog item"
      (appImageFailed)="failures = failures + 1"
    />
    <picture>
      <source media="(max-width: 440px)" srcset="mobile.png" />
      <img
        appImage
        appImagePriority
        src="desktop.png"
        width="440"
        height="320"
        alt="New collection"
      />
    </picture>
  `,
})
class ImageHostComponent {
  readonly fallback = 'fallback.png';
  readonly sources = [
    { url: 'medium.webp', width: 640 },
    { url: 'thumb.webp', width: 160 },
  ];
  failures = 0;
}

describe('AppImageComponent', () => {
  it('keeps native attributes and art direction while distinguishing priority', () => {
    const fixture = TestBed.createComponent(ImageHostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const [thumbnail, hero] = [...host.querySelectorAll('img')];

    expect(thumbnail?.getAttribute('loading')).toBe('lazy');
    expect(thumbnail?.getAttribute('decoding')).toBe('async');
    expect(thumbnail?.getAttribute('srcset')).toBe('thumb.webp 160w, medium.webp 640w');
    expect(thumbnail?.getAttribute('sizes')).toBe('120px');
    expect(hero?.getAttribute('loading')).toBe('eager');
    expect(hero?.getAttribute('fetchpriority')).toBe('high');
    expect(hero?.getAttribute('width')).toBe('440');
    expect(hero?.getAttribute('height')).toBe('320');
    expect(hero?.alt).toBe('New collection');
    expect(host.querySelector('picture > source')?.getAttribute('srcset')).toBe('mobile.png');
  });

  it('uses the selected fallback once and clears the placeholder after a load', () => {
    const fixture = TestBed.createComponent(ImageHostComponent);
    fixture.detectChanges();
    const thumbnail = (fixture.nativeElement as HTMLElement).querySelector('img')!;

    expect(thumbnail.classList.contains('app-image-placeholder')).toBe(true);
    thumbnail.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(thumbnail.getAttribute('srcset')).toBeNull();
    expect(thumbnail.getAttribute('src')).toBe('initial.png');

    thumbnail.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(thumbnail.getAttribute('src')).toBe('fallback.png');

    thumbnail.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(thumbnail.classList.contains('app-image-placeholder')).toBe(false);
  });

  it('rejects invalid width candidates and emits one safe URL for each width', () => {
    expect(
      imageSrcset([
        { url: '/valid.webp', width: 120 },
        { url: '/duplicate.webp', width: 120 },
        { url: '/without-width.webp' },
        { url: 'https://assets.example/thumb.webp', width: 240 },
        { url: 'javascript:broken', width: 13 },
        { url: '/malformed.webp 30w', width: 30 },
      ]),
    ).toBe('/valid.webp 120w, https://assets.example/thumb.webp 240w');
    expect(imageSrcset(undefined)).toBeNull();
  });

  it('reports failure after variant, original, and custom fallback attempts', () => {
    const fixture = TestBed.createComponent(ImageHostComponent);
    fixture.detectChanges();
    const thumbnail = (fixture.nativeElement as HTMLElement).querySelector('img')!;

    thumbnail.dispatchEvent(new Event('error'));
    thumbnail.dispatchEvent(new Event('error'));
    expect(fixture.componentInstance.failures).toBe(0);

    thumbnail.dispatchEvent(new Event('error'));
    expect(fixture.componentInstance.failures).toBe(1);
  });
});
