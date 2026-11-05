import { SettlementLineType } from '@domain/enums/settlement-line-type';
import { Settlement } from '@domain/models/settlement.model';

export interface SettlementLineSummary {
  line_type: SettlementLineType;
  line_type_label: string;
  amount: string;
}

export interface SettlementDetail extends Settlement {
  lines_count: number;
  lines_summary: readonly SettlementLineSummary[];
}

export interface SettlementLine {
  id: number;
  settlement_id: number;
  currency_id: number;
  currency: { id: number; code: string; symbol: string | null } | null;
  source_type: string | null;
  source_id: number | null;
  source_label: string | null;
  amount: string;
  line_type: SettlementLineType;
  line_type_label: string;
  description: string | null;
  effective_at: string | null;
  created_at: string | null;
}

export interface SettlementLinesQuery {
  page?: number;
  per_page?: number;
  lineType?: SettlementLineType;
  search?: string;
}
