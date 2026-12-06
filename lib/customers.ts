/** Customer order-target parsing and fulfilment tracking (pure functions, covered by tests). */
import type { Customer, CustomerTarget, Order, OrderItem, Product } from '@/lib/types';

const NUMBER_WORDS:Record<string,string>={
 nol:'0',satu:'1',dua:'2',tiga:'3',empat:'4',lima:'5',enam:'6',tujuh:'7',delapan:'8',sembilan:'9',sepuluh:'10',
 sebelas:'11',duabelas:'12',tigabelas:'13',empatbelas:'14',limabelas:'15',enambelas:'16',tujuhbelas:'17',delapanbelas:'18',sembilanbelas:'19',
 'dua puluh':'20','tiga puluh':'30','empat puluh':'40','lima puluh':'50','enam puluh':'60','tujuh puluh':'70','delapan puluh':'80','sembilan puluh':'90'
};
/** Compiled ONCE (it used to build ~30 RegExp objects on every call). Longest words first, applied one after another exactly as before. */
const NUMBER_WORD_RULES:[RegExp,string][]=Object.entries(NUMBER_WORDS).sort((a,b)=>b[0].length-a[0].length).map(([word,digit])=>[new RegExp(`\\b${word.replace(/ /g,'\\s+')}\\b`,'g'),digit]);
const NORMALIZE_CACHE=new Map<string,string>();
const NORMALIZE_CACHE_MAX=4000;

export const normalizeProductName=(value:string)=>{
 const raw=String(value||'');
 const cached=NORMALIZE_CACHE.get(raw);
 if(cached!==undefined)return cached;
 let text=raw.toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
 // Samakan penulisan angka Indonesia agar "level tiga" dan "level 3" dianggap produk yang sama.
 for(const [rule,digit] of NUMBER_WORD_RULES)text=text.replace(rule,digit);
 const result=text.replace(/\s+/g,' ').trim();
 // Product names are few and repeat constantly; the cap only protects memory against a pathological stream of unique strings.
 if(NORMALIZE_CACHE.size>=NORMALIZE_CACHE_MAX)NORMALIZE_CACHE.clear();
 NORMALIZE_CACHE.set(raw,result);
 return result;
};

export const parseCustomerTargets=(customer:Customer):CustomerTarget[]=>{
 const text=String(customer.notes||'').replace(/\r/g,'').trim();
 if(!text)return [];
 const lines=text.split(/\n|[,;]+/).map(x=>x.trim()).filter(Boolean);
 const out:CustomerTarget[]=[];
 const add=(name:string,qty:number)=>{
  const clean=name.replace(/^(pesan|pesanan|target|order)\s*/i,'').trim();
  if(!clean||!qty)return;
  const key=normalizeProductName(clean);
  const existing=out.find(x=>normalizeProductName(x.name)===key);
  if(existing)existing.qty+=qty; else out.push({name:clean,qty});
 };
 lines.forEach(line=>{
  // Ambil ANGKA TERAKHIR sebagai jumlah pesanan. Angka yang berada
  // di dalam nama produk tetap menjadi bagian dari nama, misalnya:
  // "Mie Level 3 10" => nama "Mie Level 3", qty 10.
  const cleanLine=line.replace(/^(pesan|pesanan|target|order)\s*/i,'').trim();
  const finalQty=cleanLine.match(/^(.+?)\s+(?:x\s*)?(\d+)\s*(?:mie|porsi|pcs|buah|item)?$/i);
  if(finalQty){
   add(finalQty[1].trim(),Number(finalQty[2]));
   return;
  }
  // Bentuk alternatif: "Mie Level 3 x 10".
  const xQty=cleanLine.match(/^(.+?)\s+x\s*(\d+)\s*$/i);
  if(xQty){
   add(xQty[1].trim(),Number(xQty[2]));
   return;
  }
  // Jika tidak ada jumlah di akhir, jangan menebak angka dari tengah nama produk.
 });
 return out;
};

/** Lookups built once per (orders, orderItems, products) so a screen that asks about many customers does not rescan everything for each one. */
export type OrderIndex={
 /** Items of the COMPLETED orders of each customer. */
 itemsByCustomer:Map<string,OrderItem[]>;
 /** Customers that have at least one completed order (legacy rule for customers without targets). */
 completedCustomers:Set<string>;
 /** First product for each normalised name (same winner as Array.find had). */
 productByName:Map<string,Product>;
 /** Every item grouped by order id (also used for pending / cancelled orders). */
 itemsByOrder:Map<string,OrderItem[]>;
};

