export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}

export function check(condition, message, status = 400) {
  if (!condition) fail(message, status)
}

export function text(value, label, max = 80) {
  check(typeof value === 'string' && value.trim(), label + ' requis')
  check(value.trim().length <= max, label + ' trop long')
  return value.trim()
}

// Identifiant externe, accepté sous forme de nombre ou de texte
export function reference(value, label) {
  return text(typeof value === 'number' ? String(value) : value, label)
}

// Montant en dinars, avec trois décimales au maximum
export function money(value, label, min = 0) {
  check(
    typeof value === 'number' && value >= min && value <= 1_000_000,
    label + ' invalide',
  )
  check(round(value) === value, label + ' : trois décimales maximum')
  return value
}

export function round(value) {
  return Math.round(value * 1000) / 1000
}

function date(value, label) {
  const result = new Date(typeof value === 'string' ? value : NaN)
  check(!Number.isNaN(result.getTime()), label + ' invalide')
  return result
}

// Champs communs aux promotions et aux coupons
export function discountFields(data) {
  check(['percent', 'fixed'].includes(data.type), 'Type de remise invalide')
  const value = money(data.value, 'Valeur', 0.001)
  check(data.type === 'fixed' || value <= 100, 'Pourcentage supérieur à 100')
  const startsAt = date(data.startsAt, 'Date de début')
  const endsAt = date(data.endsAt, 'Date de fin')
  check(endsAt > startsAt, 'La date de fin doit suivre la date de début')
  const active = data.active ?? 1
  check([0, 1].includes(active), 'Statut invalide')
  return { type: data.type, value, startsAt, endsAt, active }
}

// La remise ne dépasse jamais le montant de départ
export function discountOf({ type, value }, amount) {
  return Math.min(amount, round(type === 'percent' ? (amount * value) / 100 : value))
}

export function statusOf(item, now = new Date()) {
  if (!item.active) return 'disabled'
  if (now < item.startsAt) return 'scheduled'
  if (now >= item.endsAt) return 'expired'
  if (item.maxUses && item.usedCount >= item.maxUses) return 'exhausted'
  return 'active'
}
