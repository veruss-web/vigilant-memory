/* In-memory stand-in for lib/supabase.ts (same exports). Test hooks live on window: __db, __latency, __rpcFail, __rpcCalls, __queryFail. */
type Row = Record<string, any>;
const w = window as any;
const uid = 'u1';
let n = 100;
const id = (p: string) => `${p}${++n}`;
const day = (d: number, h = 10) => new Date(Date.now() - d * 864e5 - (12 - h) * 36e5).toISOString();
const P = (i: string, name: string, cat: string | null, price: number, cost: number, stock: number, active = true, img: string | null = null, d = 20): Row => ({ id: i, name, description: `${name} khas dapur MIEFLOW`, price, cost, stock, image_url: img, category_id: cat, is_active: active, owner_id: uid, created_at: day(d), updated_at: day(d) });
const db: Record<string, Row[]> = {
  categories: [
    { id: 'c1', name: 'Mie', color: '#ff5a2c', owner_id: uid, created_at: day(40) },
    { id: 'c2', name: 'Minuman', color: '#2563eb', owner_id: uid, created_at: day(38) },
    { id: 'c3', name: 'Camilan', color: '#12a06c', owner_id: uid, created_at: day(30) },
    { id: 'c4', name: 'Topping', color: '#7c3aed', owner_id: uid, created_at: day(10) },
  ],
  products: [
    P('p1', 'Mie Level 1', 'c1', 15000, 7000, 40), P('p2', 'Mie Level 3', 'c1', 18000, 8000, 12), P('p3', 'Mie Level 5', 'c1', 20000, 9000, 4),
    P('p4', 'Mie Goreng Spesial', 'c1', 24000, 0, 0), P('p5', 'Es Teh Manis', 'c2', 5000, 1500, 60), P('p6', 'Es Jeruk', 'c2', 7000, 2500, 3),
    P('p7', 'Kopi Susu', 'c2', 12000, 4500, 25), P('p8', 'Pangsit Goreng', 'c3', 10000, 4000, 18), P('p9', 'Kerupuk', 'c3', 3000, 1000, 5),
    P('p10', 'Bakso Tambahan', 'c4', 6000, 0, 30, false), P('p11', 'Telur Rebus', null, 4000, 1500, 22), P('p12', 'Es Campur', 'c2', 15000, 6000, 0, true),
  ],
  customers: [], orders: [], order_items: [], notifications: [],
  stock_movements: [
    { id: 'm1', owner_id: uid, product_id: 'p3', quantity_delta: -6, reason: 'cart reservation', order_id: null, created_at: day(2, 9) },
    { id: 'm2', owner_id: uid, product_id: 'p3', quantity_delta: 10, reason: 'manual adjustment', order_id: null, created_at: day(3, 8) },
    { id: 'm3', owner_id: uid, product_id: 'p3', quantity_delta: -2, reason: 'cart release', order_id: null, created_at: day(2, 9) },
  ],
};
db.orders.push({ id: 'o1', order_number: 'MF-2611280001', customer_id: null, status: 'completed', payment_method: 'cash', subtotal: 33000, discount: 0, total: 33000, amount_paid: 50000, change_due: 17000, owner_id: uid, created_at: day(0, 9) });
db.order_items.push({ id: 'oi1', order_id: 'o1', product_id: 'p1', product_name: 'Mie Level 1', quantity: 1, unit_price: 15000, line_total: 15000, owner_id: uid }, { id: 'oi2', order_id: 'o1', product_id: 'p2', product_name: 'Mie Level 3', quantity: 1, unit_price: 18000, line_total: 18000, owner_id: uid });
w.__db = db; w.__rpcCalls = []; w.__latency = 0; w.__queryCalls = [];
const delay = () => new Promise<void>((r) => setTimeout(r, Number(w.__latency || 0)));
const match = (r: Row, f: [string, any, string][]) => f.every(([c, v, k]) => (k === 'in' ? (v as any[]).includes(r[c]) : r[c] === v));

