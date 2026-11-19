import { Pagination } from '@core/models/paginated.model';

export interface CodException {
  id: number;
  tenant_id: number;
  binding_id: number;
  batch_id: number;
  statement_reference: string;
  booking_id: number | null;
  shipment_id: number | null;
  order_id: number | null;
  payment_id: number | null;
  tracking_number: string;
  currency: string;
  expected_amount: string | null;
  transfer_amount: string | null;
  variance_amount: string | null;
  reason: string;
  created_at: string;
}

export interface CodExceptionPage {
  items: CodException[];
  pagination: Pick<Pagination, 'current_page' | 'per_page' | 'total' | 'last_page'>;
}
