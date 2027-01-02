import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Pencil,
  Trash2,
  Calculator,
  Search,
  ChevronLeft,
  ChevronRight,
  ScanLine,
  CheckCheck,
  RotateCcw,
  CircleCheck,
  Info,
  Power,
  ArrowUpRight,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, sections, name, date, money, ref, label, id, state, discount } from './data';
import { Badge, Export } from './Dashboard';

const pair = (title, sub) => (
  <div className="pair">
    {title}
    <em>{sub}</em>
  </div>
);
const code = (value) => <code>{value}</code>;
function columns(page, data) {
  const status = ['État', (r) => <Badge value={state(r)} />];
  const usage = [
    'Utilisations',
    (r) => (
      <div>
        {r.usedCount} / {r.usageLimit ?? '∞'}
        {r.usageLimit > 0 && <progress value={r.usedCount} max={r.usageLimit} />}
      </div>
    ),
  ];
  return {
    products: [
      ['Produit', (r) => pair(r.name, r.category)],
      ['Prix', (r) => money(r.price)],
      ['Stock', (r) => r.stock],
      [
        'Note',
        (r) =>
          r.numReviews ? (
            <>
              ★ {r.averageRating} ({r.numReviews})
            </>
          ) : (
            '—'
          ),
      ],
      status,
    ],
    users: [
      ['Utilisateur', (r) => pair(r.name, r.email)],
      ['Rôle', (r) => r.role],
      ['Identifiant', (r) => 'M1 · ' + r.id],
      status,
    ],
    roles: [
      ['Rôle', (r) => pair(r.name, r.id <= 2 ? 'Rôle système' : 'Personnalisé')],
      ['Membres', (r) => data.users.filter((u) => u.roleId === r.id).length],
    ],
    orders: [
      ['Commande', (r) => pair(ref(r), date(r.createdAt))],
      ['Client', (r) => pair(r.customerName, r.customerEmail)],
      ['Articles', (r) => r.items.reduce((n, l) => n + l.quantity, 0)],
      ['Total', (r) => money(r.totalAmount)],
      status,
    ],
    payments: [
      ['Paiement', (r) => pair(r.transactionId, date(r.createdAt))],
      ['Commande', (r) => (r.order ? ref(r.order) : 'Retirée')],
      ['Mode', (r) => label(r.method)],
      ['Montant', (r) => money(r.amount)],
      status,
    ],
    reviews: [
      ['Acheteur', (r) => pair(r.customerName, date(r.createdAt))],
      ['Produit', (r) => r.product?.name],
      ['Note', (r) => <span className="stars">{'★'.repeat(r.rating)}</span>],
      ['Avis', (r) => r.comment],
    ],
    promotions: [
      ['Promotion', (r) => pair(r.title, r.code)],
      ['Remise', discount],
      ['Portée', (r) => label(r.scope)],
      ['Échéance', (r) => date(r.endDate)],
      status,
    ],
    coupons: [
      ['Coupon', (r) => code(r.code)],
      ['Remise', discount],
      usage,
      ['Échéance', (r) => date(r.expirationDate)],
      status,
    ],
    alerts: [
      [
        'Alerte',
        (r) =>
          pair(r.source === 'manual' ? r.title : label(r.type), r.relatedEntityLabel || date(r.createdAt, true)),
      ],
      ['Priorité', (r) => <Badge value={r.severity} />],
      ['Origine', (r) => label(r.source)],
      status,
    ],
    history: [
      ['Démarrage', (r) => pair(date(r.startedAt, true), label(r.trigger))],
      ['Durée', (r) => r.durationMs + ' ms'],
      ['Détections', (r) => r.conditionsFound],
      ['Créées', (r) => r.created],
      ['Résolues', (r) => r.autoResolved],
      status,
    ],
  }[page];
}

