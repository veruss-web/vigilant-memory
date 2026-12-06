'use client';

/** Pengaturan › Printer: paper size, automatic printing, a receipt preview with a test print, and an honest report of what this browser can do.
 *  Nothing here claims a printer is connected: a web page cannot read that (see lib/printer.ts). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Info, Printer, XCircle } from 'lucide-react';
import { ReceiptPaper } from '@/components/pos/receipt-paper';
import { printRoutes, readPrintEnv, readPrinterPrefs, sampleReceipt, storePrinterPrefs } from '@/lib/printer';
import type { PrintEnv, PrinterPrefs } from '@/lib/printer';
import { printReceiptInFrame } from '@/lib/receipt';
import type { Paper } from '@/lib/receipt';

export function PrinterSettings() {
  const [prefs, setPrefs] = useState<PrinterPrefs>({ paper: '80', autoPrint: false });
  const [env, setEnv] = useState<PrintEnv>({ canPrint: false, bluetooth: false, usb: false, secure: false });
  const [saved, setSaved] = useState<boolean | null>(null);
  const [test, setTest] = useState<'idle' | 'busy' | 'sent' | 'failed'>('idle');
  const paperNode = useRef<HTMLDivElement>(null);
  // Read after mount: the server render has no window, and the stored values are per device.
  useEffect(() => { setPrefs(readPrinterPrefs()); setEnv(readPrintEnv()); }, []);
  const routes = useMemo(() => printRoutes(env), [env]);
  const receipt = useMemo(() => sampleReceipt(), []);

  const update = (next: PrinterPrefs) => { setPrefs(next); setSaved(storePrinterPrefs(next)); };
  const runTest = async () => {
    const node = paperNode.current?.querySelector<HTMLElement>('.premium-receipt');
    if (!node) return;
    setTest('busy');
    setTest((await printReceiptInFrame(prefs.paper, receipt.order_number, node)) ? 'sent' : 'failed');
  };

  return <section className="st-card pr-card" id="st-panel-printer" role="tabpanel" aria-labelledby="st-tab-printer">
    <div className="st-card-head">
      <div><span className="st-kicker">Printer</span><h3>Struk dan pencetakan</h3></div>
      <span className="st-status"><Printer size={14} /> Kertas <b>{prefs.paper} mm</b></span>
    </div>

    <div className="pr-grid">
      <div className="pr-controls">
        <div className="pr-field">
          <b id="pr-paper-label">Ukuran kertas</b>
          <div className="pr-seg" role="radiogroup" aria-labelledby="pr-paper-label">
            {(['58', '80'] as Paper[]).map((size) => <button type="button" key={size} role="radio" aria-checked={prefs.paper === size} className={prefs.paper === size ? 'on' : ''} onClick={() => update({ ...prefs, paper: size })}>{size} mm</button>)}
          </div>
          <small>Dipakai untuk preview dan hasil cetak struk. Diingat di perangkat ini.</small>
        </div>

        <div className="pr-field">
          <div className="pr-switch-row">
            <div><b id="pr-auto-label">Cetak otomatis setelah pembayaran</b><small>Struk dikirim ke dialog cetak perangkat begitu pembayaran berhasil. Tetap bisa dicetak ulang manual dari struk.</small></div>
            <button type="button" role="switch" aria-checked={prefs.autoPrint} aria-labelledby="pr-auto-label" className={`pr-switch ${prefs.autoPrint ? 'on' : ''}`} onClick={() => update({ ...prefs, autoPrint: !prefs.autoPrint })}><i /></button>
          </div>
        </div>
        {saved === false && <p className="pr-note failed" role="alert">Pengaturan tidak bisa disimpan di perangkat ini (penyimpanan browser diblokir). Pilihan berlaku sampai halaman ditutup.</p>}

        <div className="pr-field">
          <b>Cetak uji</b>
          <button type="button" className="pr-test" disabled={test === 'busy'} onClick={runTest}><Printer size={16} />{test === 'busy' ? 'Menyiapkan…' : 'Cetak struk uji'}</button>
          {test === 'sent' && <p className="pr-note sent" role="status">Perintah cetak sudah dikirim ke dialog cetak perangkat. Aplikasi tidak bisa memastikan kertas keluar: periksa printer di dialog tersebut.</p>}
          {test === 'failed' && <p className="pr-note failed" role="alert">Browser tidak menjalankan perintah cetak. Izinkan pencetakan untuk situs ini atau coba browser lain.</p>}
        </div>
      </div>

      <div className="pr-preview" ref={paperNode} aria-label={`Preview struk kertas ${prefs.paper} mm`}>
        <ReceiptPaper receipt={receipt} paper={prefs.paper} title="STRUK UJI CETAK" status="UJI" />
      </div>
    </div>

    <div className="pr-routes">
      <b>Koneksi printer di perangkat ini</b>
      <ul>
        {routes.map((r) => <li key={r.id} data-state={r.implemented ? 'used' : r.supported ? 'available' : 'off'}>
          <span className="pr-route-ico" aria-hidden="true">{r.implemented ? <Check size={14} /> : r.supported ? <Info size={14} /> : <XCircle size={14} />}</span>
          <div><b>{r.label}</b><em>{r.implemented ? (r.supported ? 'Dipakai aplikasi' : 'Tidak tersedia') : r.supported ? 'Didukung browser, belum dipakai aplikasi' : 'Tidak tersedia'}</em><small>{r.note}</small></div>
        </li>)}
      </ul>
      <p className="pr-foot"><Info size={14} /> Status koneksi printer tidak dapat dibaca dari halaman web. Sambungkan printer (USB, Bluetooth, atau Wi-Fi) di sistem perangkat, lalu pilih di dialog cetak.</p>
    </div>
  </section>;
}
