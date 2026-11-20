import { Paginated } from '@core/models/paginated.model';

export type GiftCardDeskKind = 'reconciliation' | 'security';
export type GiftCardDeskCommand =
  'assign' | 'recheck' | 'verify' | 'acknowledge' | 'investigate' | 'resolve' | 'dismiss';

export interface GiftCardCaseHistory {
  action: string;
  actor_id: number | null;
  actor_type: string | null;
  reason: string | null;
  created_at: string;
}

export interface GiftCardOperationCase {
  public_id: string;
  tenant_id: number;
  rule: string;
  status: string;
  severity: string;
  card_public_id: string | null;
  order_id: number | null;
  refund_id: number | null;
  currency_id: number | null;
  expected_amount: string | null;
  actual_amount: string | null;
  evidence: Record<string, unknown>;
  assignee_id: number | null;
  assignee_type: string | null;
  version: number;
  first_seen_at: string;
  last_seen_at: string;
  verified_at: string | null;
  resolved_at: string | null;
  can_manage?: boolean;
  history?: GiftCardCaseHistory[];
}

export interface GiftCardCloseCurrency {
  currency_id: number;
  opening: string;
  closing: string;
  net_movement: string;
  movements: Record<string, string>;
}

export interface GiftCardRunFinding {
  case_public_id: string;
  rule: string;
  expected_amount: string | null;
  actual_amount: string | null;
}

export interface GiftCardReconciliationRun {
  public_id: string;
  tenant_id: number;
  status: string;
  as_of: string;
  finding_count: number;
  cards_checked: number;
  started_at: string | null;
  finished_at: string | null;
  liability: { period_start?: string; period_end?: string; currencies?: GiftCardCloseCurrency[] };
  findings?: Paginated<GiftCardRunFinding>;
}

export interface GiftCardRunsPage {
  runs: Paginated<GiftCardReconciliationRun>;
  last_successful_run_at: string | null;
  can_manage: boolean;
}

export interface GiftCardMigrationStatus {
  raw_code_rows_pending_cleanup: number;
  quarantined_cards: number;
  checked_at: string;
}
