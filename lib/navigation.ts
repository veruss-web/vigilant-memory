/** Sidebar items and page titles/descriptions. */
import { BarChart3, LayoutDashboard, Package, ShoppingBag, Tags, Users, WalletCards } from 'lucide-react';
import type { Page } from '@/lib/types';

export const nav:[string,Page,any][]= [['Overview','Overview',LayoutDashboard],['Kasir','POS',ShoppingBag],['Riwayat Transaksi','Orders',WalletCards],['Analisa','Analytics',BarChart3],['Produk','Products',Package],['Kategori','Categories',Tags],['Pelanggan','Customers',Users]];

export function pageTitle(p:Page){return ({Overview:'Dashboard',POS:'Kasir',Orders:'Riwayat Transaksi',Analytics:'Analisa',Products:'Produk',Categories:'Kategori',Customers:'Pelanggan',Settings:'Pengaturan'} as any)[p]}

export function pageDescription(p:Page){return ({Overview:'Pusat kendali penjualan, stok, pelanggan, dan performa toko.',POS:'Kasir premium untuk transaksi cepat, rapi, dan aman.',Orders:'Riwayat seluruh transaksi yang tersimpan di Supabase.',Analytics:'Analisa omzet, transaksi, jam sibuk, dan performa produk.',Products:'Kelola menu, harga, stok, foto, dan status produk.',Categories:'Kelola kategori, seluruh menu, dan persediaan dalam satu tempat.',Customers:'Database pelanggan lengkap dengan kontak dan catatan.',Settings:'Pengaturan operasional toko.'} as any)[p]}
