'use client';

/** Tab "Persediaan": everything the old Inventory page did - stock health, what needs attention, stock of every menu, quick ± / +10,
 *  adjustments with a summary, history and stock value - inside the catalog. Rows keep their place while numbers change (useFrozenOrder). */
import { AlertTriangle, History, Minus, PackageX, Plus, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { EmptyState, HealthBar, LevelChip, Thumb } from '@/components/catalog/parts';
import { useFrozenOrder } from '@/components/catalog/use-frozen-ids';
import { STOCK_UNIT, attentionIds, costOf, unitsOf } from '@/lib/catalog';
import type { CatalogSummary } from '@/lib/catalog';
import { money } from '@/lib/format';
import { LOW_STOCK, levelOf } from '@/lib/inventory';
import type { Product } from '@/lib/types';

export function StockPanel({ all, items, summary, orderKey, busyId, filtered, onQuick, onAdjust, onHistory, onOpen, onClear }: {
  /** Every product (the attention list ignores the filters on purpose). */
  all: Product[]; items: Product[]; summary: CatalogSummary; orderKey: string; busyId: string | null; filtered: boolean;
  onQuick: (p: Product, delta: number) => void; onAdjust: (p: Product) => void; onHistory: (p: Product) => void; onOpen: (p: Product) => void; onClear: () => void;
}) {
  const { ordered, stale, refresh } = useFrozenOrder(items, orderKey);
  const byId = new Map(all.map((p) => [p.id, p]));
  const attention = attentionIds(all, 6).map((id) => byId.get(id)!);
  const unitsTotal = summary.units;

  return <div className="cg-stock">
    <section className="cg-stock-sum" aria-label="Ringkasan persediaan">
      <div className="cg-stock-health">
        <div className="cg-stock-health-head"><b>Kesehatan stok</b><small>{summary.menus} menu · {summary.menus ? Math.round((summary.good / summary.menus) * 100) : 0}% stok aman</small></div>
        <HealthBar good={summary.good} low={summary.low} out={summary.out} />
        <ul className="cg-legend"><li className="g"><i />Aman <b>{summary.good}</b></li><li className="l"><i />Menipis <b>{summary.low}</b></li><li className="o"><i />Habis <b>{summary.out}</b></li></ul>
      </div>
      <dl className="cg-stock-figs">
        <div><dt>Total stok</dt><dd>{unitsTotal.toLocaleString('id-ID')} <small>{STOCK_UNIT}</small></dd></div>
        <div><dt>Nilai persediaan</dt><dd>{money(summary.stockValue)}</dd><small>pada harga jual</small></div>
        <div><dt>Nilai modal</dt><dd>{summary.costKnown ? money(summary.costValue) : <span className="cg-dim">–</span>}</dd><small>{summary.costKnown ? `${summary.costKnown} dari ${summary.menus} menu punya modal` : 'isi modal di detail menu'}</small></div>
      </dl>
    </section>

    {attention.length > 0 && <section className="cg-attn" aria-label="Perlu perhatian">
      <h4><AlertTriangle size={15} />Perlu perhatian <small>menipis di bawah {LOW_STOCK} {STOCK_UNIT}</small></h4>
      <ul>{attention.map((p) => {
        const level = levelOf(unitsOf(p));
        return <li key={p.id} className={`cg-attn-card lv-${level}`}>
          <button type="button" className="cg-open" onClick={() => onOpen(p)} aria-label={`Buka detail ${p.name}`}><Thumb product={p} size="sm" /><span><b>{p.name}</b><small>{unitsOf(p)} {STOCK_UNIT} · {level === 'out' ? 'habis' : 'menipis'}</small></span></button>
          <button type="button" className="cg-btn ghost sm" disabled={busyId === p.id} onClick={() => onQuick(p, 10)}>+10</button>
        </li>;
      })}</ul>
    </section>}

    <section className="cg-stock-list" aria-label="Stok semua menu">
      <div className="cg-stock-list-head"><b>Stok semua menu</b>{stale && <button type="button" className="cg-link" onClick={refresh} title="Baris tidak dipindah saat stok diubah. Urutkan ulang sesuai stok terbaru."><RefreshCw size={13} />Perbarui urutan</button>}</div>
      {!all.length ? <EmptyState icon={<PackageX size={22} />} title="Belum ada menu" text="Tambahkan menu lebih dulu untuk mengelola stoknya." />
        : !ordered.length ? <EmptyState icon={<PackageX size={22} />} title="Tidak ada menu yang cocok" text="Ubah kata kunci atau filter." action={filtered ? <button type="button" className="cg-btn ghost" onClick={onClear}>Hapus semua filter</button> : undefined} />
        : <ul className="cg-srows">{ordered.slice(0, 200).map((p) => {
          const units = unitsOf(p), level = levelOf(units), busy = busyId === p.id;
          const cost = costOf(p);
          return <li key={p.id} className={`cg-srow lv-${level} ${p.is_active ? '' : 'inactive'}`}>
            <button type="button" className="cg-open cg-srow-id" onClick={() => onOpen(p)} aria-label={`Buka detail ${p.name}`}>
              <Thumb product={p} /><span><b>{p.name}</b><small>{p.categories?.name || 'Tanpa kategori'}{!p.is_active ? ' · nonaktif' : ''}</small></span>
            </button>
            <div className="cg-srow-level"><span className="cg-meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (units / 30) * 100)}%` }} /></span><LevelChip level={level} /></div>
            <div className="cg-srow-num"><b aria-label={`Stok ${units}`}>{units}</b><small>{STOCK_UNIT}{cost !== null ? ` · ${money(units * cost)}` : ''}</small></div>
            <div className="cg-srow-act">
              <div className="cg-stepper" role="group" aria-label={`Ubah stok ${p.name}`}>
                <button type="button" aria-label={`Kurangi 1 stok ${p.name}`} disabled={busy || units <= 0} onClick={() => onQuick(p, -1)}><Minus size={14} /></button>
                <button type="button" aria-label={`Tambah 1 stok ${p.name}`} disabled={busy} onClick={() => onQuick(p, 1)}><Plus size={14} /></button>
              </div>
              <button type="button" className="cg-btn ghost sm" disabled={busy} onClick={() => onQuick(p, 10)}>+10</button>
              <button type="button" className="cg-btn ghost sm" disabled={busy} onClick={() => onAdjust(p)}><SlidersHorizontal size={14} />Sesuaikan</button>
              <button type="button" className="cg-icon-btn" aria-label={`Riwayat stok ${p.name}`} title="Riwayat stok" onClick={() => onHistory(p)}><History size={15} /></button>
            </div>
          </li>;
        })}</ul>}
      {ordered.length > 200 && <p className="cg-hint">Menampilkan 200 menu pertama. Persempit dengan pencarian atau filter.</p>}
    </section>
  </div>;
}
