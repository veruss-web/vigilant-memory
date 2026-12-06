/**
 * Pure logic of the catalog page (Kategori): summary numbers, per-category statistics, the filtered / sorted menu list,
 * margin, stock-change planning and the wording of stock history. No React, no Supabase (unit-tested in tests/catalog.test.mjs).
 *
 * One definition of "menipis" / "habis" for the whole app: ./inventory (LOW_STOCK, levelOf).
 */
import { levelOf } from './inventory';
import type { Level } from './inventory';
import type { Category, Product } from './types';

/** The database has no unit column for stock; every menu is counted in the same unit the app has always used. */
export const STOCK_UNIT = 'unit';
export const NO_CATEGORY = '__none__';
export const PAGE_SIZE = 40;

export type CatalogTab = 'categories' | 'menu' | 'stock';
/** 'available' = active and in stock (what the "Menu tersedia" number counts). */
export type StatusFilter = 'all' | 'available' | Level | 'inactive';
export type MenuSort = 'name' | 'stock-low' | 'stock-high' | 'price-high' | 'price-low' | 'margin' | 'new';
export type CategorySort = 'count' | 'name' | 'new';

/** Everything the user has set on the catalog page. Dashboard keeps it, so it survives tab switches and a detour to the product form. */
export type CatalogView = {
  tab: CatalogTab;
  search: string;
  category: string; // 'all' | category id | NO_CATEGORY
  status: StatusFilter;
  sort: MenuSort;
  categorySort: CategorySort;
};
export const DEFAULT_VIEW: CatalogView = { tab: 'categories', search: '', category: 'all', status: 'all', sort: 'name', categorySort: 'count' };

type Stocked = Pick<Product, 'stock'>;
export const unitsOf = (p: Stocked) => Math.max(0, Math.floor(Number(p.stock) || 0));
export const priceOf = (p: Pick<Product, 'price'>) => Math.max(0, Number(p.price) || 0);
/** Cost price, or null when it was never set (0 is the database default). */
export const costOf = (p: Pick<Product, 'cost'>): number | null => {
  const c = Number(p.cost);
  return Number.isFinite(c) && c > 0 ? c : null;
};

export type Margin = { amount: number; pct: number };
/** Profit per unit; null when there is no cost price (a margin computed against 0 would be a lie). */
export function marginOf(price: number, cost: number | null): Margin | null {
  if (cost === null || !(price > 0)) return null;
  return { amount: price - cost, pct: ((price - cost) / price) * 100 };
}

export const knownCategoryIds = (categories: Category[]) => new Set(categories.map((c) => c.id));
/** The category a product is filed under; a product whose category no longer exists counts as "Tanpa kategori". */
export const categoryKeyOf = (p: Pick<Product, 'category_id'>, known: Set<string>) => (p.category_id && known.has(p.category_id) ? p.category_id : NO_CATEGORY);

export type CatalogSummary = {
  categories: number; menus: number; active: number; inactive: number;
  /** Active and in stock: what the cashier can really sell. */
  available: number;
  good: number; low: number; out: number;
  units: number; stockValue: number; costValue: number; costKnown: number;
};

export function catalogSummary(products: Product[], categories: Category[]): CatalogSummary {
  const s: CatalogSummary = { categories: categories.length, menus: products.length, active: 0, inactive: 0, available: 0, good: 0, low: 0, out: 0, units: 0, stockValue: 0, costValue: 0, costKnown: 0 };
  for (const p of products) {
    const units = unitsOf(p);
    s[levelOf(units)] += 1;
    if (p.is_active) { s.active += 1; if (units > 0) s.available += 1; } else s.inactive += 1;
    s.units += units;
    s.stockValue += units * priceOf(p);
    const cost = costOf(p);
    if (cost !== null) { s.costValue += units * cost; s.costKnown += 1; }
  }
  return s;
}

export type CategoryStat = { category: Category; items: Product[]; count: number; active: number; units: number; value: number; low: number; out: number };

export function categoryStats(products: Product[], categories: Category[]): { rows: CategoryStat[]; loose: Product[] } {
  const known = knownCategoryIds(categories);
  const loose = products.filter((p) => categoryKeyOf(p, known) === NO_CATEGORY);
  const rows = categories.map((category) => {
    const items = products.filter((p) => p.category_id === category.id);
    return {
      category, items, count: items.length,
      active: items.filter((p) => p.is_active).length,
      units: items.reduce((a, p) => a + unitsOf(p), 0),
      value: items.reduce((a, p) => a + unitsOf(p) * priceOf(p), 0),
      low: items.filter((p) => levelOf(unitsOf(p)) === 'low').length,
      out: items.filter((p) => levelOf(unitsOf(p)) === 'out').length,
    };
  });
  return { rows, loose };
}

export function sortCategories(rows: CategoryStat[], sort: CategorySort): CategoryStat[] {
  const byName = (a: CategoryStat, b: CategoryStat) => a.category.name.localeCompare(b.category.name, 'id');
  return [...rows].sort((a, b) =>
    sort === 'name' ? byName(a, b)
    : sort === 'new' ? String(b.category.created_at || '').localeCompare(String(a.category.created_at || '')) || byName(a, b)
    : b.count - a.count || byName(a, b));
}

export const matchesText = (p: Product, q: string) => {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [p.name, p.description || '', p.categories?.name || '', String(unitsOf(p)), String(priceOf(p))].join(' ').toLowerCase().includes(needle);
};

export const matchesStatus = (p: Product, status: StatusFilter) =>
  status === 'all' ? true : status === 'inactive' ? !p.is_active : status === 'available' ? p.is_active && unitsOf(p) > 0 : levelOf(unitsOf(p)) === status;

