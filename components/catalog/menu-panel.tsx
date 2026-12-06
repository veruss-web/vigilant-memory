'use client';

/** Tab "Semua Menu": every menu of every category as a table (desktop) or cards (phone), with the filters / sorting set in the toolbar.
 *  Rows open the detail drawer; the switch turns a menu on or off for the cashier. Long lists are shown 40 at a time. */
import { useEffect, useState } from 'react';
import { ChevronRight, Package, Pencil, Plus } from 'lucide-react';
import { EmptyState, LevelChip, Switch, Thumb } from '@/components/catalog/parts';
import { PAGE_SIZE, STOCK_UNIT, costOf, marginOf, priceOf, unitsOf } from '@/lib/catalog';
import { money } from '@/lib/format';
import { levelOf } from '@/lib/inventory';
import type { Product } from '@/lib/types';

export function MenuPanel({ items, total, resetKey, filtered, onOpen, onEdit, onSetActive, onAdd, onClear }: {
  items: Product[]; total: number; resetKey: string; filtered: boolean;
  onOpen: (p: Product) => void; onEdit: (p: Product) => void; onSetActive: (id: string, active: boolean) => Promise<boolean>;
  onAdd: () => void; onClear: () => void;
}) {
  const [pages, setPages] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => setPages(1), [resetKey]);

  if (!total) return <EmptyState icon={<Package size={22} />} title="Belum ada menu" text="Tambahkan menu pertama agar bisa dijual di Kasir." action={<button type="button" className="cg-btn solid" onClick={onAdd}><Plus size={16} />Tambah menu</button>} />;
  if (!items.length) return <EmptyState icon={<Package size={22} />} title="Tidak ada menu yang cocok" text="Ubah kata kunci atau filter untuk melihat menu lain." action={filtered ? <button type="button" className="cg-btn ghost" onClick={onClear}>Hapus semua filter</button> : undefined} />;

  const shown = items.slice(0, pages * PAGE_SIZE);
  const toggle = async (id: string, next: boolean) => { setBusy(id); await onSetActive(id, next); setBusy(null); };

  return <>
    <div className="cg-table" role="table" aria-label="Daftar menu" aria-rowcount={items.length + 1}>
      <div className="cg-tr cg-th" role="row" aria-hidden="true"><span>Menu</span><span>Harga jual</span><span>Modal</span><span>Margin</span><span>Stok</span><span>Tersedia</span><span /></div>
      <ul className="cg-tbody">
        {shown.map((p) => {
          const cost = costOf(p), margin = marginOf(priceOf(p), cost), units = unitsOf(p);
          return <li key={p.id} role="row" className={`cg-tr ${p.is_active ? '' : 'inactive'}`} onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) onOpen(p); }}>
            <div className="cg-c-menu" role="cell">
              <Thumb product={p} />
              <button type="button" className="cg-open" onClick={() => onOpen(p)} aria-label={`Buka detail ${p.name}`}>
                <b>{p.name}</b>
                <small>{p.categories?.name ? <><i style={{ background: p.categories.color }} aria-hidden="true" />{p.categories.name}</> : 'Tanpa kategori'}</small>
              </button>
            </div>
            <div className="cg-c cg-c-price" role="cell" data-label="Harga jual">{money(priceOf(p))}</div>
            <div className="cg-c cg-c-cost" role="cell" data-label="Modal">{cost !== null ? money(cost) : <span className="cg-dim">–</span>}</div>
            <div className={`cg-c cg-c-margin ${margin ? (margin.amount < 0 ? 'cg-neg' : 'cg-pos') : ''}`} role="cell" data-label="Margin">{margin ? <>{money(margin.amount)}<small>{margin.pct.toFixed(margin.pct % 1 ? 1 : 0)}%</small></> : <span className="cg-dim">–</span>}</div>
            <div className="cg-c cg-c-stock" role="cell" data-label="Stok"><b>{units}</b> <small>{STOCK_UNIT}</small><LevelChip level={levelOf(units)} /></div>
            <div className="cg-c cg-c-active" role="cell" data-label="Tersedia"><Switch checked={p.is_active} busy={busy === p.id} onChange={(n) => void toggle(p.id, n)} label={p.is_active ? `Sembunyikan ${p.name} dari Kasir` : `Tampilkan ${p.name} di Kasir`} /><span>{p.is_active ? 'Aktif' : 'Nonaktif'}</span></div>
            <div className="cg-c cg-c-act" role="cell">
              <button type="button" className="cg-icon-btn" aria-label={`Edit ${p.name}`} title="Edit menu" onClick={() => onEdit(p)}><Pencil size={15} /></button>
              <button type="button" className="cg-icon-btn" aria-label={`Detail ${p.name}`} title="Detail dan riwayat stok" onClick={() => onOpen(p)}><ChevronRight size={16} /></button>
            </div>
          </li>;
        })}
      </ul>
    </div>
    <div className="cg-more">
      <span>Menampilkan {shown.length} dari {items.length} menu{filtered && items.length !== total ? ` (total ${total})` : ''}</span>
      {shown.length < items.length && <button type="button" className="cg-btn ghost sm" onClick={() => setPages((n) => n + 1)}>Tampilkan {Math.min(PAGE_SIZE, items.length - shown.length)} lagi</button>}
    </div>
  </>;
}
