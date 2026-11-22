import type { OperationsActorType } from '@domain/enums/operations-actor-type';
import type { ProductReviewAction } from '@domain/enums/product-review-action';
import type { ServiceCaseEventKind } from '@domain/enums/service-case-event-kind';
import type { ServiceCaseKind } from '@domain/enums/service-case-kind';
import { ServiceCaseKindValues } from '@domain/enums/service-case-kind';
import { ServiceCaseStatus, ServiceCaseStatusValues } from '@domain/enums/service-case-status';
import { RECONCILIATION_QUEUES, ReconciliationQueue } from './reconciliation.models';
import {
  FilterSpec,
  ListQuery,
  intEnumQueryValue,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

export interface CaseEvent {
  id: number;
  event_kind: ServiceCaseEventKind;
  actor_type: OperationsActorType;
  actor_id: number | null;
  actor_name: string | null;
  from_status: ServiceCaseStatus | null;
  to_status: ServiceCaseStatus;
  result_revision: number;
  message: string;
  changes: Record<string, { from: unknown; to: unknown }>;
  occurred_at: string;
}
export interface ServiceCase {
  id: number;
  kind: ServiceCaseKind;
  status: ServiceCaseStatus;
  revision: number;
  tenant_id: number;
  tenant_name: string;
  vendor_id: number;
  vendor_name: string;
  title: string;
  message: string;
  order_id: number | null;
  document_id: number | null;
  source_reference: string | null;
  owner_id: number | null;
  owner_name: string | null;
  owner_active: boolean;
  due_at: string | null;
  created_at: string;
  can_appeal: boolean;
  events?: CaseEvent[];
  history_before_id?: number | null;
}
export interface CaseCommand {
  idempotency_key: string;
  expected_revision: number;
  message: string;
}
export interface OperationsSummary {
  cases: {
    open: number;
    response_received: number;
    warning: number;
    resolved: number;
    dismissed: number;
    overdue: number;
  };
  pending_order_projections: number;
  generated_at: string;
}
export interface OperationsFilters {
  case_status: ServiceCaseStatus;
  kind: ServiceCaseKind;
  tenantId: number;
}
export const OPERATIONS_FILTER_SPEC: FilterSpec<OperationsFilters> = {
  case_status: intEnumQueryValue(ServiceCaseStatusValues),
  kind: intEnumQueryValue(ServiceCaseKindValues),
  tenantId: positiveIntegerQueryValue,
};
export type OperationsListQuery = ListQuery<OperationsFilters>;
export const OPERATIONS_QUEUE_KEYS = [
  'late-dispatch',
  'fulfillment-attention',
  'delivery-attention',
  'settlement-review',
  'return-refund-attention',
  'cod-reconciliation',
  'document-expiry',
  'required-evidence',
  'participation',
  'offers-under-review',
  'publication-corrections',
  'open-returns',
  'payout-exceptions',
  ...RECONCILIATION_QUEUES,
] as const;
export type QueueKey = (typeof OPERATIONS_QUEUE_KEYS)[number] | ReconciliationQueue;
export interface QueueItem {
  case_id?: string | null;
  state?: string | null;
  reason?: string | null;
  review_id?: number | null;
  review_action?: ProductReviewAction | null;
  review_revision?: number | null;
  reviewed_at?: string | null;
  queue_id: number;
  tenant_id: number;
  tenant_name: string;
  vendor_id: number | null;
  vendor_name: string | null;
  vendor_is_active?: boolean;
  source_id: number;
  reference?: string | null;
  status?: number;
  document_type?: number;
  policy_version?: number;
  due_at?: string | null;
  expires_on?: string | null;
  observed_at: string | null;
  amount?: string;
  currency_id?: number;
  currency_code?: string | null;
}
