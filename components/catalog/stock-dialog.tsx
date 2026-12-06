'use client';

/** "Sesuaikan stok": add, reduce or set the stock of one menu. The user always sees the result (before → after) before anything is saved, and a
 *  reduction needs one more explicit confirmation. Validation lives in lib/catalog.ts (planStockChange): whole numbers, never below 0, never a no-op. */
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Minus, Plus, SlidersHorizontal, X } from 'lucide-react';
import { LevelChip, Thumb } from '@/components/catalog/parts';
import { Overlay } from '@/components/catalog/overlay';
import { STOCK_REASONS, STOCK_UNIT, planStockChange } from '@/lib/catalog';
import type { StockMode } from '@/lib/catalog';
import { digitsOnly } from '@/lib/format';
import { levelOf } from '@/lib/inventory';
import type { Product } from '@/lib/types';

const MODES: { key: StockMode; label: string; icon: typeof Plus }[] = [
  { key: 'add', label: 'Tambah', icon: Plus },
  { key: 'remove', label: 'Kurangi', icon: Minus },
  { key: 'set', label: 'Atur ke', icon: SlidersHorizontal },
];

export function StockDialog({ product, initialMode = 'add', busy, onClose, onSubmit }: {
  product: Product; initialMode?: StockMode; busy: boolean; onClose: () => void;
  /** Resolves true when saved (the dialog then closes). */
  onSubmit: (next: number, reason: string, note: string) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<StockMode>(initialMode);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState(STOCK_REASONS[initialMode][0]);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [touched, setTouched] = useState(false);

  const plan = useMemo(() => planStockChange(product.stock, mode, amount), [product.stock, mode, amount]);
  const showError = !plan.ok && (touched || amount !== '');
  const reasons = STOCK_REASONS[mode];

  const pickMode = (next: StockMode) => { setMode(next); setReason(STOCK_REASONS[next][0]); setConfirming(false); setTouched(false); };
  const save = async () => {
    setTouched(true);
    if (!plan.ok) return;
    if (plan.delta < 0 && !confirming) { setConfirming(true); return; }
    if (await onSubmit(plan.next, reason, note)) onClose();
    else setConfirming(false);
  };
  const quick = mode === 'add' ? [5, 10, 25] : mode === 'remove' ? [1, 5, 10] : [];

  return <Overlay variant="dialog" label={`Sesuaikan stok ${product.name}`} onClose={onClose}>
    <header className="cg-sheet-head">
      <div className="cg-sheet-title"><Thumb product={product} size="sm" /><div><span className="cg-eyebrow">Sesuaikan stok</span><h3>{product.name}</h3></div></div>
      <button type="button" className="cg-icon-btn" aria-label="Tutup" onClick={onClose}><X size={18} /></button>
    </header>

    <div className="cg-sheet-body">
      <div className="cg-seg cg-seg-fill" role="radiogroup" aria-label="Jenis penyesuaian">
        {MODES.map(({ key, label, icon: Icon }) => <button type="button" key={key} role="radio" aria-checked={mode === key} className={mode === key ? 'on' : ''} onClick={() => pickMode(key)}><Icon size={14} />{label}</button>)}
      </div>

      <label className="cg-field">
        <span>{mode === 'set' ? 'Stok yang benar' : 'Jumlah'} <em>({STOCK_UNIT})</em></span>
        <input inputMode="numeric" autoComplete="off" placeholder={mode === 'set' ? String(product.stock) : '0'} value={amount} aria-invalid={showError} aria-describedby="cg-stock-hint"
          onChange={(e) => { setAmount(digitsOnly(e.target.value, 7)); setConfirming(false); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }} />
      </label>
      {quick.length > 0 && <div className="cg-quick" aria-label="Jumlah cepat">{quick.map((n) => <button type="button" key={n} onClick={() => { setAmount(String(n)); setConfirming(false); }}>{mode === 'add' ? '+' : '−'}{n}</button>)}</div>}
      <p id="cg-stock-hint" className={`cg-hint ${showError ? 'bad' : ''}`} role={showError ? 'alert' : undefined}>
        {showError && !plan.ok ? plan.error : mode === 'remove' ? `Stok tidak bisa dikurangi di bawah 0 (saat ini ${product.stock}).` : 'Masukkan angka bulat.'}
      </p>

      <label className="cg-field">
        <span>Alasan</span>
        <select value={reason} onChange={(e) => setReason(e.target.value)}>{reasons.map((r) => <option key={r}>{r}</option>)}</select>
      </label>
      <label className="cg-field">
        <span>Catatan <em>(opsional)</em></span>
        <input maxLength={80} placeholder="Mis. nota supplier #123" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>

      <div className={`cg-preview ${plan.ok ? '' : 'idle'}`} aria-live="polite">
        <div><small>Stok saat ini</small><b>{product.stock}</b><LevelChip level={levelOf(product.stock)} /></div>
        <ArrowRight size={18} aria-hidden="true" />
        <div><small>Stok baru</small><b>{plan.ok ? plan.next : '–'}</b>{plan.ok ? <LevelChip level={levelOf(plan.next)} /> : <span className="cg-chip cg-lv-none">–</span>}</div>
        {plan.ok && <span className={`cg-delta ${plan.delta < 0 ? 'cg-neg' : 'cg-pos'}`}>{plan.delta > 0 ? '+' : '−'}{Math.abs(plan.delta)}</span>}
      </div>

      {confirming && plan.ok && <div className="cg-callout" role="alert"><AlertTriangle size={17} /><p>Stok <b>{product.name}</b> akan dikurangi dari <b>{plan.current}</b> menjadi <b>{plan.next}</b> ({reason.toLowerCase()}). Perubahan tercatat di riwayat dan tidak dibatalkan otomatis.</p></div>}
    </div>

    <footer className="cg-sheet-foot">
      {confirming
        ? <><button type="button" className="cg-btn ghost" onClick={() => setConfirming(false)} disabled={busy}>Kembali</button><button type="button" className="cg-btn cg-danger" onClick={save} disabled={busy}>{busy ? 'Menyimpan…' : 'Ya, kurangi stok'}</button></>
        : <><button type="button" className="cg-btn ghost" onClick={onClose} disabled={busy}>Batal</button><button type="button" className="cg-btn solid" onClick={save} disabled={busy || (plan.ok === false && touched)}>{busy ? 'Menyimpan…' : plan.ok && plan.delta < 0 ? 'Tinjau pengurangan' : 'Simpan perubahan'}</button></>}
    </footer>
  </Overlay>;
}
