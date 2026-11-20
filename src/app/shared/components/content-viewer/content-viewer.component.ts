import { DOCUMENT } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import { ThemeService } from '@core/preferences/theme.service';
import {
  ChangeDetectionStrategy,
  Component,
  SecurityContext,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ContentBlockType } from '@domain/enums/content-block-type';

/** Which representation of the body the operator is looking at. */
export type ContentViewerMode = 'source' | 'rendered';

/**
 * Read-only viewer for **tenant-authored body content on a moderation surface**.
 *
 * This is not a generic rich-text renderer and it is emphatically **not an
 * editor** — the platform admin guard has no CMS write route
 * (`Modules/Cms/routes/admin-api.php:13-16`). The content it displays is, by
 * definition of the screen it appears on, *suspected of being policy-violating*,
 * possibly hostile, and authored by a **different tenant** than the operator
 * reading it. That drives every decision here:
 *
 * 1. **Rendered preview is the primary view.** A moderator's first question is
 *    "what does shoppers' page look like?", so the sandboxed frame renders by
 *    default. The raw `<pre>` source — Angular-escaped byte for byte — stays
 *    one click away for auditing the actual markup.
 * 2. **`[innerHTML]` is never used, with or without `DomSanitizer`.** §4.3 of
 *    the master plan lists "no `innerHTML` of server content" as one of the
 *    three mitigations for the token-in-`localStorage` exposure
 *    (`frontend-implementation-plan.md:386-388`). Nothing in this component
 *    binds `innerHTML`, and nothing string-interpolates content into a
 *    template.
 * 3. **The rendered preview is a fully sandboxed `<iframe srcdoc>`.** The
 *    `sandbox` attribute is present and **empty** — the tightest possible value.
 *    cms-moderation.md Constraint 7 suggests `sandbox="allow-same-origin"`, but
 *    nothing here ever reaches into the frame's document, so same-origin buys
 *    no capability while it *would* place the tenant's markup in the admin
 *    origin — one future `allow-scripts` away from reading the session. An
 *    empty sandbox gives the frame an opaque origin with scripts, forms,
 *    top-level navigation, popups and plugins all denied. Angular additionally
 *    sanitizes the tenant body as `SecurityContext.HTML`, so a `<script>` or
 *    an `onerror=` never reaches the frame in the first place: two independent
 *    barriers, neither relied on alone.
 * 4. **`type` chooses a renderer; it never gates escaping.** The column is
 *    tenant-set (`ContentBlockType.php:13-19`) and nothing guarantees a
 *    `TEXT` block is markup-free, so escaping is unconditional.
 *
 * `dir` follows **the locale of the translation being displayed**, not the app
 * locale — a moderator running the UI in English must be able to read an Arabic
 * body correctly — and the container is `unicode-bidi: isolate` so RTL content
 * cannot reorder the surrounding LTR chrome.
 */
