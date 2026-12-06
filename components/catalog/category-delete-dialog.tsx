'use client';

/** Deleting a category that still holds menus. Menus are never deleted with it: the user chooses to move them to another category or to leave them
 *  without one ("Tanpa kategori", which is what the database does anyway through ON DELETE SET NULL). A category without menus uses the plain confirm. */
import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Overlay } from '@/components/catalog/overlay';
import type { Category } from '@/lib/types';

export function CategoryDeleteDialog({ category, count, others, onCancel, onConfirm }: {
  category: Category; count: number; others: Category[]; onCancel: () => void; onConfirm: (moveTo: string | null) => void;
}) {
  const [choice, setChoice] = useState<'none' | 'move'>('none');
  const [target, setTarget] = useState(others[0]?.id || '');
  const canMove = others.length > 0;
  const submit = () => onConfirm(choice === 'move' && canMove && target ? target : null);

  return <Overlay variant="dialog" label={`Hapus kategori ${category.name}`} onClose={onCancel}>
    <header className="cg-sheet-head">
      <div className="cg-sheet-title"><span className="cg-warn-ico" aria-hidden="true"><AlertTriangle size={18} /></span><div><span className="cg-eyebrow">Hapus kategori</span><h3>{category.name}</h3></div></div>
      <button type="button" className="cg-icon-btn" aria-label="Tutup" onClick={onCancel}><X size={18} /></button>
    </header>
    <div className="cg-sheet-body">
      <p className="cg-lead">Kategori ini berisi <b>{count} menu</b>. Menu <b>tidak ikut dihapus</b>. Pilih apa yang terjadi pada menu tersebut:</p>
      <div className="cg-choices" role="radiogroup" aria-label="Tindakan untuk menu di kategori ini">
        <label className={`cg-choice ${choice === 'none' ? 'on' : ''}`}><input type="radio" name="cg-del" checked={choice === 'none'} onChange={() => setChoice('none')} /><div><b>Jadikan tanpa kategori</b><small>Menu tetap ada dan bisa dijual; kategorinya dikosongkan.</small></div></label>
        <label className={`cg-choice ${choice === 'move' ? 'on' : ''} ${canMove ? '' : 'off'}`}><input type="radio" name="cg-del" disabled={!canMove} checked={choice === 'move'} onChange={() => setChoice('move')} /><div><b>Pindahkan ke kategori lain</b><small>{canMove ? 'Semua menu dipindahkan sebelum kategori dihapus.' : 'Belum ada kategori lain.'}</small>
          {canMove && choice === 'move' && <select aria-label="Kategori tujuan" value={target} onChange={(e) => setTarget(e.target.value)}>{others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</div></label>
      </div>
    </div>
    <footer className="cg-sheet-foot"><button type="button" className="cg-btn ghost" onClick={onCancel}>Batal</button><button type="button" className="cg-btn cg-danger" onClick={submit}>Hapus kategori</button></footer>
  </Overlay>;
}
