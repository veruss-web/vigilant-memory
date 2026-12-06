'use client';

/** Kategori: the catalog hub. Three views of the same data - Kategori, Semua Menu and Persediaan (the former Inventory page) - sharing one search and one
 *  set of filters. The view state lives in Dashboard (`view`), so it survives switching tabs, opening the product form and leaving the page. */
import { useEffect, useMemo, useState } from 'react';
import { Layers, Package, Search, SlidersHorizontal, Tags, X } from 'lucide-react';
import { CategoryPanel } from '@/components/catalog/category-panel';
import { MenuDrawer } from '@/components/catalog/menu-drawer';
import { MenuPanel } from '@/components/catalog/menu-panel';
import { StockDialog } from '@/components/catalog/stock-dialog';
import { StockPanel } from '@/components/catalog/stock-panel';
import { useStockAdjust } from '@/components/catalog/use-stock-adjust';
import { NO_CATEGORY, STOCK_UNIT, catalogSummary, categoryStats, filterMenu, knownCategoryIds, sortCategories } from '@/lib/catalog';
import type { CatalogTab, CatalogView, CategorySort, MenuSort, StatusFilter, StockMode } from '@/lib/catalog';
import { LOW_STOCK } from '@/lib/inventory';
import type { Category, Product } from '@/lib/types';

const TABS: { key: CatalogTab; label: string; icon: typeof Tags }[] = [
  { key: 'categories', label: 'Kategori', icon: Tags },
  { key: 'menu', label: 'Semua Menu', icon: Package },
  { key: 'stock', label: 'Persediaan', icon: Layers },
];
const STATUS_OPTIONS: [StatusFilter, string][] = [['all', 'Semua status'], ['available', 'Tersedia (aktif & ada stok)'], ['low', 'Stok menipis'], ['out', 'Stok habis'], ['good', 'Stok aman'], ['inactive', 'Nonaktif']];
const MENU_SORTS: [MenuSort, string][] = [['name', 'Nama A–Z'], ['stock-low', 'Stok tersedikit'], ['stock-high', 'Stok terbanyak'], ['price-high', 'Harga tertinggi'], ['price-low', 'Harga terendah'], ['margin', 'Margin tertinggi'], ['new', 'Terbaru']];
const STOCK_SORTS: MenuSort[] = ['stock-low', 'stock-high', 'name'];
const CATEGORY_SORTS: [CategorySort, string][] = [['count', 'Terbanyak'], ['name', 'A–Z'], ['new', 'Terbaru']];
const PLACEHOLDER: Record<CatalogTab, string> = { categories: 'Cari kategori…', menu: 'Cari menu, kategori, atau harga…', stock: 'Cari menu untuk dicek stoknya…' };

export type CatalogProps = {
  products: Product[]; categories: Category[];
  /** Text typed in the top bar search (used when the page search is empty). */
  query: string;
  view: CatalogView; onViewChange: (view: CatalogView) => void;
  onAddCategory: () => void; onEditCategory: (c: Category) => void; onDeleteCategory: (id: string) => void;
  onAddProduct: () => void; onEditProduct: (p: Product) => void; onDeleteProduct: (id: string) => void;
  onStockChange: (id: string, stock: number) => void;
  onSetActive: (id: string, active: boolean) => Promise<boolean>; onSetCost: (id: string, cost: number) => Promise<void>;
  onNotify: (message: string) => void; onError: (message: string) => void;
};