class Q implements PromiseLike<any> {
  op: 'select' | 'insert' | 'update' | 'delete' = 'select'; f: [string, any, string][] = []; payload: any; ord: any; lim?: number; ret = false; mode = 'many';
  constructor(public t: string) {}
  select(_c?: string) { if (this.op !== 'select') this.ret = true; return this; }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(c: string, v: any) { this.f.push([c, v, 'eq']); return this; }
  in(c: string, v: any[]) { this.f.push([c, v, 'in']); return this; }
  order(col: string, o: any = {}) { this.ord = { col, asc: o.ascending !== false }; return this; }
  limit(k: number) { this.lim = k; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }
  then(a: any, b: any) { return this.run().then(a, b); }
  async run() {
    await delay();
    w.__queryCalls.push({ t: this.t, op: this.op, f: this.f.map((x) => [x[0], x[1]]), payload: this.payload });
    const fail = w.__queryFail?.(this.t, this.op, this.payload); if (fail) return { data: null, error: { message: fail } };
    const rows = (db[this.t] = db[this.t] || []);
    let out: Row[] = [];
    if (this.op === 'insert') { const list = Array.isArray(this.payload) ? this.payload : [this.payload]; out = list.map((p) => ({ id: id(this.t[0]), created_at: new Date().toISOString(), ...p })); rows.unshift(...out); }
    else if (this.op === 'update') { out = rows.filter((r) => match(r, this.f)); out.forEach((r) => Object.assign(r, this.payload, this.t === 'products' ? { updated_at: new Date().toISOString() } : {})); }
    else if (this.op === 'delete') { out = rows.filter((r) => match(r, this.f)); db[this.t] = rows.filter((r) => !out.includes(r)); if (this.t === 'categories') out.forEach((c) => db.products.forEach((p) => { if (p.category_id === c.id) p.category_id = null; })); if (this.t === 'products') out.forEach((c) => db.order_items.forEach((p) => { if (p.product_id === c.id) p.product_id = null; })); return { data: null, error: null }; }
    else { out = rows.filter((r) => match(r, this.f)); if (this.ord) out = [...out].sort((a, b) => (String(a[this.ord.col]) < String(b[this.ord.col]) ? -1 : 1) * (this.ord.asc ? 1 : -1)); if (this.lim) out = out.slice(0, this.lim); }
    if ((this.op === 'update' || this.op === 'insert') && !this.ret) return { data: null, error: null };
    out = out.map((r) => ({ ...r }));
    if (this.mode === 'single') return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };
    if (this.mode === 'maybe') return { data: out[0] || null, error: null };
    return { data: out, error: null };
  }
}
const rpc = async (name: string, args: any) => {
  await delay(); w.__rpcCalls.push({ name, args: JSON.parse(JSON.stringify(args)) });
  const f = w.__rpcFail?.(name, args); if (f) return { data: null, error: { message: String(f) } };
  if (name === 'adjust_product_stock') {
    const p = db.products.find((x) => x.id === args.p_product_id && x.owner_id === uid && x.is_active);
    if (!p) return { data: null, error: { message: 'Produk tidak ditemukan pada akun ini atau nonaktif' } };
    const next = p.stock + args.p_quantity_delta;
    if (next < 0) return { data: null, error: { message: `Stok ${p.name} tidak mencukupi (tersisa ${p.stock})` } };
    p.stock = next; db.stock_movements.unshift({ id: id('m'), owner_id: uid, product_id: p.id, quantity_delta: args.p_quantity_delta, reason: args.p_quantity_delta < 0 ? 'cart reservation' : 'cart release', order_id: null, created_at: new Date().toISOString() });
    return { data: { id: p.id, stock: next }, error: null };
  }
  if (name === 'create_sale') {
    const items = args.p_items.map((i: any) => ({ p: db.products.find((x) => x.id === i.product_id)!, q: i.quantity }));
    const total = items.reduce((a: number, x: any) => a + x.p.price * x.q, 0);
    if (args.p_payment_method === 'cash' && args.p_amount_paid < total) return { data: null, error: { message: 'Uang tunai kurang' } };
    const oid = id('o'), num = 'MF-TEST-' + n;
    db.orders.unshift({ id: oid, order_number: num, customer_id: args.p_customer_id, status: 'completed', payment_method: args.p_payment_method, subtotal: total, discount: 0, total, amount_paid: args.p_payment_method === 'cash' ? args.p_amount_paid : total, change_due: Math.max(0, args.p_amount_paid - total), owner_id: uid, created_at: new Date().toISOString(), notes: args.p_note });
    items.forEach((x: any) => db.order_items.push({ id: id('oi'), order_id: oid, product_id: x.p.id, product_name: x.p.name, quantity: x.q, unit_price: x.p.price, line_total: x.p.price * x.q, owner_id: uid }));
    return { data: { id: oid, order_number: num, total, amount_paid: args.p_amount_paid, change_due: Math.max(0, args.p_amount_paid - total), notes: args.p_note }, error: null };
  }
  return { data: null, error: { message: 'unknown rpc ' + name } };
};
const chan: any = { on() { return chan; }, subscribe(cb?: any) { cb?.('SUBSCRIBED'); return chan; } };
const session = { user: { id: uid, email: 'owner@mieflow.test' } };
export const isSupabaseConfigured = true;
export const supabase: any = { from: (t: string) => new Q(t), rpc, channel: () => chan, removeChannel() {}, auth: { getSession: async () => ({ data: { session } }), refreshSession: async () => ({ data: { session }, error: null }), signOut: async () => {}, onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };
export const ensureFreshSession = async () => session;
export async function runWithAuthRetry<T>(op: () => PromiseLike<T>): Promise<T> { return op(); }
export const friendlySupabaseError = (e: any) => String(e?.message || e || 'Terjadi kesalahan Supabase.');
