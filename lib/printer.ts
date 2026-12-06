/**
 * Printer preferences and an honest capability report (pure, unit-tested in tests/printer.test.mjs).
 *
 * What a web app can and cannot do: it can ask the browser to print (the system print dialog then shows the printers installed on the device,
 * whether they are USB, Bluetooth or Wi-Fi). It cannot list those printers, choose one for you, or know whether one is connected.
 * Raw ESC/POS over Web Bluetooth / WebUSB would need per-printer protocol work and a real printer to test on, so it is NOT offered here, and the
 * screen says so instead of pretending a connection exists.
 */
import type { Paper } from './receipt';

export type PrinterPrefs = { paper: Paper; autoPrint: boolean };
export const DEFAULT_PRINTER_PREFS: PrinterPrefs = { paper: '80', autoPrint: false };
export const PRINTER_STORAGE_KEY = 'mieflow:printer';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** Anything that is not a valid stored value falls back to the defaults field by field (corrupted JSON, old versions, hand edits). */
export function parsePrinterPrefs(raw: unknown): PrinterPrefs {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch { data = null; }
  }
  const o = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    paper: o.paper === '58' || o.paper === '80' ? o.paper : DEFAULT_PRINTER_PREFS.paper,
    autoPrint: o.autoPrint === true,
  };
}

const defaultStorage = (): StorageLike | null => (typeof window === 'undefined' ? null : window.localStorage);

/** Storage can be blocked (private mode); neither function ever throws. */
export function readPrinterPrefs(storage?: StorageLike | null): PrinterPrefs {
  try {
    return parsePrinterPrefs((storage ?? defaultStorage())?.getItem(PRINTER_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_PRINTER_PREFS };
  }
}

export function storePrinterPrefs(prefs: PrinterPrefs, storage?: StorageLike | null): boolean {
  try {
    const target = storage ?? defaultStorage();
    if (!target) return false;
    target.setItem(PRINTER_STORAGE_KEY, JSON.stringify(parsePrinterPrefs(prefs)));
    return true;
  } catch {
    return false;
  }
}

export type PrintEnv = { canPrint: boolean; bluetooth: boolean; usb: boolean; secure: boolean };
export type PrintRoute = {
  id: 'browser' | 'bluetooth' | 'usb' | 'network';
  label: string;
  /** The browser offers the API at all. */
  supported: boolean;
  /** This app really uses it. */
  implemented: boolean;
  note: string;
};

/** Reads the capabilities of the current browser. Only touches `window` / `navigator` when they exist. */
export function readPrintEnv(): PrintEnv {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return { canPrint: false, bluetooth: false, usb: false, secure: false };
  const nav = navigator as unknown as Record<string, unknown>;
  return { canPrint: typeof window.print === 'function', bluetooth: 'bluetooth' in nav, usb: 'usb' in nav, secure: window.isSecureContext === true };
}

export function printRoutes(env: PrintEnv): PrintRoute[] {
  return [
    {
      id: 'browser', label: 'Cetak lewat dialog browser', supported: env.canPrint, implemented: true,
      note: env.canPrint
        ? 'Dipakai aplikasi. Printer dipilih di dialog cetak perangkat (USB, Bluetooth, atau Wi-Fi yang sudah terpasang di sistem). Browser tidak memberi tahu aplikasi printer mana yang dipilih atau apakah sudah tersambung.'
        : 'Browser ini tidak menyediakan perintah cetak.',
    },
    {
      id: 'bluetooth', label: 'Bluetooth langsung (Web Bluetooth)', supported: env.bluetooth && env.secure, implemented: false,
      note: env.bluetooth && env.secure
        ? 'Browser mendukung, tetapi aplikasi belum mengirim perintah printer thermal secara langsung. Pasangkan printer di pengaturan Bluetooth perangkat lalu cetak lewat dialog browser.'
        : 'Tidak tersedia di browser atau halaman ini (butuh Chrome/Edge di Android atau desktop dan koneksi HTTPS; Safari/iOS dan Firefox tidak mendukung).',
    },
    {
      id: 'usb', label: 'USB langsung (WebUSB)', supported: env.usb && env.secure, implemented: false,
      note: env.usb && env.secure
        ? 'Browser mendukung, tetapi aplikasi belum mengirim perintah printer thermal secara langsung. Pasang driver/printer di sistem lalu cetak lewat dialog browser.'
        : 'Tidak tersedia di browser atau halaman ini (butuh Chrome/Edge dan koneksi HTTPS).',
    },
    {
      id: 'network', label: 'Jaringan LAN / Wi-Fi langsung', supported: false, implemented: false,
      note: 'Browser tidak boleh membuka koneksi langsung ke port printer (mis. 9100). Gunakan printer yang sudah terpasang di sistem, atau aplikasi perantara bila toko membutuhkannya.',
    },
  ];
}

/** Test-print receipt: shaped like a real one, clearly marked as a test, so it can never be mistaken for a sale. */
export function sampleReceipt(now: Date = new Date()) {
  const items = [
    { id: 'test-1', name: 'Mie Level 3', price: 18000, qty: 2 },
    { id: 'test-2', name: 'Es Teh Manis', price: 5000, qty: 1 },
  ];
  const total = items.reduce((a, i) => a + i.price * i.qty, 0);
  return {
    order_number: 'TEST-CETAK', customer_id: null, payment_method: 'cash', notes: null, created_at: now.toISOString(),
    items, subtotal: total, total, amount_paid: 50000, change_due: 50000 - total,
  };
}