@Component({
  selector: 'app-content-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <section class="content-viewer" [attr.data-testid]="testId() || null">
      <header class="content-viewer__toolbar">
        <h3 class="content-viewer__title">
          {{ title() | translate }}
          <bdi class="content-viewer__locale">{{ locale().toUpperCase() }}</bdi>
        </h3>
        @if (canPreview()) {
          <div
            class="content-viewer__modes"
            role="group"
            [attr.aria-label]="'contentViewer.modes.label' | translate"
          >
            <button
              type="button"
              class="content-viewer__mode"
              data-testid="content-viewer-rendered"
              [class.is-active]="mode() === 'rendered'"
              [attr.aria-pressed]="mode() === 'rendered'"
              (click)="setMode('rendered')"
            >
              <i class="ri-eye-line" aria-hidden="true"></i>
              <span>{{ 'contentViewer.modes.rendered' | translate }}</span>
            </button>
            <button
              type="button"
              class="content-viewer__mode"
              data-testid="content-viewer-source"
              [class.is-active]="mode() === 'source'"
              [attr.aria-pressed]="mode() === 'source'"
              (click)="setMode('source')"
            >
              <i class="ri-code-s-slash-line" aria-hidden="true"></i>
              <span>{{ 'contentViewer.modes.source' | translate }}</span>
            </button>
          </div>
        }
      </header>

      @if (isEmpty()) {
        <p class="content-viewer__empty mb-0" data-testid="content-viewer-empty">
          {{ 'contentViewer.empty' | translate }}
        </p>
      } @else if (activeMode() === 'rendered') {
        <!--
          The sandbox attribute is deliberately EMPTY (opaque origin; no scripts, forms,
          top-level navigation, popups or plugins) and static, because Angular
          forbids binding it. srcdoc is a property binding, so Angular
          sanitizes the tenant body before the fixed reading stylesheet is added.
        -->
        <iframe
          class="content-viewer__frame"
          data-testid="content-viewer-frame"
          sandbox
          referrerpolicy="no-referrer"
          loading="lazy"
          [title]="'contentViewer.modes.rendered' | translate"
          [srcdoc]="frameDocument()"
        ></iframe>
      } @else {
        <button type="button" class="content-viewer__copy" (click)="copySource()">
          {{ (copied() ? 'contentViewer.copied' : 'contentViewer.copy') | translate }}
        </button>
        <!--
          Plain interpolation inside <pre>. Angular escapes it; markup in the
          body becomes visible text, never DOM. The dir attribute follows the
          content's own locale, not the operator's UI language.
        -->
        <pre
          class="content-viewer__source"
          data-testid="content-viewer-source-body"
          [attr.dir]="dir()"
          [attr.lang]="locale() || null"
          >{{ content() }}</pre>
      }
      <p class="content-viewer__note">
        {{
          (canPreview()
            ? 'contentViewer.notes.sandbox'
            : type() === blockType.MARKDOWN
              ? 'contentViewer.notes.markdown'
              : 'contentViewer.notes.text'
          ) | translate
        }}
      </p>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-inline-size: 0;
    }
    .content-viewer {
      unicode-bidi: isolate;
      border: 1px solid var(--appBorderColor);
      border-radius: var(--cj-radius-md);
      background: var(--appSurfaceColor);
      overflow: hidden;
    }
    .content-viewer__toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      padding: 16px;
      border-block-end: 1px solid var(--appBorderColor);
    }
    .content-viewer__title {
      margin: 0;
      font: 500 16px/1.5 var(--fontFamily);
    }
    .content-viewer__locale {
      margin-inline-start: 8px;
      color: var(--appMutedTextColor);
      font: 400 12px var(--appFontMono);
    }
    .content-viewer__modes {
      display: inline-flex;
      padding: 2px;
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--cj-radius-sm);
      block-size: 36px;
      box-sizing: border-box;
    }
    .content-viewer__mode {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 0 12px;
      background: transparent;
      border: 0;
      border-radius: var(--cj-radius-xs);
      color: var(--appMutedTextColor);
      font: 400 13px var(--fontFamily);
      cursor: pointer;
    }
    .content-viewer__mode.is-active {
      background: var(--appRaisedSurfaceColor);
      color: var(--appHeadingColor);
    }
    button:focus-visible {
      outline: 2px solid var(--appFocusRingColor);
      outline-offset: 2px;
    }
    .content-viewer__source {
      margin: 0;
      padding: 24px;
      max-block-size: 70vh;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font: 400 13px/1.6 var(--appFontMono);
      color: var(--appTextColor);
      background: var(--appMutedSurfaceColor);
      border-radius: var(--cj-radius-md);
    }
    .content-viewer__frame {
      display: block;
      inline-size: 100%;
      block-size: 480px;
      max-block-size: 70vh;
      min-block-size: 160px;
      border: 0;
      background: var(--appSurfaceColor);
    }
    .content-viewer__note,
    .content-viewer__empty {
      margin: 0;
      padding: 12px 16px;
      font-size: var(--cj-text-sm);
      line-height: 1.5;
      color: var(--appMutedTextColor);
    }
    .content-viewer__copy {
      display: block;
      margin-block: 8px;
      margin-inline: auto 16px;
      padding: 8px 12px;
      border: 1px solid var(--appControlBorderColor);
      border-radius: var(--cj-radius-sm);
      background: transparent;
      color: var(--appTextColor);
      font: inherit;
      cursor: pointer;
    }
    :host-context([dir='rtl']) .content-viewer__copy {
      margin-inline-start: auto;
      margin-inline-end: 16px;
    }
  `,
})
export class ContentViewerComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);
  readonly title = input('contentViewer.title');
  readonly copied = signal(false);
  async copySource(): Promise<void> {
    try {
      const clipboard = this.document.defaultView?.navigator.clipboard;
      if (!clipboard) return;
      await clipboard.writeText(this.content() ?? '');
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }

  /** Exposed for the template's `@switch`; the enum is generated, never inlined. */
  readonly blockType = ContentBlockType;

  readonly content = input<string | null>(null);
  /**
   * Defaults to `HTML` because a CMS page body has no `type` column at all —
   * `BaseCmsPageResource.php:28` emits `content` as rich text unconditionally.
   */
  readonly type = input<ContentBlockType | null>(ContentBlockType.HTML);
  /** The locale of the *translation being displayed*, not the UI locale. */
  readonly locale = input<string>('en');
  readonly testId = input<string | null>(null);

  // Preview is the primary view: moderators read rendered content by default
  // and flip to Source only when they need the raw tenant-authored markup.
  private readonly requestedMode = signal<ContentViewerMode>('rendered');

  readonly mode = this.requestedMode.asReadonly();

  /** Only markup has a meaningful rendered form; text and markdown do not. */
  readonly canPreview = computed(
    () => this.type() === ContentBlockType.HTML || this.type() === null,
  );

  /** A preview toggle left on while the type changes must not strand the view. */
  readonly activeMode = computed<ContentViewerMode>(() =>
    this.canPreview() ? this.requestedMode() : 'source',
  );

  readonly isEmpty = computed(() => (this.content() ?? '').trim().length === 0);

  /**
   * `rtl` for Arabic and the other RTL scripts the platform can carry, derived
   * from the *content's* locale tag rather than the operator's UI language.
   */
  readonly dir = computed<'ltr' | 'rtl'>(() => {
    const base = (this.locale() || '').toLowerCase().split(/[-_]/)[0] ?? '';
    return RTL_LANGUAGES.has(base) ? 'rtl' : 'ltr';
  });

  /** Only sanitized tenant markup enters the themed, opaque-origin document. */
  readonly frameDocument = computed(() => {
    const dark = this.theme.state().appearance === 'dark';
    const styles = this.document.defaultView?.getComputedStyle(this.document.body);
    const color = (token: string, fallback: string): string => {
      const value = styles?.getPropertyValue(token).trim() ?? '';
      return /^(#[0-9a-f]{3,8}|rgba?\([0-9.,% /]+\))$/i.test(value) ? value : fallback;
    };
    const surface = color('--appSurfaceColor', dark ? '#141211' : '#fdfcfb');
    const text = color('--appTextColor', dark ? '#ded8d2' : '#46423d');
    const heading = color('--appHeadingColor', dark ? '#f9f7f4' : '#191715');
    const locale = /^[a-z0-9_-]+$/i.test(this.locale()) ? this.locale() : 'en';
    // Sanitize tenant markup FIRST. Only the fixed reading stylesheet and validated
    // theme/locale values are trusted; the iframe retains its opaque-origin sandbox.
    const body = this.sanitizer.sanitize(SecurityContext.HTML, this.content() ?? '') ?? '';
    return this.sanitizer
      .bypassSecurityTrustHtml(`<!doctype html><html lang="${locale}" dir="${this.dir()}"><head><meta charset="utf-8"><style>
      :root { color-scheme: ${dark ? 'dark' : 'light'}; --surface: ${surface}; --text: ${text}; --heading: ${heading}; }
      html { background: var(--surface); color: var(--text); }
      body { box-sizing: border-box; margin: 0 auto; padding: 24px; max-width: 72ch; font: 400 16px/1.6 'IBM Plex Sans', 'IBM Plex Sans Arabic', system-ui, sans-serif; overflow-wrap: break-word; }
      h1,h2,h3,h4,h5,h6 { color: var(--heading); font-weight: 500; line-height: 1.35; }
      a { color: inherit; text-decoration: underline; } img,video { max-width: 100%; height: auto; }
      pre { white-space: pre-wrap; } table { max-width: 100%; } * { box-sizing: border-box; }
    </style></head><body>${body}</body></html>`);
  });

  setMode(mode: ContentViewerMode): void {
    this.requestedMode.set(mode);
  }
}

/** ISO-639-1 codes whose scripts are right-to-left; `ar` is the one this platform ships. */
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur']);
