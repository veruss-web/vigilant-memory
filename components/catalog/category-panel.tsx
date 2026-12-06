'use client';

/** Tab "Kategori": one card per category with its real numbers (menus, stock, value, what needs attention), plus "Tanpa kategori" for menus
 *  that have none. "Lihat menu" jumps to Semua Menu already filtered to that category. */
import { ArrowRight, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { EmptyState, HealthBar } from '@/components/catalog/parts';
import { NO_CATEGORY, STOCK_UNIT, unitsOf } from '@/lib/catalog';
import type { CategoryStat } from '@/lib/catalog';
import { compactNumber, money } from '@/lib/format';
import { levelOf } from '@/lib/inventory';
import type { Category, Product } from '@/lib/types';

const MENU_PREVIEW = 3;

export function CategoryPanel({ rows, loose, total, searching, onOpen, onEdit, onDelete, onAdd }: {
  rows: CategoryStat[]; loose: Product[]; total: number; searching: boolean;
  onOpen: (categoryKey: string) => void; onEdit: (c: Category) => void; onDelete: (id: string) => void; onAdd: () => void;
}) {
  if (!total && !loose.length) return <EmptyState icon={<Tags size={22} />} title="Belum ada kategori" text="Kategori mengelompokkan menu agar kasir dan laporan lebih rapi." action={<button type="button" className="cg-btn solid" onClick={onAdd}><Plus size={16} />Tambah kategori</button>} />;
  if (!rows.length && !loose.length) return <EmptyState icon={<Tags size={22} />} title="Kategori tidak ditemukan" text="Coba kata kunci lain atau hapus pencarian." />;

  return <ul className="cg-cats">
    {rows.map(({ category, items, count, active, units, value, low, out }) => {
      const good = count - low - out;
      return <li key={category.id} className="cg-cat-card" style={{ '--cg-tint': category.color } as React.CSSProperties}>
        <div className="cg-cat-top">
          <span className="cg-cat-mark" aria-hidden="true"><Tags size={17} /></span>
          <div className="cg-cat-name"><h4 title={category.name}>{category.name}</h4><small>{count} menu · {active} aktif</small></div>
          <div className="cg-cat-tools">
            <button type="button" className="cg-icon-btn" aria-label={`Edit kategori ${category.name}`} title="Edit" onClick={() => onEdit(category)}><Pencil size={15} /></button>
            <button type="button" className="cg-icon-btn cg-danger" aria-label={`Hapus kategori ${category.name}`} title="Hapus" onClick={() => onDelete(category.id)}><Trash2 size={15} /></button>
          </div>
        </div>
        <dl className="cg-cat-stats">
          <div><dt>Stok</dt><dd>{compactNumber(units)} <small>{STOCK_UNIT}</small></dd></div>
          <div><dt>Nilai stok</dt><dd>{money(value)}</dd></div>
          <div className={low + out ? 'warn' : ''}><dt>Perlu perhatian</dt><dd>{low + out}<small>{out ? ` · ${out} habis` : low ? ' menipis' : ''}</small></dd></div>
        </dl>
        <HealthBar good={good} low={low} out={out} />
        <div className="cg-cat-foot">
          <p className="cg-cat-menus" title={items.map((p) => p.name).join(', ')}>{items.length ? items.slice(0, MENU_PREVIEW).map((p) => p.name).join(', ') + (items.length > MENU_PREVIEW ? ` +${items.length - MENU_PREVIEW}` : '') : 'Belum ada menu'}</p>
          <button type="button" className="cg-link" onClick={() => onOpen(category.id)} disabled={!count}>Lihat menu <ArrowRight size={14} /></button>
        </div>
      </li>;
    })}
    {loose.length > 0 && <li className="cg-cat-card loose">
      <div className="cg-cat-top">
        <span className="cg-cat-mark" aria-hidden="true"><Tags size={17} /></span>
        <div className="cg-cat-name"><h4>Tanpa kategori</h4><small>{loose.length} menu · {loose.filter((p) => p.is_active).length} aktif</small></div>
      </div>
      <dl className="cg-cat-stats">
        <div><dt>Stok</dt><dd>{compactNumber(loose.reduce((a, p) => a + unitsOf(p), 0))} <small>{STOCK_UNIT}</small></dd></div>
        <div className={loose.some((p) => levelOf(unitsOf(p)) !== 'good') ? 'warn' : ''}><dt>Perlu perhatian</dt><dd>{loose.filter((p) => levelOf(unitsOf(p)) !== 'good').length}</dd></div>
      </dl>
      <div className="cg-cat-foot">
        <p className="cg-cat-menus" title={loose.map((p) => p.name).join(', ')}>{loose.slice(0, MENU_PREVIEW).map((p) => p.name).join(', ')}{loose.length > MENU_PREVIEW ? ` +${loose.length - MENU_PREVIEW}` : ''}</p>
        <button type="button" className="cg-link" onClick={() => onOpen(NO_CATEGORY)}>Lihat menu <ArrowRight size={14} /></button>
      </div>
    </li>}
    {!searching && <li className="cg-cat-card add"><button type="button" onClick={onAdd}><span aria-hidden="true"><Plus size={18} /></span><b>Kategori baru</b><small>Kelompokkan menu agar kasir lebih cepat</small></button></li>}
  </ul>;
}
