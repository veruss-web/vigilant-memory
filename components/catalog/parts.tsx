'use client';

/** Small building blocks shared by the catalog panels. */
import type { ReactNode } from 'react';
import { Package } from 'lucide-react';
import { categoryEmoji } from '@/lib/category-colors';
import type { Level } from '@/lib/inventory';
import type { Product } from '@/lib/types';

export const LEVEL_LABEL: Record<Level, string> = { good: 'Aman', low: 'Menipis', out: 'Habis' };

export function LevelChip({ level }: { level: Level }) {
  return <span className={`cg-chip cg-lv-${level}`}><i aria-hidden="true" />{LEVEL_LABEL[level]}</span>;
}

/** Product photo, or a tinted tile with the category emoji when there is none. */
export function Thumb({ product, size = 'md' }: { product: Pick<Product, 'name' | 'image_url' | 'categories'>; size?: 'sm' | 'md' | 'lg' }) {
  const tint = product.categories?.color;
  return <span className={`cg-thumb cg-thumb-${size}`} style={tint ? ({ '--cg-tint': tint } as React.CSSProperties) : undefined} aria-hidden="true">
    {product.image_url ? <img src={product.image_url} alt="" loading="lazy" decoding="async" /> : <b>{categoryEmoji(product.categories?.name || product.name) || <Package size={16} />}</b>}
  </span>;
}

export function Switch({ checked, onChange, label, busy, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; busy?: boolean; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label} disabled={disabled || busy} data-busy={busy ? 'true' : undefined}
    className={`cg-switch ${checked ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); onChange(!checked); }}><i /></button>;
}

/** Aman / menipis / habis as one proportional bar. */
export function HealthBar({ good, low, out }: { good: number; low: number; out: number }) {
  const total = good + low + out;
  const label = `${good} aman, ${low} menipis, ${out} habis`;
  if (!total) return <span className="cg-health cg-none" role="img" aria-label="Belum ada menu"><i /></span>;
  return <span className="cg-health" role="img" aria-label={label} title={label}>
    {good > 0 && <i className="g" style={{ flexGrow: good }} />}{low > 0 && <i className="l" style={{ flexGrow: low }} />}{out > 0 && <i className="o" style={{ flexGrow: out }} />}
  </span>;
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return <div className="cg-empty"><span aria-hidden="true">{icon}</span><b>{title}</b><p>{text}</p>{action}</div>;
}

export const stamp = (iso?: string | null) => {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
export const dateOnly = (iso?: string | null) => {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '–' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
};
