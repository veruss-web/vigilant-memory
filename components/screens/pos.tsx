'use client';

/** Kasir (point of sale): pick menu on the left, build the order ticket on the right, pay, then show the receipt.
 *
 *  Stock is reserved the moment an item is added (adjust_product_stock), so two cashiers can never sell the last portion twice.
 *  Taps feel instant: the cart and the stock shown on the menu change at once, while the database call runs in a per-product queue.
 *  `pending` holds the stock change of calls that are still on their way, and every stock number on screen is
 *  `database stock + pending`; when a call answers, the database value replaces the guess, and a rejected call rolls its tap back.
 *  Paying is blocked while any call is open, so a portion that was never reserved can not be sold.
 *  `ledger` (owned by Dashboard, like the cart) records what the database has really handed over, so "Kosongkan" / "−" can never give back a portion that was never taken. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ChevronRight, ClipboardList, Search, ShoppingBag } from 'lucide-react';
import { CustomerOrdersPanel } from '@/components/pos/customer-orders-panel';
import { MenuTile } from '@/components/pos/menu-tile';
import { ReceiptSheet } from '@/components/pos/receipt-sheet';
import { SideTabs } from '@/components/pos/side-tabs';
import type { SideTab } from '@/components/pos/side-tabs';
import { Ticket } from '@/components/pos/ticket';
import { categoryEmoji, isDeepColor, normalizeHex, readableOn } from '@/lib/category-colors';
import { countCustomerOrders, planAddRemaining } from '@/lib/customer-orders';
import type { CustomerOrderEntry } from '@/lib/customer-orders';
import { LOW_STOCK } from '@/lib/inventory';
import { money } from '@/lib/format';
import type { PaymentMethod } from '@/lib/payments';
import { availableStock, cartCount, cartTotal, filterMenu, menuCategories, menuStats } from '@/lib/pos';
import { clearOutcome } from '@/lib/reservation';
import type { StockLedger } from '@/lib/reservation';
import { ensureFreshSession, friendlySupabaseError, runWithAuthRetry, supabase } from '@/lib/supabase';
import type { CartItem, Category, Customer, OrderItem, Product, Receipt } from '@/lib/types';

/** `cart` lives in Dashboard, not here: adding an item already took its stock in the database, so a cart that vanished on navigation would leave that stock missing. */
export function POS({products,categories,customers,query,cart,onCartChange:setCart,onDone,onStockChange,orders,ordersLoading,freshKeys,onOrdersSeen,ledger}:{ledger:StockLedger;products:Product[];categories:Category[];customers:Customer[];query:string;cart:CartItem[];onCartChange:Dispatch<SetStateAction<CartItem[]>>;onDone:(receipt:Receipt,soldItems:CartItem[],newOrderItems?:OrderItem[])=>void;onStockChange:(id:string,stock:number)=>void;
 /** Customer orders (lib/customer-orders.ts), built once in Dashboard. */
 orders:CustomerOrderEntry[];ordersLoading:boolean;
 /** Keys that arrived since the cashier last looked, and the callback that says they were looked at. */
 freshKeys:ReadonlySet<string>;onOrdersSeen:(keys:string[])=>void}){
 const [activeCategory,setActiveCategory]=useState('Semua');
 const [customer,setCustomer]=useState('');
 const [note,setNote]=useState('');
 const [payment,setPayment]=useState<PaymentMethod>('cash');
 const [paid,setPaid]=useState('');
 const [saving,setSaving]=useState(false);
 const [paymentError,setPaymentError]=useState('');
 const [receipt,setReceipt]=useState<Receipt|null>(null);
 const [receiptOpen,setReceiptOpen]=useState(false);
 /** True only for the receipt that was just created by a payment (automatic printing applies to it, not to "Struk terakhir"). */
 const [receiptFresh,setReceiptFresh]=useState(false);
 const [ticketOpen,setTicketOpen]=useState(false);
 /** product id -> stock change of calls not answered yet (−1 = a portion just added, +1 = one just taken back). */
 const [pending,setPending]=useState<Record<string,number>>({});
 const [syncing,setSyncing]=useState(0);
 /** Right-hand column: the ticket being built, or the orders customers have placed. */
 const [sideTab,setSideTab]=useState<SideTab>('cart');
 /** Customer orders already put on the ticket (cleared when the ticket is emptied) and the one-line result of the last load. */
 const [loadedKeys,setLoadedKeys]=useState<ReadonlySet<string>>(()=>new Set());
 const [notice,setNotice]=useState('');
 const [wide,setWide]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(min-width:1280px)').matches);

 const stockById=useMemo(()=>new Map(products.map(p=>[p.id,p.stock])),[products]);
 const stockOf=(id:string)=>availableStock(stockById.get(id)??0,pending[id]);
 const productById=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products]);
 /** What can really be sold: an inactive menu item is never added (add() refuses it too). */
 const sellableStock=(id:string)=>productById.get(id)?.is_active?stockOf(id):0;
 const orderCounts=useMemo(()=>countCustomerOrders(orders),[orders]);
 const menu=useMemo(()=>products.filter(p=>p.is_active),[products]);
 const visible=useMemo(()=>filterMenu(products,activeCategory,query),[products,activeCategory,query]);
 const pills=useMemo(()=>menuCategories(products,categories),[products,categories]);
 const quantities=useMemo(()=>new Map(cart.map(x=>[x.id,x.qty])),[cart]);
 const stats=menuStats(menu,p=>stockOf(p.id),LOW_STOCK);
 const total=cartTotal(cart),count=cartCount(cart);
 const search=(query||'').trim();

 useEffect(()=>{
  document.body.style.overflow=ticketOpen?'hidden':'';
  return()=>{document.body.style.overflow=''};
 },[ticketOpen]);
 /** The drawer only exists below the side-by-side breakpoint: close it when the window grows past it, and on Escape. */
 useEffect(()=>{
  if(!ticketOpen)return;
  const wide=window.matchMedia('(min-width:1280px)');
  const onWide=()=>{if(wide.matches)setTicketOpen(false)};
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setTicketOpen(false)};
  wide.addEventListener('change',onWide);document.addEventListener('keydown',onKey);
  return()=>{wide.removeEventListener('change',onWide);document.removeEventListener('keydown',onKey)};
 },[ticketOpen]);
 useEffect(()=>{if(!cart.length)setTicketOpen(false)},[cart.length]);

 useEffect(()=>{
  const m=window.matchMedia('(min-width:1280px)');
  const on=()=>setWide(m.matches);
  on();m.addEventListener('change',on);
  return()=>m.removeEventListener('change',on);
 },[]);
 // Emptying the ticket (sale finished or cleared) frees the loaded orders again and drops the old message.
 useEffect(()=>{if(!cart.length){setLoadedKeys(prev=>prev.size?new Set():prev);setNotice('')}},[cart.length]);
 /** One database call per tap, queued per product so the answers can never arrive out of order. `rollback` undoes the tap on the cart if the database refuses it.
  *  A release (delta > 0) is clamped, when it actually runs, to what the database has really handed over (`ledger`): a portion whose reservation was
  *  refused was never taken, so handing it back would put MORE stock on the shelf than exists. Resolves true when the call did what was asked. */
 const reserve=(id:string,delta:number,rollback:()=>void):Promise<boolean>=>{
  setPending(m=>({...m,[id]:(m[id]||0)+delta}));
  setSyncing(n=>n+1);
  return ledger.enqueue(id,async()=>{
   try{
    const amount=delta>0?ledger.returnable(id,delta):delta;
    if(amount===0)return true;
    const result=await runWithAuthRetry(()=>supabase.rpc('adjust_product_stock',{p_product_id:id,p_quantity_delta:amount}));
    if(result.error)throw result.error;
    const next=Number(result.data?.stock);
    if(!Number.isFinite(next))throw new Error('Stok produk tidak dapat diperbarui.');
    ledger.confirm(id,amount);
    onStockChange(id,next);
    return true;
   }catch(err:any){
    rollback();
    setPaymentError(friendlySupabaseError(err));
    return false;
   }finally{
    setPending(m=>{const left=(m[id]||0)-delta;const rest={...m};if(left)rest[id]=left;else delete rest[id];return rest});
    setSyncing(n=>n-1);
   }
  });
 };
 const restoreLine=(line:CartItem)=>setCart(c=>c.some(x=>x.id===line.id)?c.map(x=>x.id===line.id?{...x,qty:x.qty+line.qty}:x):[...c,line]);

 /** "+" on a tile or on the ticket: one portion more. */
 const add=(p:Product)=>{
  setPaymentError('');
  if(!p.is_active||stockOf(p.id)<=0){setPaymentError(`Stok ${p.name} sudah habis.`);return;}
  setCart(c=>c.some(x=>x.id===p.id)?c.map(x=>x.id===p.id?{...x,qty:x.qty+1}:x):[...c,{...p,qty:1}]);
  reserve(p.id,-1,()=>setCart(c=>c.flatMap(x=>x.id!==p.id?[x]:x.qty>1?[{...x,qty:x.qty-1}]:[])));
 };
 /** Several portions of one menu item in ONE stock call (used when a customer order is loaded). Same reservation + rollback as add(). */
 const addBulk=(p:Product,qty:number)=>{
  if(qty<=0)return;
  setCart(c=>c.some(x=>x.id===p.id)?c.map(x=>x.id===p.id?{...x,qty:x.qty+qty}:x):[...c,{...p,qty}]);
  reserve(p.id,-qty,()=>setCart(c=>c.flatMap(x=>x.id!==p.id?[x]:x.qty>qty?[{...x,qty:x.qty-qty}]:[])));
 };
 /** "−" (one portion back) and the trash button (`n` = the whole line): the stock goes back to the shelf. */
 const give=(line:CartItem,n:number)=>{
  setPaymentError('');
  const qty=Math.min(n,line.qty);
  setCart(c=>c.flatMap(x=>x.id!==line.id?[x]:x.qty>qty?[{...x,qty:x.qty-qty}]:[]));
  reserve(line.id,qty,()=>restoreLine({...line,qty}));
 };
 const decrease=(line:CartItem)=>give(line,1);
 const removeItem=(line:CartItem)=>give(line,line.qty);
 /** "−" on a menu tile: one portion less, and the last portion takes the item off the ticket. */
 const minusProduct=(p:Product)=>{
  const line=cart.find(x=>x.id===p.id);
  if(line)give(line,1);
 };
 /** Stable handlers for the memoized tiles: they always call the latest `add` / `minusProduct`, so a tap re-renders only the tile that changed instead of the whole menu. */
 const addRef=useRef(add),minusRef=useRef(minusProduct);
 addRef.current=add;minusRef.current=minusProduct;
 const addTile=useCallback((p:Product)=>addRef.current(p),[]);
 const minusTile=useCallback((p:Product)=>minusRef.current(p),[]);
 /** "Kosongkan": the ticket is emptied at once (items, quantities, note, cash typed in, customer) and every reserved portion goes back to the shelf.
  *  The success line appears only after the database has confirmed the stock, and a line whose stock could not be returned is put back on the ticket
  *  (with the reason) so the cart and the shelf never disagree. Paid orders are not touched: a paid sale has already emptied the ticket. */
 const clearOrder=()=>{
  const lines=cart;
  if(!lines.length||saving)return;
  setPaymentError('');setNotice('');
  setCart([]);setNote('');setPaid('');setCustomer('');
  Promise.all(lines.map(line=>reserve(line.id,line.qty,()=>restoreLine({...line})))).then(results=>{
   const outcome=clearOutcome(lines.length,lines.filter((_,i)=>!results[i]).map(l=>l.name));
   if(outcome.ok){
    setNotice(outcome.message);
    setTimeout(()=>setNotice(current=>current===outcome.message?'':current),4500);
   }else setPaymentError(outcome.message);
  });
 };

 /** Why a customer order cannot be loaded right now ('' = it can). A sale has one customer, so two customers' orders never share a ticket. */
 const blockReason=(entry:CustomerOrderEntry)=>{
  if(entry.kind!=='target'||!entry.customerId)return '';
  if(!customers.some(c=>c.id===entry.customerId))return 'Pelanggan ini sudah tidak ada di daftar kasir.';
  if(cart.length&&customer!==entry.customerId)return 'Keranjang masih berisi pesanan lain. Selesaikan atau kosongkan dulu.';
  return '';
 };
 /** "Proses di kasir": the customer is chosen and the portions still owed go on the ticket (never more than the shelf has). */
 const processOrder=(entry:CustomerOrderEntry)=>{
  if(syncing>0||saving||loadedKeys.has(entry.key)||blockReason(entry))return;
  const plan=planAddRemaining(entry,sellableStock);
  if(!plan.adds.length)return;
  setPaymentError('');
  if(entry.customerId)setCustomer(entry.customerId);
  plan.adds.forEach(a=>{const p=productById.get(a.productId);if(p)addBulk(p,a.qty)});
  setLoadedKeys(prev=>new Set(prev).add(entry.key));
  setNotice(`${entry.customerName}: ${plan.adds.map(a=>`${a.qty} ${a.name}`).join(', ')} ditambahkan${plan.short.length?`. Kurang: ${plan.short.map(x=>`${x.name} ${x.missing}`).join(', ')}`:''}.`);
  // Stays on the orders column on purpose: jumping to the ticket would put its pay button under the finger of a double tap.
 };
 const pickCustomer=(entry:CustomerOrderEntry)=>{
  if(!entry.customerId||(cart.length&&customer!==entry.customerId))return;
  setCustomer(entry.customerId);
 };
 const canPick=(id:string|null)=>Boolean(id)&&customers.some(c=>c.id===id)&&(!cart.length||customer===id);
 /** Open the orders column: it is always on screen from 1280px; below that it is the drawer (and the page must not scroll under it). */
 const openOrders=()=>{setSideTab('orders');if(!wide)setTicketOpen(true)};
 const panelVisible=wide||ticketOpen;

 const checkout=async()=>{
  if(!cart.length||saving||syncing)return;
  setSaving(true);setPaymentError('');
  try{
   const amount=payment==='cash'?Number(paid||0):total;
   const result=await runWithAuthRetry(()=>supabase.rpc('create_sale',{p_customer_id:customer||null,p_payment_method:payment,p_amount_paid:amount,p_items:cart.map(x=>({product_id:x.id,quantity:x.qty})),p_note:note.trim()||null}));
   if(result.error)throw result.error;
   const soldItems=cart.map(x=>({...x}));
   const createdOrderId=result.data?.id;
   let newOrderItems:OrderItem[]=[];
   if(createdOrderId){
    const sessionNow=await ensureFreshSession();
    const itemResult=await runWithAuthRetry(()=>supabase.from('order_items').select('*').eq('order_id',createdOrderId).eq('owner_id',sessionNow!.user.id));
    if(!itemResult.error) newOrderItems=(itemResult.data||[]) as OrderItem[];
   }
   const receiptData:Receipt={...result.data,customer_id:customer||null,payment_method:payment,notes:note.trim()||null,created_at:new Date().toISOString(),items:soldItems};
   ledger.reset();
   setReceipt(receiptData);setReceiptFresh(true);setReceiptOpen(true);setTicketOpen(false);
   setCart([]);setPaid('');setNote('');
   onDone(receiptData,soldItems,newOrderItems);
  }catch(err:any){setPaymentError(friendlySupabaseError(err));}
  finally{setSaving(false)}
 };

 const tabs=<SideTabs tab={sideTab} cartCount={count} active={orderCounts.active} fresh={freshKeys.size} onTab={setSideTab}/>;

 return <div className="ks-page">
  <section className="ks-menu" aria-label="Menu">
   <header className="ks-menu-head">
    <div className="ks-menu-title">
     <h1>Kasir</h1>
     <p>{search?`${visible.length} hasil untuk “${search}”`:'Ketuk menu untuk menambah ke pesanan'}</p>
    </div>
    <div className="ks-stats" aria-label="Ringkasan stok menu">
     <span className="good"><i aria-hidden="true"/><b>{stats.ready}</b> tersedia</span>
     {stats.thin>0&&<span className="low"><i aria-hidden="true"/><b>{stats.thin}</b> menipis</span>}
     {stats.out>0&&<span className="out"><i aria-hidden="true"/><b>{stats.out}</b> habis</span>}
    </div>
    <button type="button" className={`ks-orders-btn ${freshKeys.size?'fresh':''}`} onClick={openOrders} aria-label={`Pesanan pelanggan, ${orderCounts.active} perlu diproses${freshKeys.size?`, ${freshKeys.size} baru`:''}`}>
     <ClipboardList size={16}/><span>Pesanan Pelanggan</span>{orderCounts.active>0&&<em>{orderCounts.active}</em>}
    </button>
   </header>
   <div className="ks-cats" role="tablist" aria-label="Kategori menu">
    {pills.map(c=>{
     const tone=c.color?normalizeHex(c.color):null;
     return <button type="button" role="tab" aria-selected={activeCategory===c.name} key={c.name} className={activeCategory===c.name?'active':''} onClick={()=>setActiveCategory(c.name)}
      style={tone?{['--c' as any]:tone,['--on' as any]:readableOn(tone)}:undefined} data-deep={tone&&isDeepColor(tone)?'':undefined}>
      <span className="ks-cat-ico" aria-hidden="true">{tone?categoryEmoji(c.name):'🍽️'}</span><span className="ks-cat-name">{c.name}</span><em>{c.count}</em>
     </button>;
    })}
   </div>
   {visible.length
    ?<div className="ks-grid">{visible.map(p=><MenuTile key={p.id} product={p} qty={quantities.get(p.id)||0} stock={stockOf(p.id)} onAdd={addTile} onMinus={minusTile}/>)}</div>
    :<div className="ks-none"><Search size={26}/><b>{search?'Menu tidak ditemukan':'Belum ada menu yang bisa dijual'}</b><small>{search?'Coba kata kunci lain.':'Tambahkan produk atau isi stok di Kategori › Persediaan.'}</small></div>}
  </section>

  <div className={`ks-side ${ticketOpen?'ks-open':''}`}>
   <div className="ks-scrim" onClick={()=>setTicketOpen(false)}/>
   {sideTab==='orders'
    ?<CustomerOrdersPanel entries={orders} loading={ordersLoading} freshKeys={freshKeys} loadedKeys={loadedKeys} canPick={canPick} stockOf={sellableStock} busy={syncing>0||saving} blockReason={blockReason} visible={panelVisible}
      tabs={tabs} onProcess={processOrder} onPickCustomer={pickCustomer} activeCustomerId={customer} onShowCart={()=>setSideTab('cart')} onSeen={onOrdersSeen} onClose={()=>setTicketOpen(false)}/>
    :<Ticket cart={cart} customers={customers} customer={customer} note={note} payment={payment} paid={paid} saving={saving} syncing={syncing>0} error={paymentError} hasReceipt={Boolean(receipt)} stockOf={stockOf}
      onCustomer={setCustomer} onNote={setNote} onPayment={setPayment} onPaid={setPaid}
      onPlus={add} onMinus={decrease} onRemove={removeItem} onClear={clearOrder} onPay={checkout}
      onDismissError={()=>setPaymentError('')} onShowReceipt={()=>{setReceiptFresh(false);setReceiptOpen(true)}} onClose={()=>setTicketOpen(false)}
      tabs={tabs} notice={notice} onDismissNotice={()=>setNotice('')}/>}
  </div>

  <div className="ks-dock-wrap">
   {cart.length>0&&<button type="button" className="ks-dock" onClick={()=>{setSideTab('cart');setTicketOpen(true)}}>
    <span className="ks-dock-count"><ShoppingBag size={18}/>{count}</span>
    <span className="ks-dock-text"><small>Pesanan</small><b>{money(total)}</b></span>
    <span className="ks-dock-go">Lihat <ChevronRight size={16}/></span>
   </button>}
   <button type="button" className={`ks-dock-orders ${cart.length?'':'solo'} ${freshKeys.size?'fresh':''}`} onClick={openOrders} aria-label={`Pesanan pelanggan, ${orderCounts.active} perlu diproses${freshKeys.size?`, ${freshKeys.size} baru`:''}`}>
    <ClipboardList size={20}/>{!cart.length&&<span>Pesanan Pelanggan</span>}{orderCounts.active>0&&<em>{orderCounts.active}</em>}
   </button>
  </div>

  <AnimatePresence>{receipt&&receiptOpen&&<ReceiptSheet receipt={receipt} autoPrint={receiptFresh} onClose={()=>{setReceiptOpen(false);setReceiptFresh(false)}}/>}</AnimatePresence>
 </div>
}