/** The "Semua Menu" list: text + category + status filters, then the chosen order (ties always by name). */
export function filterMenu(products: Product[], view: Pick<CatalogView, 'search' | 'category' | 'status' | 'sort'>, known: Set<string>): Product[] {
  const list = products.filter((p) =>
    matchesText(p, view.search) && matchesStatus(p, view.status)
    && (view.category === 'all' || categoryKeyOf(p, known) === view.category));
  const name = (a: Product, b: Product) => a.name.localeCompare(b.name, 'id');
  const marginPct = (p: Product) => marginOf(priceOf(p), costOf(p))?.pct ?? -Infinity; // menus without a cost price sort last
  return list.sort((a, b) => {
    switch (view.sort) {
      case 'stock-low': return unitsOf(a) - unitsOf(b) || name(a, b);
      case 'stock-high': return unitsOf(b) - unitsOf(a) || name(a, b);
      case 'price-high': return priceOf(b) - priceOf(a) || name(a, b);
      case 'price-low': return priceOf(a) - priceOf(b) || name(a, b);
      case 'margin': return marginPct(b) - marginPct(a) || name(a, b);
      case 'new': return String(b.created_at || '').localeCompare(String(a.created_at || '')) || name(a, b);
      default: return name(a, b);
    }
  });
}

/* ---------------------------------------------------------------- stock changes */

export type StockMode = 'add' | 'remove' | 'set';
export type StockPlan = { ok: true; current: number; next: number; delta: number } | { ok: false; error: string };
export const MAX_STOCK = 1_000_000;

/** Turns what the user typed into a safe change: whole numbers only, never below 0, never a no-op. */
export function planStockChange(current: number, mode: StockMode, amount: unknown): StockPlan {
  const now = Math.max(0, Math.floor(Number(current) || 0));
  const raw = String(amount ?? '').trim();
  if (!/^\d+$/.test(raw)) return { ok: false, error: mode === 'set' ? 'Isi jumlah stok yang baru (angka bulat).' : 'Isi jumlah dengan angka bulat, mis. 10.' };
  const n = Number(raw);
  if (n > MAX_STOCK) return { ok: false, error: `Jumlah terlalu besar (maksimal ${MAX_STOCK.toLocaleString('id-ID')}).` };
  if (mode !== 'set' && n === 0) return { ok: false, error: 'Jumlah harus lebih dari 0.' };
  if (mode === 'remove' && n > now) return { ok: false, error: `Pengurangan melebihi stok saat ini (${now}). Stok tidak boleh negatif.` };
  const next = mode === 'add' ? now + n : mode === 'remove' ? now - n : n;
  if (next > MAX_STOCK) return { ok: false, error: `Stok akhir terlalu besar (maksimal ${MAX_STOCK.toLocaleString('id-ID')}).` };
  if (next === now) return { ok: false, error: 'Stok baru sama dengan stok saat ini.' };
  return { ok: true, current: now, next, delta: next - now };
}

export const STOCK_REASONS: Record<StockMode, string[]> = {
  add: ['Restock / barang masuk', 'Koreksi stok opname', 'Lainnya'],
  remove: ['Rusak / terbuang', 'Dipakai internal', 'Koreksi stok opname', 'Lainnya'],
  set: ['Stok opname', 'Koreksi data', 'Lainnya'],
};

const MANUAL = 'manual adjustment';
/** Value written to stock_movements.reason. It keeps the old "manual adjustment" prefix, so older readers still classify it. */
export function movementReason(label: string, note: string): string {
  const clean = (t: string) => t.replace(/\s+/g, ' ').trim();
  const tail = [clean(label), clean(note)].filter(Boolean).join(' - ').slice(0, 120);
  return tail ? `${MANUAL}: ${tail}` : MANUAL;
}

export type MovementSource = 'manual' | 'kasir' | 'sale' | 'other';
export type MovementInfo = { label: string; source: MovementSource; detail: string };
/** How a stock_movements.reason is shown to people. Unknown values are shown as they are (never hidden). */
export function describeMovement(reason: string): MovementInfo {
  const r = String(reason || '').trim();
  if (r === 'cart reservation') return { label: 'Masuk pesanan kasir', source: 'kasir', detail: '' };
  if (r === 'cart release') return { label: 'Dikembalikan dari pesanan', source: 'kasir', detail: '' };
  if (r === 'sale') return { label: 'Penjualan', source: 'sale', detail: '' };
  if (r.toLowerCase().startsWith(MANUAL)) return { label: 'Penyesuaian manual', source: 'manual', detail: r.slice(MANUAL.length).replace(/^[:\s-]+/, '') };
  return { label: r ? r.charAt(0).toUpperCase() + r.slice(1) : 'Perubahan stok', source: 'other', detail: '' };
}

export type MovementFilter = 'all' | 'manual' | 'kasir';
export const movementMatches = (reason: string, filter: MovementFilter) => {
  if (filter === 'all') return true;
  const { source } = describeMovement(reason);
  return filter === 'kasir' ? source === 'kasir' || source === 'sale' : source === 'manual';
};

/** Rows of the stock list that deserve attention first: low or out, lowest first. */
export const attentionIds = (products: Product[], limit = 6) =>
  products.filter((p) => levelOf(unitsOf(p)) !== 'good').sort((a, b) => unitsOf(a) - unitsOf(b) || a.name.localeCompare(b.name, 'id')).slice(0, limit).map((p) => p.id);

/** Why a menu cannot be taken out of the cashier right now (it is in the open order), or ''. */
export const deactivationBlock = (cartProductIds: string[], productId: string, name: string) =>
  cartProductIds.includes(productId) ? `${name} sedang ada di pesanan Kasir. Selesaikan atau kosongkan pesanan dulu, baru nonaktifkan menu ini.` : '';
