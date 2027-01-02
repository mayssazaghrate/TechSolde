import { useState } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  ChartNoAxesCombined,
  ShoppingBag,
  Package,
  TicketPercent,
  Download,
  Plus,
  CalendarDays,
  TriangleAlert,
  CircleCheck,
  Wallet,
} from 'lucide-react';
import { money, date, label, state, ref } from './data';
import { buildStatsCsv } from '../../../../TechSolde-M3/TechSolde-M3/public/csv';

export function Export({ data }) {
  function download() {
    const rows = (items) => items.map((row) => ({ ...row, status: state(row) }));
    const csv = buildStatsCsv(rows(data.promotions), rows(data.coupons));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'techsolde-offres.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <button className="btn" title="Statistiques des promotions et coupons" onClick={download}>
      <Download /> Exporter les offres
    </button>
  );
}
export const Badge = ({ value }) => <span className={'badge ' + value}>{label(value)}</span>;
function Sales({ data }) {
  const [count, setCount] = useState(6);
  const [focus, hover] = useState(null);
  const now = new Date();
  const points = Array.from({ length: count }, (_, i) => {
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - count + i + 1, 1));
    const row = data.stats.monthlyRevenue.find((m) => m.month === day.toISOString().slice(0, 7));
    return {
      amount: row?.revenue || 0,
      month: day.toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' }),
    };
  });
  const max = Math.max(4, ...points.map((p) => p.amount));
  const step = 10 ** Math.floor(Math.log10(max / 4));
  const ceiling = Math.ceil(max / 4 / step) * 4 * step;
  const coords = points.map((p, i) => [(i * 560) / (count - 1), 180 - (168 * p.amount) / ceiling]);
  const path = coords.reduce((s, [x, y], i) => {
    if (!i) return 'M0 ' + y;
    const [px, py] = coords[i - 1],
      mid = (px + x) / 2;
    return s + ' C' + mid + ' ' + py + ' ' + mid + ' ' + y + ' ' + x + ' ' + y;
  }, '');
  const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact' });
  return (
    <article className="panel sales">
      <div className="panel-head">
        <div>
          <h3>Évolution des ventes</h3>
          <p>Chiffre d’affaires encaissé en DT</p>
        </div>
        <select
          aria-label="Période du graphique"
          value={count}
          onChange={(e) => {
            hover(null);
            setCount(Number(e.target.value));
          }}
        >
          {[3, 6, 12].map((n) => (
            <option key={n} value={n}>
              {n} derniers mois
            </option>
          ))}
        </select>
      </div>
      <div className="graph" onMouseLeave={() => hover(null)}>
        {[0, 1, 2, 3, 4].map((n) => (
          <div key={n} className="gridline" style={{ bottom: ((n * 168) / 4 / 180) * 100 + '%' }}>
            <span>{compact.format((ceiling * n) / 4)}</span>
          </div>
        ))}
        <svg viewBox="0 0 560 180" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="wash" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".24" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <path d={path + ' L560 180 H0Z'} fill="url(#wash)" />
          <path d={path} fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </svg>
        {coords.map(([x, y], i) => (
          <button
            key={i}
            aria-label={points[i].month + ' ' + money(points[i].amount)}
            className={'point ' + (i === (focus ?? count - 1) ? 'hot' : '')}
            style={{ left: (x / 560) * 100 + '%', top: (y / 180) * 100 + '%' }}
            onMouseEnter={() => hover(i)}
            onFocus={() => hover(i)}
            onBlur={() => hover(null)}
            onClick={() => hover(i)}
          >
            {focus === i && <b>{money(points[i].amount)}</b>}
          </button>
        ))}
        <div className="months">
          {points.map((p, i) => (
            <span key={i} style={{ left: (i / (count - 1)) * 100 + '%' }}>
              {count === 12 ? p.month.slice(0, 1) : p.month}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
function Distribution({ data, go }) {
  const {
    ordersByStatus: values,
    overview: { totalOrders: total },
  } = data.stats;
  const colors = {
    delivered: 'var(--chart)',
    shipped: '#c79954',
    paid: '#5f9c91',
    pending: '#9695c7',
    cancelled: '#d37a6c',
  };
  let position = 0;
  return (
    <article className="panel breakdown">
      <div className="panel-head">
        <h3>État des commandes</h3>
        <button className="icon" aria-label="Voir les commandes" onClick={() => go('/orders')}>
          <ArrowUpRight />
        </button>
      </div>
      <div className="ring-body">
        <div className="ring">
          <svg viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="50" stroke="var(--line)" />
            {Object.entries(colors).map(([k, color]) => {
              const percent = (values[k] * 100) / (total || 1);
              const offset = position;
              position += percent;
              return (
                <circle
                  key={k}
                  cx="60"
                  cy="60"
                  r="50"
                  pathLength="100"
                  stroke={color}
                  strokeDasharray={Math.max(0, percent - 0.7) + ' 100'}
                  strokeDashoffset={-offset}
                />
              );
            })}
          </svg>
          <div>
            <strong>{total}</strong>
            <p>Commandes</p>
          </div>
        </div>
        <div className="legend">
          {Object.entries(colors).map(([key, color]) => (
            <button key={key} onClick={() => go('/orders?filter=' + key)}>
              <i style={{ background: color }} />
              {label(key)}
              <b>{values[key]}</b>
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}
export default function Dashboard({ data, show, go }) {
  const { stats, products, coupons, orders } = data;
  const { overview: o } = stats;
  const alerts = data.alerts.filter((a) => a.isOpen).sort((a, b) => b.severityRank - a.severityRank);
  const cards = [
    [
      'Chiffre d’affaires',
      money(o.totalRevenue),
      ChartNoAxesCombined,
      o.paidOrdersCount + ' commandes encaissées',
      'payments',
    ],
    ['Commandes', o.totalOrders, ShoppingBag, stats.ordersByStatus.pending + ' en attente', 'orders'],
    ['Panier moyen', money(o.averageOrderValue), Wallet, 'Par commande réglée', 'orders'],
    [
      'Coupons actifs',
      coupons.filter((c) => state(c) === 'active').length,
      TicketPercent,
      coupons.reduce((n, c) => n + c.usedCount, 0) + ' utilisations',
      'coupons',
    ],
  ];
  return (
    <>
      <div className="headline">
        <div>
          <small>
            <CalendarDays />{' '}
            {new Date().toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </small>
          <h1>Vue d’ensemble</h1>
        </div>
        <div className="actions">
          <Export data={data} />
          <button className="btn primary" onClick={() => show('create', null, 'orders')}>
            <Plus />
            Nouvelle commande
          </button>
        </div>
      </div>
      <div className="metrics">
        {cards.map(([title, amount, Icon, caption, path]) => (
          <button key={title} onClick={() => go('/' + path)}>
            <div>
              <span className="symbol">
                <Icon />
              </span>
              {title}
              <ArrowUpRight className="arrow" />
            </div>
            <strong>{amount}</strong>
            <p>{caption}</p>
          </button>
        ))}
      </div>
      <div className="dash-grid">
        <Sales data={data} />
        <Distribution data={data} go={go} />
        <article className="panel recent">
          <div className="panel-head">
            <h3>Dernières commandes</h3>
            <button className="link" onClick={() => go('/orders')}>
              Tout voir <ArrowRight />
            </button>
          </div>
          {[...orders]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 5)
            .map((r) => (
              <button className="line" key={r._id} onClick={() => show('view', r, 'orders')}>
                <span className="avatar">{r.customerName.slice(0, 1)}</span>
                <span>
                  {r.customerName}
                  <em>
                    {ref(r)} · {date(r.createdAt)}
                  </em>
                </span>
                <Badge value={r.status} />
                <b>{money(r.totalAmount)}</b>
              </button>
            ))}
          {!orders.length && <p>Aucune commande pour le moment.</p>}
        </article>
        <article className="panel">
          <div className="panel-head">
            <h3>Alertes ouvertes</h3>
            <button className="link" onClick={() => go('/alerts')}>
              Toutes <ArrowRight />
            </button>
          </div>
          {alerts.slice(0, 4).map((a) => (
            <button className="line" key={a._id} onClick={() => show('view', a, 'alerts')}>
              <span className={'symbol ' + a.severity}>
                <TriangleAlert />
              </span>
              <span>
                {label(a.type)}
                <em>{a.relatedEntityLabel || a.title}</em>
              </span>
              <Badge value={a.severity} />
            </button>
          ))}
          {!alerts.length && (
            <p>
              <CircleCheck /> Aucune alerte ouverte.
            </p>
          )}
        </article>
        <article className="panel">
          <div className="panel-head">
            <h3>Produits les plus vendus</h3>
            <Package />
          </div>
          {stats.topProducts.map((r, i) => (
            <div className="line" key={r.productId}>
              <span className="rank">0{i + 1}</span>
              <span>
                {r.name || 'Produit retiré'}
                <em>{r.totalQuantitySold} unités</em>
              </span>
              <b>{money(r.totalRevenue)}</b>
            </div>
          ))}
          {!stats.topProducts.length && <p>Aucune vente.</p>}
        </article>
        <article className="panel">
          <div className="panel-head">
            <h3>Meilleurs clients</h3>
            <button className="link" onClick={() => go('/users')}>
              Comptes <ArrowRight />
            </button>
          </div>
          {stats.topCustomers.map((r) => (
            <div className="line" key={r.customerEmail}>
              <span>
                {r.customerName}
                <em>{r.ordersCount} commandes</em>
              </span>
              <b>{money(r.totalSpent)}</b>
            </div>
          ))}
          {!stats.topCustomers.length && <p>Aucun achat.</p>}
        </article>
      </div>
      <button className="panel line" onClick={() => go('/products?filter=lowStock')}>
        <Package />
        <span>
          Stock à surveiller · {products.filter((p) => p.stock <= 5).length} produits avec 5 unités ou moins
        </span>
        <ArrowRight />
      </button>
    </>
  );
}
