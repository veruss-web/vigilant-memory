/**
 * Stock this cashier has really taken from the shelf for the open order (Kasir).
 *
 * Why it exists: adding an item reserves stock in the database at once (adjust_product_stock), while the cart shows the item
 * immediately. Between the tap and the answer the cart is a *guess*. If the database then refuses the reservation, the tap is rolled
 * back - but a "Kosongkan" (or "−") issued in that window used to hand back a portion that was never taken, so the shelf ended up
 * with MORE stock than it owns. The ledger records only what the database has confirmed, and a release is clamped to it
 * when it actually runs (after every earlier call of that product has finished).
 *
 * It also serialises the calls of one product (the queue), and it lives in Dashboard, not in Kasir: the cart survives a page change, so the
 * record of what the cart holds - and the calls still on their way - must survive it too.
 * Pure TypeScript: no React, no Supabase (unit-tested in tests/reservation.test.mjs).
 */
export class StockLedger {
  private held = new Map<string, number>();
  private tails = new Map<string, Promise<unknown>>();

  /** Portions of `id` the database has confirmed as taken for the open order. */
  heldOf(id: string): number {
    return this.held.get(id) ?? 0;
  }

  /** Record a successful adjust_product_stock call. `delta` is negative for a reservation and positive for a release. */
  confirm(id: string, delta: number): void {
    const next = Math.max(0, this.heldOf(id) - delta);
    if (next === 0) this.held.delete(id);
    else this.held.set(id, next);
  }

  /** How much of `wanted` may really be handed back right now. */
  returnable(id: string, wanted: number): number {
    return Math.max(0, Math.min(Math.floor(wanted), this.heldOf(id)));
  }

  /** The order was paid or abandoned for good: the reservations became the sale. */
  reset(): void {
    this.held.clear();
  }

  /** Runs `job` after every earlier job of the same product has settled, so the database sees the calls in tap order. */
  enqueue<T>(id: string, job: () => Promise<T>): Promise<T> {
    const run = (this.tails.get(id) ?? Promise.resolve()).then(job, job);
    this.tails.set(id, run.then(() => undefined, () => undefined));
    return run;
  }
}

/** The one-line outcome of "Kosongkan" once every stock call has answered. */
export type ClearOutcome = { ok: boolean; message: string };

export function clearOutcome(total: number, failedNames: string[]): ClearOutcome {
  if (failedNames.length === 0) {
    return { ok: true, message: total === 1 ? 'Pesanan dikosongkan. Stok 1 menu sudah dikembalikan.' : `Pesanan dikosongkan. Stok ${total} menu sudah dikembalikan.` };
  }
  const list = failedNames.slice(0, 3).join(', ') + (failedNames.length > 3 ? ` dan ${failedNames.length - 3} lainnya` : '');
  return {
    ok: false,
    message: `${failedNames.length} dari ${total} menu belum terhapus karena stoknya gagal dikembalikan (${list}). Menu itu ditampilkan lagi di pesanan agar stok tetap cocok. Periksa koneksi lalu tekan Kosongkan lagi.`,
  };
}
