import { Routes } from '@angular/router';

import { createCrudRoutes } from '@shared/utils/crud-routes';
import { FAQ_CATEGORY_PERMISSIONS } from './faq-categories.permissions';

export const faqCategoryRoutes: Routes = createCrudRoutes({
  namespace: 'faqCategories',
  permissions: FAQ_CATEGORY_PERMISSIONS,
  loaders: {
    list: () =>
      import('./pages/faq-category-list/faq-category-list.component').then(
        (module) => module.FaqCategoryListComponent,
      ),
    form: () =>
      import('./pages/faq-category-form/faq-category-form.component').then(
        (module) => module.FaqCategoryFormComponent,
      ),
    detail: () =>
      import('./pages/faq-category-detail/faq-category-detail.component').then(
        (module) => module.FaqCategoryDetailComponent,
      ),
  },
});
