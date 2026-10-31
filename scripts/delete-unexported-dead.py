"""Second-phase deletion: declarations that became fully unused after the
unexport pass (eslint no-unused-vars list). One exact-match edit per site."""
import io

edits = [
    ("src/app/core/api/job-registry.service.ts",
     "\ntype JobRegistryKind = 'export' | 'import' | 'report-export';\n", "\n"),
    ("src/app/core/uploads/presigned-upload.types.ts",
     "\ntype PresignedUploadMimeType = (typeof PRESIGNED_UPLOAD_MIME_TYPES)[number];\n", "\n"),
    ("src/app/domain/models/gift-card.model.ts",
     "\ntype GiftCardDifferenceCode = (typeof GIFT_CARD_DIFFERENCE_CODES)[number];\n", "\n"),
    ("src/app/domain/models/user.model.ts",
     "\n/** Compact picker option from `GET /users/list-dropdown`. */\ninterface UserOption {\n  id: number;\n  name: string;\n  image_url: string | null;\n}\n", "\n"),
    ("src/app/features/admins/pages/admin-list/admin-list-view.ts",
     "\nfunction adminBlockedLabels(i18n: I18nService): AdminStatusLabels {\n  return {\n    0: i18n.instant('admins.status.notBlocked'),\n    1: i18n.instant('admins.status.blocked'),\n  };\n}\n", "\n"),
    ("src/app/features/categories/category-tree.utils.ts",
     "\nfunction categoryTreeDepth(nodes: readonly TreeNodeLike[]): number {\n  let max = 0;\n  for (const node of nodes) {\n    max = Math.max(max, 1 + categoryTreeDepth(node.children ?? []));\n  }\n  return max;\n}\n", "\n"),
    ("src/app/features/core/models/tag.models.ts",
     "\nfunction tagSearchValue(value: unknown): string | undefined {\n  return stringQueryValue(value);\n}\n", "\n"),
    ("src/app/features/currencies/services/currency-query.util.ts",
     "\nfunction currencyBaseParams(query: BaseListQuery): Record<string, QueryParamValue> {\n  return {\n    page: query.page,\n    per_page: query.per_page,\n    search: query.search,\n    ...currencySortParams(query.sort),\n  };\n}\n", "\n"),
    ("src/app/features/dashboard/models/dashboard-widget.model.ts",
     "\ntype DashboardWidgetData = DashboardWidgetDataByKey[DashboardWidgetKey];\n", "\n"),
    ("src/app/features/faqs/models/faq-filters.model.ts",
     "\ninterface FaqDropdownQuery {\n  search?: string;\n  per_page?: number;\n  tenantId?: number;\n  isActive?: 0 | 1;\n}\n", "\n"),
    ("src/app/features/notifications/notification-display.util.ts",
     "\n/** Narrowing guards for the two hand-written unions. */\nfunction isNotificationChannel(value: unknown): value is NotificationChannel {\n  return (NOTIFICATION_CHANNELS as readonly unknown[]).includes(value);\n}\n\nfunction isNotificationStatus(value: unknown): value is NotificationStatus {\n  return (NOTIFICATION_STATUSES as readonly unknown[]).includes(value);\n}\n", "\n"),
    ("src/app/features/products/pages/product-list-view.ts",
     "\nfunction productWeightUnitOptions(i18n: I18nService): readonly FilterOption[] {\n  return [\n    { label: i18n.instant('products.weightUnit.g'), value: 1 },\n    { label: i18n.instant('products.weightUnit.kg'), value: 2 },\n    { label: i18n.instant('products.weightUnit.lb'), value: 3 },\n  ];\n}\n", "\n"),
    ("src/app/features/products/pages/product-list-view.ts",
     "\n/** Weight-unit options for the form select. */\nfunction weightUnitValues(): readonly WeightUnit[] {\n  return [WeightUnit.G, WeightUnit.KG, WeightUnit.LB];\n}\n", "\n"),
    ("src/app/shared/utils/morph-actor.ts",
     "\n/** The FQCN for a kind, for a filter param or a write payload. */\nfunction morphActorClass(kind: MorphActorKind): MorphActorClass {\n  return MORPH_ACTOR_CLASSES[kind];\n}\n", "\n"),
    ("src/app/shared/utils/morph-actor.ts",
     "\n/**\n * Every actor kind here has an implemented, independently guarded detail\n * route, so the kind key doubles as the `EntityType` for `app-entity-link`.\n */\nfunction morphActorEntityType(kind: MorphActorKind | null): EntityType | null {\n  return kind;\n}", ""),
    ("src/app/shared/validators/admin-auth.validators.ts",
     "  SpreadsheetImportValidationError,\n", ""),
    ("src/app/shared/validators/admin-auth.validators.ts",
     "\nfunction fcmTokenValidators() {\n  return [Validators.required];\n}\n", "\n"),
    ("src/app/shared/validators/tenant.validators.ts",
     "  SpreadsheetImportValidationError,\n", ""),
]

for path, old, new in edits:
    with io.open(path, encoding="utf-8") as f:
        text = f.read()
    count = text.count(old)
    assert count == 1, (path, count, old[:60])
    with io.open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text.replace(old, new))
    print("edited", path)
