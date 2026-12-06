'use client';

/** Switch of the right-hand column of Kasir: the order being built (Pesanan) or the orders customers have placed (Pesanan Pelanggan).
 *  The same control sits on top of both panels, so it is reachable on desktop (side column), tablet (drawer) and phone (bottom sheet). */
import { memo } from 'react';

export type SideTab = 'cart' | 'orders';

type Props = {
  tab: SideTab;
  /** Portions on the ticket right now. */
  cartCount: number;
  /** Customer orders that still need work (Baru + Menunggu + Diproses). */
  active: number;
  /** Customer orders that arrived since the cashier last looked. */
  fresh: number;
  onTab: (tab: SideTab) => void;
};

function SideTabsView({ tab, cartCount, active, fresh, onTab }: Props) {
  return (
    <div className="ks-tabs" role="tablist" aria-label="Panel kasir">
      <button type="button" role="tab" id="ks-tab-cart" aria-selected={tab === 'cart'} aria-controls="ks-panel-cart" className={tab === 'cart' ? 'on' : ''} onClick={() => onTab('cart')}>
        <span>Pesanan</span>
        {cartCount > 0 && <em>{cartCount}</em>}
      </button>
      <button
        type="button"
        role="tab"
        id="ks-tab-orders"
        aria-selected={tab === 'orders'}
        aria-controls="ks-panel-orders"
        className={`${tab === 'orders' ? 'on' : ''} ${fresh > 0 ? 'fresh' : ''}`}
        aria-label={`Pesanan Pelanggan${active > 0 ? `, ${active} perlu diproses${fresh > 0 ? `, ${fresh} baru` : ''}` : ''}`}
        onClick={() => onTab('orders')}
      >
        <span className="ks-tab-long" aria-hidden="true">Pesanan Pelanggan</span>
        <span className="ks-tab-short" aria-hidden="true">Pelanggan</span>
        {active > 0 && <em aria-hidden="true">{active}</em>}
      </button>
    </div>
  );
}

export const SideTabs = memo(SideTabsView);
