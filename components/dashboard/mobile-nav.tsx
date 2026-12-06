'use client';

/** Phone navigation: a bottom bar with the four screens used all day (Dashboard, Kasir, Transaksi, Produk) and "Lainnya", which opens a
 *  sheet with every other screen, Pengaturan and Keluar - nothing of the old menu is lost. Sits in the thumb zone and respects the safe area. */
import { memo, useEffect, useRef, useState } from 'react';
import { LogOut, MoreHorizontal, Settings, X } from 'lucide-react';
import { nav } from '@/lib/navigation';
import { BOTTOM_TABS, MORE_PAGES, isInMore } from '@/lib/nav-mode';
import type { Page } from '@/lib/types';

type Props = {
  page: Page;
  email: string;
  badges: Partial<Record<Page, number>>;
  onGo: (page: Page) => void;
  onSignOut: () => void;
};

const ITEMS = new Map(nav.map(([label, key, Icon]) => [key, { label, Icon }] as const));
/** Short names that fit under an icon on a 320 px screen. */
const SHORT: Partial<Record<Page, string>> = { Overview: 'Dashboard', Orders: 'Transaksi' };

function MobileNavView({ page, email, badges, onGo, onSignOut }: Props) {
  const [more, setMore] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!more) return;
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMore(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); moreButton.current?.focus({ preventScroll: true }); };
  }, [more]);

  const go = (key: Page) => { setMore(false); onGo(key); };
  const moreBadge = MORE_PAGES.reduce((sum, p) => sum + (badges[p] || 0), 0);

  return <>
    <nav className="mnav" aria-label="Navigasi bawah">
      {BOTTOM_TABS.map((key) => {
        const item = ITEMS.get(key);
        if (!item) return null;
        const { label, Icon } = item;
        const badge = badges[key] || 0;
        const active = page === key;
        return <button type="button" key={key} data-page={key} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} aria-label={badge ? `${label}, ${badge} baru` : label} onClick={() => go(key)}>
          <span className="mnav-ico"><Icon size={21}/>{badge > 0 && <em className="nav-badge" aria-hidden="true">{badge}</em>}</span>
          <span className="mnav-label">{SHORT[key] || label}</span>
        </button>;
      })}
      <button type="button" ref={moreButton} data-more className={isInMore(page) ? 'active' : ''} aria-haspopup="dialog" aria-expanded={more} aria-label={moreBadge ? `Lainnya, ${moreBadge} baru` : 'Lainnya'} onClick={() => setMore((open) => !open)}>
        <span className="mnav-ico"><MoreHorizontal size={21}/>{moreBadge > 0 && <em className="nav-badge" aria-hidden="true">{moreBadge}</em>}</span>
        <span className="mnav-label">Lainnya</span>
      </button>
    </nav>

    {more && <>
      <button type="button" className="more-backdrop" aria-label="Tutup menu lainnya" tabIndex={-1} onClick={() => setMore(false)}/>
      <div className="more-sheet" role="dialog" aria-modal="true" aria-label="Menu lainnya">
        <header>
          <div className="more-user"><div>{(email || 'A')[0].toUpperCase()}</div><span><b>{email}</b><small>Menu lainnya</small></span></div>
          <button type="button" ref={closeButton} className="more-close" aria-label="Tutup" onClick={() => setMore(false)}><X size={18}/></button>
        </header>
        <div className="more-grid">
          {MORE_PAGES.map((key) => {
            const item = ITEMS.get(key);
            const Icon = key === 'Settings' ? Settings : item?.Icon;
            const label = key === 'Settings' ? 'Pengaturan' : item?.label || key;
            return <button type="button" key={key} data-page={key} className={page === key ? 'active' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
              <span className="more-ico">{Icon ? <Icon size={22}/> : null}</span><span>{label}</span>
            </button>;
          })}
        </div>
        <button type="button" className="more-logout" onClick={() => { setMore(false); onSignOut(); }}><LogOut size={18}/>Keluar</button>
      </div>
    </>}
  </>;
}

export const MobileNav = memo(MobileNavView);
