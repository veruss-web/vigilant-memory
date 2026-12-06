/**
 * How the navigation is shown, decided in one place (pure functions, covered by tests).
 *
 *   phone   (< 768 px)    bottom navigation + "Lainnya" sheet; no sidebar
 *   tablet  (768-1024 px) compact icon rail that expands as an overlay on demand (content keeps its width)
 *   desktop (>= 1025 px)  full sidebar, can be collapsed to the icon rail (remembered on this device)
 *
 * `data-nav` on the shell carries the result, so the CSS never has to guess the viewport on its own.
 */
import type { Page } from '@/lib/types';

export type NavViewport = 'phone' | 'tablet' | 'desktop';
/** full = labels + groups, rail = icons only, overlay = labels over the content (tablet), bottom = phone. */
export type NavMode = 'full' | 'rail' | 'overlay' | 'bottom';

export const PHONE_MAX = 767;
export const TABLET_MAX = 1024;

export const viewportFor = (width: number): NavViewport => (width <= PHONE_MAX ? 'phone' : width <= TABLET_MAX ? 'tablet' : 'desktop');

export const navModeFor = (viewport: NavViewport, collapsed: boolean, overlayOpen: boolean): NavMode =>
  viewport === 'phone' ? 'bottom' : viewport === 'tablet' ? (overlayOpen ? 'overlay' : 'rail') : collapsed ? 'rail' : 'full';

export type NavGroupId = 'operasional' | 'katalog' | 'insight';
export const NAV_GROUPS: { id: NavGroupId; label: string; pages: Page[] }[] = [
  { id: 'operasional', label: 'Operasional', pages: ['Overview', 'POS', 'Orders'] },
  { id: 'katalog', label: 'Katalog', pages: ['Products', 'Categories'] },
  { id: 'insight', label: 'Pelanggan & Analisa', pages: ['Customers', 'Analytics'] },
];

/** The group a page belongs to; Settings has none. */
export const groupOf = (page: Page): NavGroupId | null => NAV_GROUPS.find((g) => g.pages.includes(page))?.id ?? null;

/** The four tabs of the bottom bar; everything else (and Pengaturan / Keluar) is in "Lainnya". */
export const BOTTOM_TABS: Page[] = ['Overview', 'POS', 'Orders', 'Products'];
export const MORE_PAGES: Page[] = ['Analytics', 'Categories', 'Customers', 'Settings'];
export const isInMore = (page: Page) => !BOTTOM_TABS.includes(page);

export const NAV_STORAGE_KEY = 'mieflow:nav';
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** Whether the desktop sidebar was left collapsed on this device. Storage can be blocked (private mode), so it never throws. */
export function readNavCollapsed(storage?: StorageLike | null): boolean {
  try {
    return (storage ?? (typeof window === 'undefined' ? null : window.localStorage))?.getItem(NAV_STORAGE_KEY) === 'collapsed';
  } catch {
    return false;
  }
}

export function storeNavCollapsed(collapsed: boolean, storage?: StorageLike | null): void {
  try {
    (storage ?? (typeof window === 'undefined' ? null : window.localStorage))?.setItem(NAV_STORAGE_KEY, collapsed ? 'collapsed' : 'expanded');
  } catch {
    /* the preference is a convenience only */
  }
}
