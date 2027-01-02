import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  WalletCards,
  Star,
  Tags,
  TicketPercent,
  BellRing,
  Users,
  ShieldCheck,
  History,
} from 'lucide-react';

export const sections = {
  dashboard: ['Vue d’ensemble', LayoutDashboard, 'Pilotage'],
  products: ['Produits', Package, 'Boutique', 'Produit'],
  orders: ['Commandes', ShoppingBag, '', 'Commande'],
  payments: ['Paiements', WalletCards, '', 'Paiement'],
  reviews: ['Avis clients', Star, '', 'Avis'],
  promotions: ['Promotions', Tags, 'Offres et suivi', 'Promotion'],
  coupons: ['Coupons', TicketPercent, '', 'Coupon'],
  alerts: ['Alertes', BellRing, '', 'Alerte'],
  history: ['Historique des scans', History, ''],
  users: ['Utilisateurs', Users, 'Administration', 'Utilisateur'],
  roles: ['Rôles', ShieldCheck, '', 'Rôle'],
};
export const labels = {
  paid: 'Payée',
  pending: 'En attente',
  shipped: 'Expédiée',
  delivered: 'Livrée',
  cancelled: 'Annulée',
  completed: 'Encaissé',
  refunded: 'Remboursé',
  failed: 'Échec',
  success: 'Réussi',
  low: 'Faible',
  medium: 'Modérée',
  high: 'Élevée',
  critical: 'Critique',
  new: 'Nouvelle',
  acknowledged: 'Prise en charge',
  resolved: 'Résolue',
  active: 'Actif',
  disabled: 'Inactif',
  exhausted: 'Épuisé',
  expired: 'Expiré',
  scheduled: 'Planifié',
  credit_card: 'Carte bancaire',
  paypal: 'PayPal',
  bank_transfer: 'Virement',
  cash_on_delivery: 'À la livraison',
  all: 'Catalogue',
  category: 'Catégorie',
  product: 'Produit',
  promotion: 'Promotion',
  coupon: 'Coupon',
  manual: 'Manuel',
  automatic: 'Automatique',
  high_discount: 'Remise élevée',
  promotion_expired_active: 'Offre expirée active',
  coupon_usage: 'Quota du coupon',
  promotion_expiring: 'Fin de promotion',
  coupon_expiring: 'Expiration du coupon',
  custom: 'Alerte manuelle',
  percentage: 'Pourcentage',
  fixed: 'Montant fixe',
  lowStock: 'Stock faible',
  available: 'En stock',
  soldOut: 'Épuisé',
};
export const label = (key) => labels[key] ?? key;
export const money = (value) => Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 3 }) + ' DT';
export const date = (value, time = false) =>
  value
    ? new Date(value).toLocaleString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(time && { hour: '2-digit', minute: '2-digit' }),
      })
    : '—';
export const ref = (row) => '#' + row?._id?.slice(-6).toUpperCase();
export const id = (row) => row._id ?? row.id;
export const name = (row) =>
  row.title || row.name || row.code || row.transactionId || row.customerName || ref(row);
export const discount = (row) =>
  row.discountType === 'percentage' ? row.discountValue + ' %' : money(row.discountValue);
export function state(row) {
  if (row.status) return row.status;
  if ('stock' in row) return row.stock === 0 ? 'soldOut' : row.stock <= 5 ? 'lowStock' : 'available';
  if (!(row.isActive ?? row.active)) return 'disabled';
  if (Date.parse(row.endDate || row.expirationDate) < Date.now()) return 'expired';
  if (Date.parse(row.startDate) > Date.now()) return 'scheduled';
  if (row.usageLimit != null && row.usedCount >= row.usageLimit) return 'exhausted';
  return 'active';
}
export async function api(path, method = 'GET', body) {
  const token = sessionStorage.getItem('studioToken');
  const res = await fetch('/api/' + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 204) return null;
  if (res.status === 401 && token && token === sessionStorage.getItem('studioToken')) logout();
  const result = await res.json();
  if (!res.ok)
    throw new Error(
      result.error?.details?.[0]?.message ||
        result.error?.message ||
        result.error ||
        result.message ||
        'Requête refusée',
    );
  return result;
}
export function logout() {
  sessionStorage.removeItem('studioToken');
  location.assign('/');
}
async function list(path) {
  const rows = [];
  for (let page = 1; ; page++) {
    const result = await api(path + '?limit=100&page=' + page);
    if (Array.isArray(result)) return result;
    rows.push(...result.data);
    if (!result.meta?.hasNextPage) return rows;
  }
}
export async function load() {
  const paths = ['products', 'users', 'roles', 'orders', 'payments', 'reviews', 'promotions', 'coupons', 'alerts'];
  const entries = await Promise.all(paths.map(async (path) => [path, await list(path)]));
  const [stats, scan, history, me] = await Promise.all([
    api('stats'),
    api('alerts/scan/status'),
    api('alerts/scan/history?limit=50'),
    api('auth/me'),
  ]);
  return { ...Object.fromEntries(entries), stats, scan: scan.data, history: history.data, me };
}