export function Catalog(props: CatalogProps) {
  const { products, categories, query, view, onViewChange } = props;
  const patch = (next: Partial<CatalogView>) => onViewChange({ ...view, ...next });

  const known = useMemo(() => knownCategoryIds(categories), [categories]);
  const summary = useMemo(() => catalogSummary(products, categories), [products, categories]);
  const stats = useMemo(() => categoryStats(products, categories), [products, categories]);
  const search = view.search.trim() ? view.search : query;
  const stockSort: MenuSort = STOCK_SORTS.includes(view.sort) ? view.sort : 'stock-low';
  const filtered = view.category !== 'all' || view.status !== 'all' || search.trim() !== '';

  const categoryRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortCategories(stats.rows.filter((r) => !q || r.category.name.toLowerCase().includes(q)), view.categorySort);
  }, [stats.rows, search, view.categorySort]);
  const looseShown = !search.trim() || 'tanpa kategori'.includes(search.trim().toLowerCase()) ? stats.loose : [];
  const menuItems = useMemo(() => filterMenu(products, { search, category: view.category, status: view.status, sort: view.sort }, known), [products, search, view.category, view.status, view.sort, known]);
  const stockItems = useMemo(() => filterMenu(products, { search, category: view.category, status: view.status, sort: stockSort }, known), [products, search, view.category, view.status, stockSort, known]);

  /* ---- overlays ---- */
  const [detail, setDetail] = useState<{ id: string; tab: 'detail' | 'history' } | null>(null);
  const [adjusting, setAdjusting] = useState<{ id: string; mode: StockMode } | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const detailProduct = detail ? products.find((p) => p.id === detail.id) || null : null;
  const adjustingProduct = adjusting ? products.find((p) => p.id === adjusting.id) || null : null;
  useEffect(() => { if (detail && !detailProduct) setDetail(null); }, [detail, detailProduct]);
  useEffect(() => { if (adjusting && !adjustingProduct) setAdjusting(null); }, [adjusting, adjustingProduct]);

  const { busy, adjust } = useStockAdjust({ onStockChange: props.onStockChange, onError: props.onError, onNotify: props.onNotify, onAdjusted: () => setHistoryVersion((v) => v + 1) });
  const quick = (p: Product, delta: number) => { void adjust(p, Math.max(0, Math.floor(Number(p.stock) || 0)) + delta, delta > 0 ? 'Tambah cepat' : 'Kurangi cepat'); };

  /* ---- tabs ---- */
  const move = (key: CatalogTab) => { patch({ tab: key }); requestAnimationFrame(() => document.getElementById(`cg-tab-${key}`)?.focus()); };
  const onTabKey = (e: React.KeyboardEvent) => {
    const at = TABS.findIndex((t) => t.key === view.tab);
    const next = e.key === 'ArrowRight' ? (at + 1) % TABS.length : e.key === 'ArrowLeft' ? (at + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (next >= 0) { e.preventDefault(); move(TABS[next].key); }
  };
  const clearFilters = () => patch({ search: '', category: 'all', status: 'all' });
  const openCategory = (key: string) => patch({ tab: 'menu', category: key, status: 'all', search: '' });
  const alerts = summary.low + summary.out;

  const tiles: { label: string; value: number; note: string; tone?: 'warn' | 'bad'; go: Partial<CatalogView> }[] = [
    { label: 'Kategori', value: summary.categories, note: stats.loose.length ? `${stats.loose.length} menu tanpa kategori` : 'Semua menu terkelompok', go: { tab: 'categories' } },
    { label: 'Total menu', value: summary.menus, note: `${summary.active} aktif · ${summary.inactive} nonaktif`, go: { tab: 'menu', status: 'all', category: 'all', search: '' } },
    { label: 'Menu tersedia', value: summary.available, note: 'Aktif dan ada stok', go: { tab: 'menu', status: 'available', category: 'all', search: '' } },
    { label: 'Stok menipis', value: summary.low, note: `Di bawah ${LOW_STOCK} ${STOCK_UNIT}`, tone: summary.low ? 'warn' : undefined, go: { tab: 'stock', status: 'low', category: 'all', search: '' } },
    { label: 'Stok habis', value: summary.out, note: summary.out ? 'Perlu restock' : 'Tidak ada yang habis', tone: summary.out ? 'bad' : undefined, go: { tab: 'stock', status: 'out', category: 'all', search: '' } },
  ];

  const categoryOptions = <select aria-label="Filter kategori" value={view.category} onChange={(e) => patch({ category: e.target.value })}>
    <option value="all">Semua kategori</option>
    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    {stats.loose.length > 0 && <option value={NO_CATEGORY}>Tanpa kategori</option>}
  </select>;

  return <div className="cg-page">
    <p className="cg-meta">{summary.categories} kategori · {summary.menus} menu · {summary.active} aktif · {summary.units.toLocaleString('id-ID')} {STOCK_UNIT} stok{alerts ? <> · <b className="cg-alert-text">{alerts} perlu perhatian</b></> : null}</p>

    <section className="cg-stats" aria-label="Ringkasan katalog">
      {tiles.map((t) => <button type="button" key={t.label} className={`cg-stat ${t.tone || ''}`} onClick={() => patch(t.go)}>
        <span>{t.label}</span><b>{t.value.toLocaleString('id-ID')}</b><small>{t.note}</small>
      </button>)}
    </section>

    <div className="cg-tabs" role="tablist" aria-label="Bagian katalog" onKeyDown={onTabKey}>
      {TABS.map(({ key, label, icon: Icon }) => {
        const count = key === 'categories' ? summary.categories : key === 'menu' ? summary.menus : alerts;
        return <button type="button" key={key} role="tab" id={`cg-tab-${key}`} aria-selected={view.tab === key} aria-controls={`cg-panel-${key}`} tabIndex={view.tab === key ? 0 : -1} className={view.tab === key ? 'on' : ''} onClick={() => patch({ tab: key })}>
          <Icon size={15} /><span>{label}</span>{count > 0 && <em className={key === 'stock' ? 'warn' : ''} aria-label={key === 'stock' ? `${count} perlu perhatian` : `${count}`}>{count}</em>}
        </button>;
      })}
    </div>

    <div className="cg-toolbar">
      <label className="cg-search"><Search size={16} aria-hidden="true" /><input type="search" placeholder={PLACEHOLDER[view.tab]} aria-label="Cari" value={view.search} onChange={(e) => patch({ search: e.target.value })} />
        {view.search && <button type="button" aria-label="Hapus pencarian" onClick={() => patch({ search: '' })}><X size={14} /></button>}</label>
      {view.tab === 'categories'
        ? <div className="cg-seg" role="radiogroup" aria-label="Urutkan kategori">{CATEGORY_SORTS.map(([key, label]) => <button type="button" key={key} role="radio" aria-checked={view.categorySort === key} className={view.categorySort === key ? 'on' : ''} onClick={() => patch({ categorySort: key })}>{label}</button>)}</div>
        : <div className="cg-filters"><SlidersHorizontal size={15} aria-hidden="true" />
          {categoryOptions}
          <select aria-label="Filter status stok" value={view.status} onChange={(e) => patch({ status: e.target.value as StatusFilter })}>{STATUS_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select aria-label="Urutkan" value={view.tab === 'stock' ? stockSort : view.sort} onChange={(e) => patch({ sort: e.target.value as MenuSort })}>{MENU_SORTS.filter(([k]) => view.tab === 'menu' || STOCK_SORTS.includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {filtered && <button type="button" className="cg-link" onClick={clearFilters}>Reset</button>}
        </div>}
    </div>

    <div className="cg-panel" role="tabpanel" id={`cg-panel-${view.tab}`} aria-labelledby={`cg-tab-${view.tab}`}>
      {view.tab === 'categories' && <CategoryPanel rows={categoryRows} loose={looseShown} total={stats.rows.length} searching={search.trim() !== ''} onOpen={openCategory} onEdit={props.onEditCategory} onDelete={props.onDeleteCategory} onAdd={props.onAddCategory} />}
      {view.tab === 'menu' && <MenuPanel items={menuItems} total={products.length} resetKey={`${search}|${view.category}|${view.status}|${view.sort}`} filtered={filtered} onOpen={(p) => setDetail({ id: p.id, tab: 'detail' })} onEdit={props.onEditProduct} onSetActive={props.onSetActive} onAdd={props.onAddProduct} onClear={clearFilters} />}
      {view.tab === 'stock' && <StockPanel all={products} items={stockItems} summary={summary} orderKey={`${search}|${view.category}|${view.status}|${stockSort}`} busyId={busy} filtered={filtered} onQuick={quick}
        onAdjust={(p) => setAdjusting({ id: p.id, mode: 'add' })} onHistory={(p) => setDetail({ id: p.id, tab: 'history' })} onOpen={(p) => setDetail({ id: p.id, tab: 'detail' })} onClear={clearFilters} />}
    </div>

    {detailProduct && <MenuDrawer key={detailProduct.id} product={detailProduct} initialTab={detail?.tab} historyVersion={historyVersion} stockBusy={busy === detailProduct.id}
      onClose={() => setDetail(null)} onEdit={(p) => { setDetail(null); props.onEditProduct(p); }} onDelete={(p) => { setDetail(null); props.onDeleteProduct(p.id); }}
      onAdjust={(p) => setAdjusting({ id: p.id, mode: 'add' })} onSetActive={props.onSetActive} onSetCost={props.onSetCost} />}
    {adjustingProduct && <StockDialog key={adjustingProduct.id} product={adjustingProduct} initialMode={adjusting?.mode} busy={busy === adjustingProduct.id} onClose={() => setAdjusting(null)}
      onSubmit={async (next, reason, note) => { const ok = await adjust(adjustingProduct, next, reason, note); if (ok) props.onNotify(`Stok ${adjustingProduct.name} sekarang ${next} ${STOCK_UNIT}`); return ok; }} />}
  </div>;
}

