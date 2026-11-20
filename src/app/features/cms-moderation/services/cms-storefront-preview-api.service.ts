import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiClient } from '@core/api/api-client.service';
import { CrudApiService } from '@core/api/crud-api.service';
import { AppLanguage } from '@core/i18n/i18n.service';
import { ContentBlock, NavigationMenu } from '@domain/models/cms.model';

export type CmsPreviewKind = 'pages' | 'content-blocks' | 'navigation-menus';

export interface CmsPreviewContext {
  preview_url: string | null;
  preview_tenant_key: string;
}

interface PreviewPage {
  title: string | null;
  rendered_html: string | null;
  content: string | null;
  content_locale?: AppLanguage | null;
  blocks?: readonly object[];
  media?: readonly object[];
}

type PreviewBlock = ContentBlock & {
  format?: string;
  title?: string | null;
  body?: string | null;
  rendered_html?: string | null;
};

export interface CmsPreviewPayload {
  kind: CmsPreviewKind;
  locale: AppLanguage;
  title?: string | null;
  html?: string | null;
  content_locale?: AppLanguage | null;
  blocks?: readonly object[];
  media?: readonly object[];
  block?: object;
  menu?: object;
  location?: string | null;
}

@Injectable({ providedIn: 'root' })
export class CmsStorefrontPreviewApiService extends CrudApiService<CmsPreviewContext> {
  constructor() {
    super(inject(ApiClient), 'cms');
  }

  contextFor(kind: CmsPreviewKind, id: number): Observable<CmsPreviewContext | undefined> {
    return this.api.get<CmsPreviewContext>('cms/editor-preview', { params: { kind, id } });
  }

  content(
    kind: CmsPreviewKind,
    id: number,
    locale: AppLanguage,
  ): Observable<CmsPreviewPayload | undefined> {
    const options = { params: { locale } };
    if (kind === 'pages') {
      return this.api.get<PreviewPage>('cms/pages/' + id + '/preview', options).pipe(
        map(
          (page) =>
            page && {
              kind,
              locale,
              title: page.title,
              html: page.rendered_html ?? page.content,
              content_locale: page.content_locale,
              blocks: page.blocks ?? [],
              media: page.media ?? [],
            },
        ),
      );
    }

    if (kind === 'content-blocks') {
      return this.api.get<PreviewBlock>('cms/content-blocks/' + id, options).pipe(
        map(
          (block) =>
            block && {
              kind,
              locale,
              block: {
                id: block.id,
                key: block.key ?? String(block.id),
                format: block.format,
                type: block.type,
                content: block.content,
                title: block.title,
                body: block.body ?? block.content,
                rendered_html: block.rendered_html,
                image_url: block.image_url,
                image_alt: block.image_alt,
                cta_label: block.cta_label,
                link_url: block.link_url,
                products: block.products,
              },
            },
        ),
      );
    }

    return this.api.get<NavigationMenu>('cms/navigation-menus/' + id, options).pipe(
      map(
        (menu) =>
          menu && {
            kind,
            locale,
            location: menu.location === 'main-menu' ? 'header' : menu.location,
            menu: {
              id: menu.id,
              location: menu.location === 'main-menu' ? 'header' : menu.location,
              name: menu.name,
              items: menu.items ?? [],
            },
          },
      ),
    );
  }
}
