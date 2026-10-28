import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { FAQ_PERMISSIONS } from './faqs.permissions';

export const faqsRoutes: Routes = createCrudRoutes({
  namespace: 'faqs',
  permissions: FAQ_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/faq-list/faq-list.component').then((module) => module.FaqListComponent),
    form: () =>
      import('./pages/faq-form/faq-form.component').then((module) => module.FaqFormComponent),
    detail: () =>
      import('./pages/faq-detail/faq-detail.component').then((module) => module.FaqDetailComponent),
  },
});