export const buildOrderIndex=(orders:Order[],orderItems:OrderItem[],products:Product[]=[]):OrderIndex=>{
 const itemsByOrder=new Map<string,OrderItem[]>();
 for(const item of orderItems){
  const list=itemsByOrder.get(item.order_id);
  if(list)list.push(item);else itemsByOrder.set(item.order_id,[item]);
 }
 const itemsByCustomer=new Map<string,OrderItem[]>();
 const completedCustomers=new Set<string>();
 for(const order of orders){
  if(order.status!=='completed'||!order.customer_id)continue;
  completedCustomers.add(order.customer_id);
  const items=itemsByOrder.get(order.id);
  if(!items)continue;
  const list=itemsByCustomer.get(order.customer_id);
  if(list)list.push(...items);else itemsByCustomer.set(order.customer_id,items.slice());
 }
 const productByName=new Map<string,Product>();
 for(const product of products){
  const key=normalizeProductName(product.name);
  if(!productByName.has(key))productByName.set(key,product);
 }
 return {itemsByCustomer,completedCustomers,productByName,itemsByOrder};
};

export const getCustomerFulfillment=(customerId:string,targets:CustomerTarget[],orders:Order[],orderItems:OrderItem[],products:Product[]=[],index?:OrderIndex)=>{
 const idx=index||buildOrderIndex(orders,orderItems,products);
 const completedItems=idx.itemsByCustomer.get(customerId)||[];
 return targets.map(target=>{
  const wanted=normalizeProductName(target.name);
  // Target pelanggan boleh dibuat SEBELUM menu dibuat.
  // Setelah menu tersedia, pencocokan WAJIB memakai product_id agar transaksi
  // tidak pernah masuk ke produk lain yang hanya memiliki nama mirip.
  const product=idx.productByName.get(wanted);
  const fulfilled=completedItems.filter(i=>{
   if(product) return i.product_id===product.id;
   // Belum ada menu: hanya dukung transaksi lama yang memang menyimpan nama
   // produk persis. Ini tidak boleh dipakai untuk mencocokkan nama yang mirip.
   return !i.product_id && normalizeProductName(i.product_name)===wanted;
  }).reduce((sum,i)=>sum+Number(i.quantity||0),0);
  return {...target,name:product?.name||target.name,fulfilled:Math.min(fulfilled,target.qty),productExists:!!product,productId:product?.id||null};
 });
};

export const isCustomerOrderComplete=(customer:Customer,orders:Order[],orderItems:OrderItem[],products:Product[]=[],index?:OrderIndex)=>{
 const targets=parseCustomerTargets(customer);
 const idx=index||buildOrderIndex(orders,orderItems,products);
 if(!targets.length)return idx.completedCustomers.has(customer.id);
 return getCustomerFulfillment(customer.id,targets,orders,orderItems,products,idx).every(x=>x.fulfilled>=x.qty);
};

/**
 * Menu picker support for the customer form.
 * The order target of a customer is stored as plain text in `notes` (one "Nama menu 20" per line), because that is what
 * parseCustomerTargets() reads. These two helpers convert between a {productId: qty} selection and that text.
 */
export type MenuPicks=Record<string,number>;

/** Split saved notes into menu selections (lines that match an existing product) and the remaining free text. */
export const splitNotesIntoMenu=(notes:string|null|undefined,products:Pick<Product,'id'|'name'>[]):{picks:MenuPicks;extra:string}=>{
 const picks:MenuPicks={};
 const extra:string[]=[];
 String(notes||'').replace(/\r/g,'').split('\n').forEach(line=>{
  const trimmed=line.trim();
  if(!trimmed)return;
  trimmed.split(/[,;]+/).map(x=>x.trim()).filter(Boolean).forEach(segment=>{
   const target=parseCustomerTargets({id:'',name:'',phone:null,email:null,notes:segment})[0];
   const product=target&&products.find(p=>normalizeProductName(p.name)===normalizeProductName(target.name));
   if(target&&product)picks[product.id]=(picks[product.id]||0)+target.qty;
   else extra.push(segment);
  });
 });
 return {picks,extra:extra.join('\n')};
};

/** Build the notes text again: menu lines first, then the free text. Commas are removed from names so they cannot split a line. */
export const composeNotesFromMenu=(picks:MenuPicks,products:Pick<Product,'id'|'name'>[],extra:string):string=>{
 const lines=products.filter(p=>(picks[p.id]||0)>0).map(p=>`${p.name.replace(/[,;]+/g,' ').replace(/\s+/g,' ').trim()} ${Math.floor(picks[p.id])}`);
 const free=String(extra||'').replace(/\r/g,'').split('\n').map(x=>x.trimEnd()).filter(x=>x.trim());
 return [...lines,...free].join('\n');
};
