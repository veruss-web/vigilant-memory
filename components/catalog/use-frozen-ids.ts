'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

/** Keeps a list's order while stock numbers change under it: tapping "+" on a low item must not make its row jump away from the finger.
 *  The order is recomputed only when the filter/sort `key` changes, when an item appears or disappears, or when the user asks for it. */
export function useFrozenOrder<T extends { id: string }>(items: T[], key: string): { ordered: T[]; stale: boolean; refresh: () => void } {
  const frozen = useRef<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const [nonce, setNonce] = useState(0);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  return useMemo(() => {
    void nonce;
    const byId = new Map(items.map((i) => [i.id, i]));
    const sameKey = frozen.current.key === `${key}|${nonce}`;
    const kept = frozen.current.ids.filter((id) => byId.has(id));
    const known = new Set(kept);
    const added = items.filter((i) => !known.has(i.id)).map((i) => i.id);
    if (!sameKey || added.length || kept.length !== frozen.current.ids.length) {
      // New key / membership change: take the incoming order (it is already sorted by the caller).
      frozen.current = { key: `${key}|${nonce}`, ids: items.map((i) => i.id) };
      return { ordered: items, stale: false, refresh };
    }
    const ordered = kept.map((id) => byId.get(id)!);
    const stale = ordered.some((item, i) => item.id !== items[i]?.id);
    return { ordered, stale, refresh };
  }, [items, key, nonce, refresh]);
}
