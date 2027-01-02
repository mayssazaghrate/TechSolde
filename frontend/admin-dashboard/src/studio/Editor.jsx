import { useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2, Calculator, CircleAlert, Check } from 'lucide-react';
import { api, money, label, id, name, ref as number, date, state, discount, sections } from './data';
import BasketPrice from './BasketPrice';
import { Badge } from './Dashboard';

const modes = {
  create: 'Créer',
  edit: 'Modifier',
  delete: 'Supprimer',
  view: 'Détails',
  quote: 'Simuler une remise',
  rules: 'Règles de détection',
  toggle: 'Changer l’accès',
  resolve: 'Résoudre',
  acknowledge: 'Prendre en charge',
  reopen: 'Rouvrir',
};
const orderOptions = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};
const paymentOptions = { pending: ['completed', 'failed'], completed: ['refunded'], failed: [], refunded: [] };
const localTime = (value) => {
  const d = new Date(value);
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const emptyLine = () => ({ product: '', quantity: 1 });
const methods = ['credit_card', 'paypal', 'bank_transfer', 'cash_on_delivery'];

function Details({ resource: r, row: x, data }) {
  const common = { Création: date(x.createdAt, true), Identifiant: id(x) };
  let info = {};
  if (r === 'roles')
    info = {
      Nom: x.name,
      Membres: data.users
        .filter((u) => u.roleId === x.id)
        .map((u) => u.name)
        .join(', '),
    };
  if (r === 'users') info = { Nom: x.name, Adresse: x.email, Rôle: x.role, État: label(state(x)) };
  if (r === 'reviews')
    info = { Client: x.customerName, Produit: x.product?.name, Note: x.rating + '/5', Commentaire: x.comment };
  if (r === 'products')
    info = {
      Nom: x.name,
      Catégorie: x.category,
      Description: x.description,
      Prix: money(x.price),
      Stock: x.stock,
      'Note moyenne': x.averageRating,
      'Nombre d’avis': x.numReviews,
    };
  if (r === 'orders')
    info = {
      Client: x.customerName,
      Adresse: x.customerEmail,
      État: label(x.status),
      'Sous-total remisé': money(x.subtotal),
      Coupon: x.couponCode,
      Remise: money(x.discountAmount),
      Livraison: money(x.shippingFee),
      Total: money(x.totalAmount),
    };
  if (r === 'payments')
    info = {
      Transaction: x.transactionId,
      Commande: x.order && number(x.order),
      Mode: label(x.method),
      Montant: money(x.amount),
      État: label(x.status),
    };
  if (r === 'promotions' || r === 'coupons')
    info = {
      Nom: x.title,
      Code: x.code,
      Description: x.description,
      Remise: discount(x),
      État: label(state(x)),
      Début: date(x.startDate, true),
      Fin: date(x.endDate || x.expirationDate, true),
      Portée: label(x.scope),
      Cible: data.products.find((p) => p._id === x.targetId)?.name || x.targetId,
      Minimum: r === 'coupons' ? money(x.minAmount) : null,
      Utilisations: r === 'coupons' ? x.usedCount + ' / ' + (x.usageLimit ?? '∞') : null,
    };
  if (r === 'alerts') {
    const d = x.details || {};
    const observations = {
      coupon_usage:
        d.usedCount + ' utilisations sur ' + d.usageLimit + ' (' + d.percentUsed + ' %). Vérifier le plafond.',
      high_discount: 'Remise de ' + d.discountValue + ' %, seuil de contrôle de ' + d.threshold + ' %.',
      promotion_expired_active: 'Offre encore activée après la date de fin du ' + date(d.expiredAt, true) + '.',
      promotion_expiring: 'Promotion valable jusqu’au ' + date(d.expiresAt, true) + '.',
      coupon_expiring: 'Coupon valable jusqu’au ' + date(d.expiresAt, true) + '.',
    };
    info = {
      Titre: x.source === 'manual' ? x.title : x.relatedEntityLabel,
      Description: observations[x.type] || x.description,
      Priorité: label(x.severity),
      État: label(x.status),
      Type: label(x.type),
      Source: label(x.source),
      Offre: x.relatedEntityLabel,
      Notes: x.notes,
      'Dernière détection': date(x.lastDetectedAt, true),
      'Prise en charge': date(x.acknowledgedAt, true),
      Résolution: date(x.resolvedAt, true),
      Motif: x.autoResolved ? 'Condition disparue au dernier contrôle.' : x.resolutionReason || null,
    };
  }
  if (r === 'history')
    info = {
      Début: date(x.startedAt, true),
      Fin: date(x.finishedAt, true),
      État: label(x.status),
      Déclenchement: label(x.trigger),
      Promotions: x.promotionsChecked,
      Coupons: x.couponsChecked,
      Détections: x.conditionsFound,
      Créées: x.created,
      Actualisées: x.updated,
      Inchangées: x.unchanged,
      Ignorées: x.suppressed,
      Résolues: x.autoResolved,
      Erreur: x.error,
    };
  return (
    <>
      {x.items?.map((line, i) => (
        <div className="line" key={i}>
          <span>
            {line.quantity} × {line.product?.name || 'Produit retiré'}
            <em>{line.promotion}</em>
          </span>
          <b>{money(line.price * line.quantity)}</b>
        </div>
      ))}
      <dl>
        {Object.entries({ ...info, ...common })
          .filter(([, v]) => v != null && v !== '' && v !== '—')
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
    </>
  );
}

export default function Editor({ kind, resource: r, row, data, close, done, show }) {
  const dialog = useRef(),
    editing = kind === 'edit',
    creating = kind === 'create',
    x = row || {};
  const coupon = r === 'coupons',
    offer = coupon || r === 'promotions';
  const related = x.relatedEntityType === 'coupon' ? 'coupons' : 'promotions';
  const linked = data[related].find((a) => a._id === x.relatedEntityId);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [quote, setQuote] = useState(null);
  const [values, change] = useState(() => ({
    isActive: true,
    scope: 'all',
    discountType: 'percentage',
    roleId: 2,
    severity: 'medium',
    rating: 5,
    method: methods[0],
    ...x,
    subtotal: 100,
    startDate: localTime(x.startDate || Date.now()),
    endDate: localTime(x.endDate || x.expirationDate || Date.now() + 7 * 86400000),
    ...(creating && r === 'payments' && { status: 'completed' }),
    ...(creating && r === 'orders' && { items: [emptyLine()] }),
  }));
  const set = (key, v) => {
    change((old) => ({ ...old, [key]: v, ...(key === 'scope' ? { targetId: '' } : {}) }));
    setError('');
    setQuote(null);
  };
  useEffect(() => {
    dialog.current.showModal();
    return () => dialog.current?.close();
  }, []);
  const field = (key, caption, type = 'text', opts = {}) => (
    <label>
      {caption}
      <input type={type} required value={values[key] ?? ''} onChange={(e) => set(key, e.target.value)} {...opts} />
    </label>
  );
  const select = (key, caption, options, optional = false) => (
    <label>
      {caption}
      <select
        aria-label={caption}
        required={!optional}
        value={values[key] ?? ''}
        onChange={(e) => set(key, e.target.value)}
      >
        <option value="">{optional ? 'Aucun' : 'Choisir…'}</option>
        {options.map((o) =>
          Array.isArray(o) ? (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ) : (
            <option key={o} value={o}>
              {label(o)}
            </option>
          ),
        )}
      </select>
    </label>
  );
  const area = (key, caption) => (
    <label className="wide">
      {caption}
      <textarea maxLength="1000" value={values[key] || ''} onChange={(e) => set(key, e.target.value)} />
    </label>
  );
  const priceOptions = { min: 0, step: 0.001 };
  const products = data.products.map((p) => [p._id, p.name]);
  const clients = data.users.filter((u) => u.active).map((u) => [u.id, u.name]);
  function inputs() {
    if (offer)
      return (
        <>
          {!coupon && field('title', 'Nom de la promotion')}
          {field('code', 'Code', 'text', { maxLength: coupon ? 20 : 40, minLength: coupon ? 3 : 1 })}
          {select('discountType', 'Type de remise', ['percentage', 'fixed'])}
          {field('discountValue', values.discountType === 'percentage' ? 'Remise (%)' : 'Remise (DT)', 'number', {
            ...priceOptions,
            min: 0.001,
            max: values.discountType === 'percentage' ? 100 : 1000000,
          })}
          {coupon ? (
            <>
              {field('minAmount', 'Minimum (DT)', 'number', { ...priceOptions, required: false })}
              {field('usageLimit', 'Quota (vide = illimité)', 'number', { min: 1, required: false })}
              {field('usedCount', 'Utilisations', 'number', { min: 0, required: false })}
            </>
          ) : (
            <>
              {select('scope', 'Portée', ['all', 'product', 'category'])}
              {values.scope === 'product' && select('targetId', 'Produit', products)}
              {values.scope === 'category' &&
                select(
                  'targetId',
                  'Catégorie',
                  [...new Set(data.products.map((p) => p.category))].map((c) => [c, c]),
                )}
            </>
          )}
          {field('startDate', 'Début', 'datetime-local')}
          {field('endDate', 'Fin', 'datetime-local')}
          {area('description', 'Description')}
          <label className="check wide">
            <input type="checkbox" checked={values.isActive} onChange={(e) => set('isActive', e.target.checked)} />{' '}
            Offre activée
          </label>
        </>
      );
    if (r === 'users')
      return (
        <>
          {field('name', 'Nom complet')}
          {field('email', 'Adresse e-mail', 'email')}
          {select(
            'roleId',
            'Rôle',
            data.roles.map((a) => [a.id, a.name]),
          )}
          {creating
            ? field('password', 'Mot de passe', 'password', { minLength: 8, autoComplete: 'new-password' })
            : select('active', 'Accès', [
                [1, 'Actif'],
                [0, 'Suspendu'],
              ])}
        </>
      );
    if (r === 'roles') return field('name', 'Nom du rôle');
    if (r === 'products')
      return (
        <>
          {field('name', 'Produit')}
          {field('category', 'Catégorie')}
          {field('price', 'Prix (DT)', 'number', priceOptions)}
          {field('stock', 'Stock', 'number', { min: 0 })}
          {area('description', 'Description')}
        </>
      );
    if (r === 'reviews')
      return (
        <>
          {creating && (
            <>
              {select('user', 'Acheteur', clients)}
              {select('product', 'Produit livré', products)}
              <p className="wide">Un seul avis par produit et par acheteur, après livraison.</p>
            </>
          )}
          {select(
            'rating',
            'Note',
            [1, 2, 3, 4, 5].map((n) => [n, '★'.repeat(n)]),
          )}
          {area('comment', 'Commentaire')}
        </>
      );
    if (r === 'orders' && editing)
      return (
        <>
          {field('customerName', 'Nom du client')}
          {field('customerEmail', 'E-mail', 'email')}
          {select('status', 'État', [x.status, ...orderOptions[x.status]])}
        </>
      );
    if (r === 'orders')
      return (
        <>
          {select('user', 'Client', clients)}
          {select(
            'couponCode',
            'Coupon',
            data.coupons.filter((c) => state(c) === 'active').map((c) => [c.code, c.code + ' · ' + discount(c)]),
            true,
          )}
          {values.items.map((line, index) => {
            const update = (patch) =>
              set(
                'items',
                values.items.map((item, n) => (index === n ? { ...item, ...patch } : item)),
              );
            return (
              <div className="basket wide" key={index}>
                <label>
                  Produit
                  <select required value={line.product} onChange={(e) => update({ product: e.target.value })}>
                    <option value="">Choisir…</option>
                    {data.products.map((p) => (
                      <option key={p._id} value={p._id} disabled={!p.stock}>
                        {p.name} · {money(p.price)} ({p.stock})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Quantité
                  <input
                    type="number"
                    required
                    min="1"
                    value={line.quantity}
                    onChange={(e) => update({ quantity: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  aria-label="Retirer la ligne"
                  disabled={values.items.length === 1}
                  onClick={() =>
                    set(
                      'items',
                      values.items.filter((_, i) => i !== index),
                    )
                  }
                >
                  <Trash2 />
                </button>
              </div>
            );
          })}
          <button type="button" className="link" onClick={() => set('items', [...values.items, emptyLine()])}>
            <Plus />
            Ajouter un produit
          </button>
          <BasketPrice values={values} products={data.products} />
          <p className="wide">
            Meilleure promotion par article, puis coupon. Livraison offerte dès 100 DT après promotions, sinon 10
            DT.
          </p>
        </>
      );
    if (r === 'payments')
      return (
        <>
          {creating &&
            select(
              'order',
              'Commande',
              data.orders
                .filter((o) => o.status === 'pending')
                .map((o) => [o._id, number(o) + ' · ' + o.customerName + ' · ' + money(o.totalAmount)]),
            )}
          {select('method', 'Mode de paiement', methods)}
          {select(
            'status',
            'État',
            creating ? ['pending', 'completed', 'failed'] : [x.status, ...paymentOptions[x.status]],
          )}
        </>
      );
    if (r === 'alerts')
      return (
        <>
          {creating || x.source === 'manual' ? (
            <>
              {field('title', 'Titre', 'text', { minLength: 3, maxLength: 150 })}
              {select('severity', 'Priorité', ['low', 'medium', 'high', 'critical'])}
              {select(
                'relatedEntityId',
                'Offre associée',
                [...data.promotions, ...data.coupons].map((a) => [a._id, a.code]),
                true,
              )}
              {area('description', 'Description')}
            </>
          ) : (
            <p className="wide">Alerte automatique · {x.relatedEntityLabel}</p>
          )}
          {area('notes', 'Notes internes')}
        </>
      );
  }
  function payload() {
    const v = values;
    if (offer)
      return {
        code: v.code,
        title: v.title,
        description: v.description,
        discountType: v.discountType,
        discountValue: Number(v.discountValue),
        isActive: v.isActive,
        startDate: new Date(v.startDate),
        ...(coupon
          ? {
              expirationDate: new Date(v.endDate),
              usageLimit: v.usageLimit ? Number(v.usageLimit) : null,
              minAmount: Number(v.minAmount || 0),
              ...(Number(v.usedCount || 0) !== x.usedCount && { usedCount: Number(v.usedCount || 0) }),
            }
          : { endDate: new Date(v.endDate), scope: v.scope, targetId: v.scope === 'all' ? null : v.targetId }),
      };
    if (r === 'products')
      return {
        name: v.name,
        price: Number(v.price),
        stock: Number(v.stock),
        category: v.category,
        description: v.description,
      };
    if (r === 'users')
      return {
        name: v.name,
        email: v.email,
        roleId: Number(v.roleId),
        ...(editing ? { active: Number(v.active) } : { password: v.password }),
      };
    if (r === 'roles') return { name: v.name };
    if (r === 'orders')
      return editing
        ? { status: v.status, customerName: v.customerName, customerEmail: v.customerEmail }
        : {
            user: Number(v.user),
            couponCode: v.couponCode,
            items: v.items.map((l) => ({ ...l, quantity: Number(l.quantity) })),
          };
    if (r === 'payments') return { method: v.method, status: v.status, ...(creating && { order: v.order }) };
    if (r === 'reviews')
      return {
        rating: Number(v.rating),
        comment: v.comment,
        ...(creating && { user: Number(v.user), product: v.product }),
      };
    if (r === 'alerts') {
      if (editing && x.source !== 'manual') return { notes: v.notes || '' };
      const link = [...data.coupons, ...data.promotions].find((a) => a._id === v.relatedEntityId);
      return {
        title: v.title,
        severity: v.severity,
        description: v.description,
        notes: v.notes,
        relatedEntityType: link ? (link.title ? 'promotion' : 'coupon') : null,
        relatedEntityId: link?._id ?? null,
        relatedEntityLabel: link?.code || '',
      };
    }
  }
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const path = r + '/' + id(x);
    try {
      if (kind === 'quote') {
        const redeem = quote && coupon;
        const result = await api(r + (redeem ? '/redeem' : '/preview'), 'POST', {
          code: x.code,
          subtotal: Number(values.subtotal),
        });
        if (!redeem) {
          setQuote(result.data);
          return;
        }
        await done('Coupon utilisé · Total ' + money(result.data.total));
        return;
      }
      if (kind === 'delete') await api(path, 'DELETE');
      else if (kind === 'toggle') await api(path, 'PATCH', { active: 1 - x.active });
      else if (creating || editing) await api(creating ? r : path, creating ? 'POST' : 'PUT', payload());
      else await api(path + '/' + kind, 'PATCH', kind === 'resolve' ? { reason: values.reason || '' } : {});
      await done('Modification enregistrée');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === dialog && !busy) close();
      }}
      aria-labelledby="editor-title"
    >
      <form onSubmit={submit}>
        <div className="panel-head">
          <div>
            <small>{sections[r][3] || sections[r][0]}</small>
            <h2 id="editor-title">{modes[kind]}</h2>
          </div>
          <button type="button" className="icon" disabled={busy} onClick={close} aria-label="Fermer">
            <X />
          </button>
        </div>
        {kind === 'view' ? (
          <Details resource={r} row={x} data={data} />
        ) : kind === 'rules' ? (
          data.scan.rules.map((rule) => (
            <div className="line" key={rule.type}>
              <span>
                {label(rule.type)}
                <em>
                  {rule.description} · {data.alerts.filter((a) => a.type === rule.type && a.isOpen).length}{' '}
                  ouvertes
                </em>
              </span>
              <Badge value={rule.enabled ? 'active' : 'disabled'} />
            </div>
          ))
        ) : kind === 'quote' ? (
          <>
            <h3>
              {x.code} · {discount(x)}
            </h3>
            {field('subtotal', 'Sous-total (DT)', 'number', { step: 0.001, min: 0.001 })}
            {quote && (
              <div className="estimate">
                Économie de {money(quote.discountAmount)}
                <h2>Total {money(quote.total)}</h2>
                {coupon && (
                  <p>
                    {quote.remainingUses ?? '∞'} utilisations restantes. Confirmer consommera une utilisation hors
                    commande.
                  </p>
                )}
              </div>
            )}
          </>
        ) : editing || creating ? (
          <div className="fields">{inputs()}</div>
        ) : (
          <>
            <h3>{name(x)}</h3>
            {kind === 'delete' && <p>Cette suppression est définitive.</p>}
            {kind === 'resolve' &&
              field('reason', 'Motif de résolution', 'text', { maxLength: 300, required: false })}
          </>
        )}
        {error && (
          <p role="alert">
            <CircleAlert />
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={close}>
            {['rules', 'view'].includes(kind) ? 'Fermer' : 'Annuler'}
          </button>
          {kind === 'view' && r === 'alerts' && linked && (
            <button type="button" className="btn primary" onClick={() => show('edit', linked, related)}>
              Modifier l’offre
            </button>
          )}
          {kind === 'view' && offer && (
            <button type="button" className="btn primary" onClick={() => show('quote', x, r)}>
              <Calculator />
              Simuler
            </button>
          )}
          {!['view', 'rules'].includes(kind) && !(kind === 'quote' && quote && !coupon) && (
            <button className={'btn ' + (kind === 'delete' ? 'destroy' : 'primary')} disabled={busy}>
              <Check />
              {busy
                ? 'En cours…'
                : kind === 'quote'
                  ? quote
                    ? 'Utiliser une fois'
                    : 'Calculer'
                  : editing
                    ? 'Enregistrer'
                    : modes[kind]}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}
