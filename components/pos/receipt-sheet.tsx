'use client';

/** Shown after a successful payment: the receipt paper (the same markup that gets printed) with print / new-order actions.
 *  The paper size is remembered on this device (Pengaturan › Printer). When automatic printing is on, a receipt that was just created is sent to the
 *  print dialog once; the sheet says what was done and what the browser cannot tell. */
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Printer, X } from 'lucide-react';
import { ReceiptPaper } from '@/components/pos/receipt-paper';
import { money } from '@/lib/format';
import { paymentLabel } from '@/lib/payments';
import { readPrinterPrefs, storePrinterPrefs } from '@/lib/printer';
import { printReceipt, printReceiptInFrame } from '@/lib/receipt';
import type { Paper } from '@/lib/receipt';
import type { Receipt } from '@/lib/types';

export function ReceiptSheet({receipt,onClose,autoPrint=false}:{receipt:Receipt;onClose:()=>void;
 /** The receipt was just created by a payment (not reopened through "Struk terakhir"). Printing then follows the saved preference. */
 autoPrint?:boolean}){
 const [paper,setPaper]=useState<Paper>(()=>readPrinterPrefs().paper);
 const [auto,setAuto]=useState<'idle'|'sent'|'failed'>('idle');
 const paperRef=useRef(paper);paperRef.current=paper;
 const orderNo=String(receipt.order_number||receipt.id||'');
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()};
  document.addEventListener('keydown',onKey);
  return()=>document.removeEventListener('keydown',onKey);
 },[onClose]);
 // Once per receipt: the timer is cleared on unmount, so React's double-mount in development still prints a single time.
 useEffect(()=>{
  if(!autoPrint||!readPrinterPrefs().autoPrint)return;
  let live=true;
  const timer=setTimeout(async()=>{const ok=await printReceiptInFrame(paperRef.current,orderNo);if(live)setAuto(ok?'sent':'failed')},500);
  return()=>{live=false;clearTimeout(timer)};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 const choosePaper=(size:Paper)=>{setPaper(size);storePrinterPrefs({...readPrinterPrefs(),paper:size})};
 return <motion.div className="ks-sheet-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={onClose}>
  <motion.div className="ks-sheet" role="dialog" aria-modal="true" aria-label="Struk pembayaran" initial={{opacity:0,y:28,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:20}} transition={{duration:.24,ease:'easeOut'}} onClick={e=>e.stopPropagation()}>
   <header className="ks-sheet-head">
    <span className="ks-sheet-check"><Check size={22}/></span>
    <div><h2>Pembayaran berhasil</h2><p>#{orderNo} · {paymentLabel(receipt.payment_method)}</p></div>
    <button type="button" className="ks-sheet-x" aria-label="Tutup" onClick={onClose}><X size={18}/></button>
   </header>
   <div className="ks-sheet-sum">
    <div><span>Total</span><b>{money(Number(receipt.total||0))}</b></div>
    <div><span>Kembalian</span><b>{money(Number(receipt.change_due||0))}</b></div>
   </div>
   <div className="ks-sheet-body">
    {auto!=='idle'&&<p className={`pr-note ${auto}`} role="status">{auto==='sent'?'Perintah cetak sudah dikirim ke dialog cetak perangkat. Jika kertas tidak keluar, periksa printer lalu tekan Cetak struk.':'Browser tidak menjalankan cetak otomatis. Tekan Cetak struk untuk mencetak manual.'}</p>}
    <div className="ks-paper" role="group" aria-label="Ukuran kertas thermal">
     {(['58','80'] as Paper[]).map(size=><button type="button" key={size} className={paper===size?'active':''} aria-pressed={paper===size} onClick={()=>choosePaper(size)}>Kertas {size} mm</button>)}
    </div>
    <ReceiptPaper receipt={receipt} paper={paper}/>
   </div>
   <footer className="ks-sheet-foot">
    <button type="button" className="ks-btn ghost" onClick={onClose}>Pesanan baru</button>
    <button type="button" className="ks-btn solid" onClick={()=>printReceipt(paper,orderNo)}><Printer size={17}/> Cetak struk</button>
   </footer>
  </motion.div>
 </motion.div>
}