const createText = {
  orders: 'Nouvelle commande',
  products: 'Nouveau produit',
  payments: 'Nouveau paiement',
  users: 'Nouvel utilisateur',
  roles: 'Nouveau rôle',
  reviews: 'Nouvel avis',
  alerts: 'Nouvelle alerte',
  promotions: 'Nouvelle promotion',
  coupons: 'Nouveau coupon',
};
export default function Records({ page, data, show, refresh, go }) {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState(params.get('filter') || '');
  const [priority, setPriority] = useState(''),
    [type, setType] = useState(''),
    [source, setSource] = useState('');
  const [sort, setSort] = useState(page === 'alerts' ? 'priority' : 'recent');
  const [index, setIndex] = useState(0),
    [scanning, setScanning] = useState(false);
  const [title, Icon, group] = sections[page];
  const offers = ['promotions', 'coupons'].includes(page),
    alerts = page === 'alerts',
    history = page === 'history';
  const items = data[page],
    cols = columns(page, data);
  const statuses = [...new Set(items.map(state))];
  const rows = items
    .filter((r) => {
      if (filter && !(filter === 'open' ? r.isOpen : filter === 'lowStock' ? r.stock <= 5 : state(r) === filter))
        return false;
      if ((type && type !== r.type) || (priority && priority !== r.severity) || (source && source !== r.source))
        return false;
      return JSON.stringify(r).toLowerCase().includes(search.trim().toLowerCase());
    })
    .sort((a, b) => {
      if (sort === 'priority') return Number(b.isOpen) - Number(a.isOpen) || b.severityRank - a.severityRank;
      const time = (r) => Date.parse(r.createdAt || r.startedAt) || r.id;
      return (time(b) - time(a)) * (sort === 'recent' ? 1 : -1);
    });
  const count = Math.max(1, Math.ceil(rows.length / 10)),
    current = Math.min(index, count - 1);
  const chooser = (caption, value, set, values) => (
    <select
      aria-label={caption}
      value={value}
      onChange={(e) => {
        set(e.target.value);
        setIndex(0);
      }}
    >
      <option value="">{caption}</option>
      {values.map((v) => (
        <option key={v} value={v}>
          {v === 'open' ? 'Ouvertes' : label(v)}
        </option>
      ))}
    </select>
  );
  async function scan() {
    setScanning(true);
    try {
      const { data: r } = await api('alerts/scan', 'POST', {});
      toast.success(
        r.conditionsFound + ' détections · ' + r.created + ' nouvelles · ' + r.autoResolved + ' résolues',
      );
    } catch (e) {
      toast.error(e.message);
    } finally {
      await refresh();
      setScanning(false);
    }
  }
  const button = (text, Symbol, kind, r) => (
    <button
      aria-label={text + ' · ' + name(r)}
      title={text}
      className={'icon ' + kind}
      onClick={() => show(kind, r)}
    >
      <Symbol />
    </button>
  );
  return (
    <>
      <div className="headline">
        <div>
          <small>
            <Icon />{' '}
            {group ||
              (offers || alerts || history ? 'Offres et suivi' : page === 'roles' ? 'Administration' : 'Boutique')}
          </small>
          <h1>{title}</h1>
        </div>
        <div className="actions">
          {offers && <Export data={data} />}
          {(alerts || history) && (
            <button className="btn" onClick={scan} disabled={scanning}>
              <ScanLine className={scanning ? 'spin' : ''} />
              {scanning ? 'Analyse…' : 'Lancer un scan'}
            </button>
          )}
          {!history && (
            <button className="btn primary" onClick={() => show('create')}>
              <Plus />
              {createText[page]}
            </button>
          )}
        </div>
      </div>
      {alerts && (
        <div className="metrics compact">
          {[
            ['open', 'Ouvertes'],
            ['critical', 'Critiques ouvertes'],
            ['acknowledged', 'Prises en charge'],
            ['resolved', 'Résolues'],
          ].map(([k, v]) => (
            <button
              key={k}
              onClick={() => {
                setPriority(k === 'critical' ? k : '');
                setFilter(k === 'critical' ? 'open' : k);
                setIndex(0);
                setSearch('');
                setType('');
                setSource('');
              }}
            >
              <div>{v}</div>
              <strong>
                {
                  items.filter((r) =>
                    k === 'open' ? r.isOpen : k === 'critical' ? r.severity === k && r.isOpen : r.status === k,
                  ).length
                }
              </strong>
            </button>
          ))}
        </div>
      )}
      {(alerts || history) && (
        <div className="panel ribbon">
          <span>
            <ScanLine />{' '}
            {data.scan.autoScanIntervalMinutes
              ? 'Toutes les ' + data.scan.autoScanIntervalMinutes + ' min'
              : 'Scan manuel'}{' '}
            · Dernier passage {date(data.scan.lastScan?.finishedAt, true)}
          </span>
          <button onClick={() => show('rules')} className="link">
            Règles de détection <Info />
          </button>
          {alerts && (
            <button className="link" onClick={() => go('/history')}>
              Historique <ArrowUpRight />
            </button>
          )}
        </div>
      )}
      <article className="panel list">
        <div className="tools">
          <div className="find">
            <Search />
            <input
              aria-label="Filtrer les résultats"
              placeholder="Filtrer les résultats…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setIndex(0);
              }}
            />
          </div>
          {alerts && (
            <>
              {chooser('Priorité', priority, setPriority, ['critical', 'high', 'medium', 'low'])}
              {chooser('Type', type, setType, [...data.scan.rules.map((r) => r.type), 'custom'])}
              {chooser('Origine', source, setSource, ['manual', 'promotion', 'coupon'])}
            </>
          )}
          {!['roles', 'reviews'].includes(page) &&
            chooser('Tous les états', filter, setFilter, [
              ...new Set([...(alerts ? ['open'] : []), ...statuses, ...(filter ? [filter] : [])]),
            ])}
          <select aria-label="Tri" value={sort} onChange={(e) => setSort(e.target.value)}>
            {alerts && <option value="priority">Urgence</option>}
            <option value="recent">Plus récents</option>
            <option value="old">Plus anciens</option>
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {cols.map(([k]) => (
                  <th key={k}>{k}</th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(current * 10, current * 10 + 10).map((r) => (
                <tr key={id(r)}>
                  {cols.map(([k, value]) => (
                    <td data-title={k} key={k} onClick={() => show('view', r)}>
                      {value(r)}
                    </td>
                  ))}
                  <td>
                    <div className="actions">
                      {button('Consulter', Eye, 'view', r)}
                      {offers && button('Simuler', Calculator, 'quote', r)}
                      {alerts && r.status === 'new' && button('Prendre en charge', CircleCheck, 'acknowledge', r)}
                      {alerts &&
                        (r.isOpen
                          ? button('Résoudre', CheckCheck, 'resolve', r)
                          : button('Rouvrir', RotateCcw, 'reopen', r))}
                      {page === 'users' &&
                        r.id !== data.me.id &&
                        button(r.active ? 'Désactiver' : 'Activer', Power, 'toggle', r)}
                      {!history && !(page === 'roles' && r.id <= 2) && (
                        <>
                          {button('Modifier', Pencil, 'edit', r)}
                          {!(page === 'users' && r.id === data.me.id) && button('Supprimer', Trash2, 'delete', r)}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <div className="loading">Aucun résultat</div>}
        <div className="pagination">
          <p>
            {rows.length} résultat{rows.length !== 1 ? 's' : ''}
            {history ? ' · 50 derniers scans' : ''}
          </p>
          <button
            className="icon"
            aria-label="Page précédente"
            disabled={!current}
            onClick={() => setIndex(current - 1)}
          >
            <ChevronLeft />
          </button>{' '}
          {current + 1} / {count}{' '}
          <button
            className="icon"
            aria-label="Page suivante"
            disabled={current >= count - 1}
            onClick={() => setIndex(current + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </article>
    </>
  );
}
