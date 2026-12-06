/**
 * Order of the notification list (pure, covered by tests).
 * It used to sort by the DISPLAY text of `time` ("26/11/2026, 10.15.00", "10.15", "Perlu tindakan"), which is not a time order:
 * a day-first date string sorts by day-of-month, and "10.15" yesterday beat "09.00" today. Now: stock alerts first (habis, then menipis),
 * everything else by its real timestamp, newest first.
 */
import type { AppNotification } from '@/lib/types';

const rank = (n: AppNotification) => (n.id.startsWith('out-') ? 0 : n.id.startsWith('low-') ? 1 : 2);
const stamp = (n: AppNotification) => {
  const ms = n.created_at ? Date.parse(n.created_at) : NaN;
  return Number.isFinite(ms) ? ms : -Infinity;
};

export const sortNotifications = (items: AppNotification[]): AppNotification[] =>
  items
    .map((n, i) => ({ n, i }))
    .sort((a, b) => rank(a.n) - rank(b.n) || stamp(b.n) - stamp(a.n) || a.i - b.i)
    .map(({ n }) => n);
