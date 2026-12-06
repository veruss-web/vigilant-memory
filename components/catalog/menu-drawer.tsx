'use client';

/** Menu detail: identity, price / cost / margin, stock, availability, quick actions and the stock history of the menu.
 *  A right-hand drawer on desktop and a bottom sheet on phones (same component, see catalog.css). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, History, Pencil, RefreshCw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { LevelChip, Switch, Thumb, dateOnly, stamp } from '@/components/catalog/parts';
import { Overlay } from '@/components/catalog/overlay';
import { STOCK_UNIT, costOf, describeMovement, marginOf, movementMatches, priceOf, unitsOf } from '@/lib/catalog';
import type { MovementFilter } from '@/lib/catalog';
import { digitsOnly, groupDigits, money } from '@/lib/format';
import { levelOf } from '@/lib/inventory';
import { ensureFreshSession, friendlySupabaseError, runWithAuthRetry, supabase } from '@/lib/supabase';
import type { Product, StockMovement } from '@/lib/types';

const HISTORY_LIMIT = 60;
type DrawerTab = 'detail' | 'history';

export function MenuDrawer({ product, initialTab = 'detail', historyVersion, stockBusy, onClose, onEdit, onDelete, onAdjust, onSetActive, onSetCost }: {
  product: Product; initialTab?: DrawerTab; historyVersion: number; stockBusy: boolean;
  onClose: () => void; onEdit: (p: Product) => void; onDelete: (p: Product) => void; onAdjust: (p: Product) => void;
  onSetActive: (id: string, active: boolean) => Promise<boolean>; onSetCost: (id: string, cost: number) => Promise<void>;
}) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const units = unitsOf(product);
  const price = priceOf(product);
  const cost = costOf(product);
  const margin = marginOf(price, cost);
  const level = levelOf(units);

  /* ---- availability ---- */
  const [toggling, setToggling] = useState(false);
  const toggle = async (next: boolean) => { setToggling(true); await onSetActive(product.id, next); setToggling(false); };

  /* ---- cost price ---- */
  const [editingCost, setEditingCost] = useState(false);
  const [costText, setCostText] = useState('');
  const [costError, setCostError] = useState('');
  const [savingCost, setSavingCost] = useState(false);
  const startCost = () => { setCostText(cost ? String(cost) : ''); setCostError(''); setEditingCost(true); };
  const saveCost = async () => {
    const value = costText === '' ? 0 : Number(costText);
    if (value > price && price > 0 && !window.confirm(`Harga modal (${money(value)}) lebih tinggi dari harga jual (${money(price)}). Menu akan rugi. Tetap simpan?`)) return;
    setSavingCost(true); setCostError('');
    try { await onSetCost(product.id, value); setEditingCost(false); }
    catch (err) { setCostError(friendlySupabaseError(err)); }
    finally { setSavingCost(false); }
  };

  /* ---- stock history ---- */
  const [rows, setRows] = useState<StockMovement[] | null>(null);
  const [failed, setFailed] = useState('');
  const [filter, setFilter] = useState<MovementFilter>('all');
  const request = useRef(0);
  const loadHistory = useCallback(async () => {
    const mine = ++request.current;
    setFailed('');
    try {
      const session = await ensureFreshSession();
      if (!session) throw new Error('Sesi login sudah berakhir. Silakan login kembali.');
      const res = await runWithAuthRetry(() => supabase.from('stock_movements').select('id,product_id,quantity_delta,reason,order_id,created_at').eq('product_id', product.id).eq('owner_id', session.user.id).order('created_at', { ascending: false }).limit(HISTORY_LIMIT));
      if (res.error) throw res.error;
      if (mine === request.current) setRows((res.data || []) as StockMovement[]);
    } catch (err) {
      if (mine === request.current) { setFailed(friendlySupabaseError(err)); setRows((r) => r ?? []); }
    }
  }, [product.id]);
  // Reload when the tab opens, after a saved adjustment, and whenever the stock number itself changes (a sale in Kasir) while the tab is open.
  useEffect(() => { if (tab === 'history') void loadHistory(); }, [tab, loadHistory, historyVersion, product.stock]);
  const visible = useMemo(() => (rows || []).filter((r) => movementMatches(r.reason, filter)), [rows, filter]);

  return <Overlay variant="drawer" label={`Detail menu ${product.name}`} onClose={onClose}>
    <div className="cg-drawer-hero">
      {product.image_url ? <img src={product.image_url} alt={product.name} /> : <Thumb product={product} size="lg" />}
      <button type="button" className="cg-icon-btn cg-close" aria-label="Tutup detail" onClick={onClose}><X size={18} /></button>
    </div>

    <div className="cg-drawer-scroll">
      <div className="cg-drawer-id">
        <div className="cg-chips">
          {product.categories ? <span className="cg-chip cg-cat"><i style={{ background: product.categories.color }} aria-hidden="true" />{product.categories.name}</span> : <span className="cg-chip cg-cat muted">Tanpa kategori</span>}
          <LevelChip level={level} />{!product.is_active && <span className="cg-chip cg-off">Nonaktif</span>}
        </div>
        <h3>{product.name}</h3>
        {product.description && <p>{product.description}</p>}
      </div>

      <div className="cg-seg cg-seg-fill cg-drawer-tabs" role="tablist" aria-label="Bagian detail menu">
        <button type="button" role="tab" id="cg-dt-detail" aria-selected={tab === 'detail'} aria-controls="cg-dp-detail" className={tab === 'detail' ? 'on' : ''} onClick={() => setTab('detail')}>Detail</button>
        <button type="button" role="tab" id="cg-dt-history" aria-selected={tab === 'history'} aria-controls="cg-dp-history" className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}><History size={14} />Riwayat stok</button>
      </div>

      {tab === 'detail' && <div id="cg-dp-detail" role="tabpanel" aria-labelledby="cg-dt-detail" className="cg-drawer-panel">
        <dl className="cg-figures">
          <div><dt>Harga jual</dt><dd>{money(price)}</dd></div>
          <div><dt>Harga modal</dt><dd>{cost !== null ? money(cost) : <span className="cg-dim">Belum diisi</span>}</dd></div>
          <div className={margin ? (margin.amount < 0 ? 'cg-neg' : 'cg-pos') : ''}><dt>Margin per {STOCK_UNIT}</dt><dd>{margin ? <>{money(margin.amount)} <small>({margin.pct.toFixed(margin.pct % 1 ? 1 : 0)}%)</small></> : <span className="cg-dim">–</span>}</dd></div>
          <div><dt>Stok</dt><dd>{units} <small>{STOCK_UNIT}</small></dd></div>
          <div><dt>Nilai stok (harga jual)</dt><dd>{money(units * price)}</dd></div>
          <div><dt>Ditambahkan</dt><dd className="cg-small">{dateOnly(product.created_at)}</dd></div>
        </dl>

        <section className="cg-cost" aria-label="Harga modal">
          {editingCost
            ? <div className="cg-cost-edit">
              <label className="cg-field"><span>Harga modal per {STOCK_UNIT} <em>(Rp)</em></span>
                <input inputMode="numeric" autoFocus autoComplete="off" placeholder="0" value={groupDigits(costText)} aria-invalid={Boolean(costError)}
                  onChange={(e) => { setCostText(digitsOnly(e.target.value, 9)); setCostError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saveCost(); } if (e.key === 'Escape') { e.stopPropagation(); setEditingCost(false); } }} /></label>
              {costError && <p className="cg-hint bad" role="alert">{costError}</p>}
              <div className="cg-cost-actions"><button type="button" className="cg-btn ghost sm" onClick={() => setEditingCost(false)} disabled={savingCost}>Batal</button><button type="button" className="cg-btn solid sm" onClick={saveCost} disabled={savingCost}>{savingCost ? 'Menyimpan…' : 'Simpan modal'}</button></div>
            </div>
            : <div className="cg-cost-row"><p>{cost !== null ? 'Margin dihitung dari harga modal.' : 'Isi harga modal agar margin dan keuntungan tampil.'}</p><button type="button" className="cg-btn ghost sm" onClick={startCost}>{cost !== null ? 'Ubah modal' : 'Isi modal'}</button></div>}
        </section>

        <div className="cg-avail">
          <div><b>Tersedia di Kasir</b><small>{product.is_active ? 'Menu tampil dan bisa dipesan.' : 'Menu disembunyikan dari Kasir.'}</small></div>
          <Switch checked={product.is_active} onChange={toggle} busy={toggling} label={product.is_active ? 'Sembunyikan dari Kasir' : 'Tampilkan di Kasir'} />
        </div>
      </div>}

      {tab === 'history' && <div id="cg-dp-history" role="tabpanel" aria-labelledby="cg-dt-history" className="cg-drawer-panel">
        <div className="cg-history-bar">
          <div className="cg-seg" role="radiogroup" aria-label="Jenis perubahan">
            {([['all', 'Semua'], ['manual', 'Penyesuaian'], ['kasir', 'Kasir']] as [MovementFilter, string][]).map(([key, label]) => <button type="button" key={key} role="radio" aria-checked={filter === key} className={filter === key ? 'on' : ''} onClick={() => setFilter(key)}>{label}</button>)}
          </div>
          <button type="button" className="cg-icon-btn" aria-label="Muat ulang riwayat" onClick={() => void loadHistory()}><RefreshCw size={15} /></button>
        </div>
        {failed && <p className="cg-hint bad" role="alert">Riwayat gagal dimuat: {failed}</p>}
        {rows === null ? <ul className="cg-history" aria-busy="true" aria-label="Memuat riwayat">{[0, 1, 2, 3].map((i) => <li key={i} className="cg-skel" />)}</ul>
          : visible.length === 0 ? <p className="cg-history-empty">{rows.length === 0 ? 'Belum ada perubahan stok untuk menu ini.' : 'Tidak ada perubahan pada filter ini.'}</p>
          : <ul className="cg-history">{visible.map((r) => {
            const info = describeMovement(r.reason);
            const delta = Number(r.quantity_delta) || 0;
            return <li key={r.id} className={delta < 0 ? 'cg-neg' : 'cg-pos'}>
              <span className="cg-history-ico" aria-hidden="true">{delta < 0 ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}</span>
              <div><b>{info.label}</b>{info.detail && <small>{info.detail}</small>}<small>{stamp(r.created_at)}</small></div>
              <strong aria-label={`${delta < 0 ? 'berkurang' : 'bertambah'} ${Math.abs(delta)}`}>{delta > 0 ? '+' : '−'}{Math.abs(delta)}</strong>
            </li>;
          })}</ul>}
        {rows && rows.length >= HISTORY_LIMIT && <p className="cg-hint">Menampilkan {HISTORY_LIMIT} perubahan terbaru.</p>}
      </div>}
    </div>

    <footer className="cg-drawer-foot">
      <button type="button" className="cg-btn solid" onClick={() => onAdjust(product)} disabled={stockBusy}><SlidersHorizontal size={16} />Sesuaikan stok</button>
      <button type="button" className="cg-btn ghost" onClick={() => onEdit(product)}><Pencil size={16} />Edit menu</button>
      <button type="button" className="cg-icon-btn cg-danger" aria-label={`Hapus ${product.name}`} title="Hapus menu" onClick={() => onDelete(product)}><Trash2 size={17} /></button>
    </footer>
  </Overlay>;
}
