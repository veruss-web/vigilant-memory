'use client';

/** The single write path for manual stock changes made from the catalog (quick ±, "Sesuaikan"). It is the old Inventory logic, kept as it was:
 *  compare-and-swap on products.stock (the write only happens while the stock still equals what the screen showed, so a cashier's reservation made in
 *  between is never overwritten), then one stock_movements row. POS keeps using adjust_product_stock for the cart; both act on the same column. */
import { useCallback, useRef, useState } from 'react';
import { movementReason } from '@/lib/catalog';
import { ensureFreshSession, friendlySupabaseError, runWithAuthRetry, supabase } from '@/lib/supabase';
import type { Product } from '@/lib/types';

export type AdjustHandlers = {
  onStockChange: (id: string, stock: number) => void;
  onError: (message: string) => void;
  onNotify: (message: string) => void;
  /** Called after a change was saved, so open stock histories refresh. */
  onAdjusted: (id: string) => void;
};

export function useStockAdjust(handlers: AdjustHandlers) {
  const [busy, setBusy] = useState<string | null>(null);
  const latest = useRef(handlers);
  latest.current = handlers;
  const lock = useRef(false);

  /** Resolves true when the change is saved. `label` / `note` end up in the history ("Penyesuaian manual: label - note"). */
  const adjust = useCallback(async (product: Product, next: number, label = '', note = ''): Promise<boolean> => {
    const { onStockChange, onError, onNotify, onAdjusted } = latest.current;
    const current = Math.max(0, Math.floor(Number(product.stock) || 0));
    const target = Math.floor(next);
    if (!Number.isFinite(target) || target < 0) { onError('Stok tidak boleh negatif.'); return false; }
    if (target === current) return true;
    if (lock.current) return false; // one write at a time: a double tap cannot apply twice
    lock.current = true;
    setBusy(product.id);
    try {
      const session = await ensureFreshSession();
      if (!session) throw new Error('Sesi login sudah berakhir. Silakan login kembali.');
      const uid = session.user.id;
      const res = await runWithAuthRetry(() => supabase.from('products').update({ stock: target }).eq('id', product.id).eq('owner_id', uid).eq('stock', current).select('stock'));
      if (res.error) throw res.error;
      if (!res.data?.length) {
        const fresh = await runWithAuthRetry(() => supabase.from('products').select('stock').eq('id', product.id).eq('owner_id', uid).maybeSingle());
        if (!fresh.error && fresh.data) onStockChange(product.id, Number(fresh.data.stock));
        throw new Error(`Stok ${product.name} baru saja berubah (mis. karena pesanan di Kasir). Angka sudah diperbarui, periksa lalu ulangi.`);
      }
      onStockChange(product.id, Number(res.data[0].stock));
      const log = await runWithAuthRetry(() => supabase.from('stock_movements').insert({ owner_id: uid, product_id: product.id, quantity_delta: target - current, reason: movementReason(label, note) }));
      if (log.error) { console.warn(log.error); onNotify('Stok tersimpan, tetapi catatan riwayatnya gagal ditulis.'); }
      onAdjusted(product.id);
      return true;
    } catch (err) {
      onError(friendlySupabaseError(err));
      return false;
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }, []);

  return { busy, adjust };
}
