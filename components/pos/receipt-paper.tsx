'use client';

/** The receipt paper itself (the markup that is previewed on screen and printed). Shared by the receipt sheet after a payment and the printer
 *  settings (preview + test print), so what is previewed is exactly what is printed. Styles: receiptCss() in lib/receipt.ts. */
import { money } from '@/lib/format';
import { paymentLabel } from '@/lib/payments';
import { receiptCss } from '@/lib/receipt';
import type { Paper } from '@/lib/receipt';
import { RECEIPT_STORE } from '@/lib/store';

export type PaperItem = { id: string; name: string; price: number | string; qty: number };
export type PaperReceipt = {
  id?: string; order_number?: string; payment_method: string; created_at: string; items: PaperItem[];
  subtotal?: number; total?: number; amount_paid?: number; change_due?: number;
};

export function ReceiptPaper({ receipt, paper, title = 'BUKTI PEMBAYARAN', status = 'BERHASIL' }: { receipt: PaperReceipt; paper: Paper; title?: string; status?: string }) {
  const orderNo = String(receipt.order_number || receipt.id || '');
  const items = receipt.items || [];
  return <>
    <style>{receiptCss(paper)}</style>
    <div className={`premium-receipt thermal-${paper}`}>
      <div className="receipt-store-header">
        <div className="receipt-store-brand">{RECEIPT_STORE.name}</div>
        <div className="receipt-store-address">{RECEIPT_STORE.address}</div>
        {RECEIPT_STORE.phone && <div className="receipt-store-contact">Tel. {RECEIPT_STORE.phone}</div>}
      </div>
      <div className="receipt-document-title">{title}</div>
      <div className="receipt-transaction-info">
        <div className="receipt-info-row"><span>No. Transaksi</span><b>#{orderNo}</b></div>
        <div className="receipt-info-row"><span>Tanggal</span><b>{new Date(receipt.created_at || Date.now()).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</b></div>
        <div className="receipt-info-row"><span>Pembayaran</span><b>{paymentLabel(receipt.payment_method)}</b></div>
      </div>
      <div className="receipt-items">
        <div className="receipt-items-head"><span>ITEM PESANAN</span><small>{items.reduce((sum, item) => sum + Number(item.qty || 0), 0)} item</small></div>
        <div className="receipt-item-list">{items.map((item, index) => <div className="receipt-item" key={`${item.id}-${index}`}><div className="receipt-item-info"><b>{item.name}</b><small>{item.qty} × {money(Number(item.price || 0))}</small></div><strong>{money(Number(item.price || 0) * Number(item.qty || 0))}</strong></div>)}</div>
      </div>
      <div className="receipt-totals">
        <div className="receipt-total-row"><span>Subtotal</span><b>{money(Number(receipt.subtotal ?? receipt.total ?? 0))}</b></div>
        <div className="receipt-total-row"><span>Dibayar</span><b>{money(Number(receipt.amount_paid ?? receipt.total ?? 0))}</b></div>
        <div className="receipt-total-row grand"><span>TOTAL</span><b>{money(Number(receipt.total || 0))}</b></div>
      </div>
      <div className="receipt-payment-detail">
        <div className="receipt-info-row"><span>Kembalian</span><b>{money(receipt.change_due || 0)}</b></div>
        <div className="receipt-info-row"><span>Status</span><b className="receipt-paid">{status}</b></div>
      </div>
      <div className="receipt-footer"><b>Terima kasih</b><span>{RECEIPT_STORE.footer}</span><small>Simpan struk ini sebagai bukti transaksi.</small></div>
    </div>
  </>;
}
