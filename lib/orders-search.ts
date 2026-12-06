/**
 * Search text of a transaction, shared by the Riwayat Transaksi screen (pure functions, covered by tests).
 * The text is the same one the screen has always searched (number, id, status, payment method, customer, total and six spellings of the
 * date), but it is now built ONCE per order list instead of for every order on every render - 1000 orders x 6 date formats per keystroke.
 */
import type { Order } from '@/lib/types';
import { paymentLabel } from './payments';

export const orderSearchText = (o: Order): string => {
  const date = new Date(o.created_at);
  return [
    o.order_number, o.id, o.status, o.payment_method, paymentLabel(o.payment_method),
    o.customers?.name || '', o.customers?.phone || '', o.customers?.email || '',
    String(o.total), date.toLocaleString('id-ID'), date.toLocaleDateString('id-ID'),
    date.toISOString(), date.toISOString().slice(0, 10),
    date.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }),
    date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
  ].join(' ').toLowerCase();
};

export const buildOrderSearchIndex = (orders: Order[]): Map<string, string> => {
  const index = new Map<string, string>();
  for (const o of orders) {
    // An order with a broken date must not break the whole list (toISOString throws on an invalid date).
    try { index.set(o.id, orderSearchText(o)); } catch { index.set(o.id, [o.order_number, o.id, o.status, o.customers?.name || ''].join(' ').toLowerCase()); }
  }
  return index;
};

/** Items per order in one pass (the screen used to filter every item for every visible row). */
export const quantityByOrder = (items: { order_id: string; quantity: number }[]): Map<string, number> => {
  const totals = new Map<string, number>();
  for (const i of items) totals.set(i.order_id, (totals.get(i.order_id) || 0) + Number(i.quantity || 0));
  return totals;
};

/** What the status chip of a transaction says. Only `completed` is a successful payment. */
export const ORDER_STATUS_LABEL: Record<string, string> = { completed: 'Berhasil', pending: 'Menunggu', cancelled: 'Dibatalkan' };
export const orderStatusLabel = (status: string) => ORDER_STATUS_LABEL[status] || status;
