'use client';

/** Sidebar of the dashboard (tablet and desktop; phones use MobileNav).
 *  Three looks, chosen by `mode` (lib/nav-mode.ts): full (grouped, one group open at a time), rail (icons only, tooltip on hover/focus) and
 *  overlay (the full look laid over the content on a tablet). NB: never put the global `.open` class on the sidebar (globals.css gives it
 *  `height: 38px !important`); the mode lives in `data-nav` on the shell. Memoized: it re-renders only when the page, the mode, the badges or the
 *  e-mail change, not on every cart tap or keystroke (all callbacks passed in must be stable). */
import { memo, useEffect, useState } from 'react';
import type { FocusEvent, PointerEvent } from 'react';
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen, Settings } from 'lucide-react';
import { nav } from '@/lib/navigation';
import { NAV_GROUPS, groupOf } from '@/lib/nav-mode';
import type { NavGroupId, NavMode } from '@/lib/nav-mode';
import type { Page } from '@/lib/types';

type SidebarProps = {
  page: Page;
  mode: NavMode;
  email: string;
  /** Small counters on menu items (e.g. new customer orders on Kasir). */
  badges: Partial<Record<Page, number>>;
  onGo: (page: Page) => void;
  /** Collapse / expand (desktop) or open / close the overlay (tablet). */
  onToggle: () => void;
  onSignOut: () => void;
};

const ITEMS = new Map(nav.map(([label, key, Icon]) => [key, { label, Icon }] as const));

function SidebarView({ page, mode, email, badges, onGo, onToggle, onSignOut }: SidebarProps) {
  const rail = mode === 'rail';
  const [openGroup, setOpenGroup] = useState<NavGroupId | null>(() => groupOf(page));
  const [tip, setTip] = useState<{ label: string; top: number } | null>(null);

  // Following the page keeps the group of the current page open (also when the page is changed from the bottom bar, search or a notification).
  useEffect(() => {
    const group = groupOf(page);
    if (group) setOpenGroup(group);
  }, [page]);
  useEffect(() => { if (!rail) setTip(null); }, [rail]);

  const showTip = (event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>, label: string) => {
    if (!rail) return;
    if ('pointerType' in event && event.pointerType !== 'mouse') return;
    // A tap or a mouse click also focuses the button; only keyboard focus (focus-visible) gets the tooltip, so it never sticks after a tap.
    if (event.type === 'focus' && !event.currentTarget.matches(':focus-visible')) return;
    const box = event.currentTarget.getBoundingClientRect();
    setTip({ label, top: box.top + box.height / 2 });
  };
  const hideTip = () => setTip(null);
  const tipProps = (label: string) => ({ onPointerEnter: (e: PointerEvent<HTMLElement>) => showTip(e, label), onPointerLeave: hideTip, onFocus: (e: FocusEvent<HTMLElement>) => showTip(e, label), onBlur: hideTip });

  const toggleLabel = mode === 'overlay' ? 'Tutup menu' : rail ? 'Perluas menu' : 'Ciutkan menu';
  const ToggleIcon = rail ? PanelLeftOpen : PanelLeftClose;
  const initial = (email || 'A')[0].toUpperCase();

  return <aside id="main-nav" className="sidebar" aria-label="Navigasi utama">
    <div className="brand">
      <div className="brand-logo">M</div>
      <div className="brand-text"><b>MIEFLOW</b><small>BUSINESS POS</small></div>
      <button type="button" className="nav-toggle" onClick={onToggle} aria-label={toggleLabel} aria-expanded={!rail} aria-controls="main-nav" {...tipProps(toggleLabel)}><ToggleIcon size={18}/></button>
    </div>

    <div className="nav-groups">
      {NAV_GROUPS.map((group) => {
        const isOpen = rail || openGroup === group.id;
        const id = `nav-group-${group.id}`;
        const hidden = group.pages.reduce((sum, p) => sum + (p === page ? 0 : badges[p] || 0), 0);
        return <section className="nav-group" key={group.id} data-open={isOpen}>
          {!rail && <button type="button" className="nav-group-head" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpenGroup((current) => (current === group.id ? null : group.id))}>
            <span>{group.label}</span>
            {!isOpen && hidden > 0 && <em className="nav-badge inline" aria-label={`${hidden} baru`}>{hidden}</em>}
            <ChevronDown size={14}/>
          </button>}
          <nav id={id} aria-label={group.label} className={isOpen ? undefined : 'nav-collapsed'}>
            {group.pages.map((key) => {
              const item = ITEMS.get(key);
              if (!item) return null;
              const { label, Icon } = item;
              const badge = badges[key] || 0;
              return <button type="button" key={key} data-page={key} className={page === key ? 'active' : ''} aria-current={page === key ? 'page' : undefined} aria-label={rail ? (badge ? `${label}, ${badge} baru` : label) : undefined} onClick={() => onGo(key)} {...tipProps(label)}>
                <Icon size={18}/><span className="nav-label">{label}</span>
                {badge > 0 && <em className="nav-badge" aria-label={`${badge} baru`}>{badge}</em>}
              </button>;
            })}
          </nav>
        </section>;
      })}
    </div>

    <div className="side-bottom">
      <button type="button" data-page="Settings" className={page === 'Settings' ? 'is-current' : ''} aria-current={page === 'Settings' ? 'page' : undefined} aria-label={rail ? 'Pengaturan' : undefined} onClick={() => onGo('Settings')} {...tipProps('Pengaturan')}><Settings size={18}/><span className="nav-label">Pengaturan</span></button>
      <button type="button" className="logout" aria-label={rail ? 'Keluar' : undefined} onClick={onSignOut} {...tipProps('Keluar')}><LogOut size={18}/><span className="nav-label">Keluar</span></button>
      <div className="user"><div>{initial}</div><span><b>{email}</b><small>Authenticated</small></span></div>
    </div>
    {rail && tip && <div className="nav-tip" role="tooltip" style={{ top: tip.top }}>{tip.label}</div>}
  </aside>;
}

export const Sidebar = memo(SidebarView);
