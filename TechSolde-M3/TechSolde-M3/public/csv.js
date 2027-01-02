const cell = (value) => `"${String(value).replaceAll('"', '""')}"`

export function buildStatsCsv(promotions, coupons) {
  const active = (items) => items.filter((item) => item.status === 'active').length
  const uses = coupons.reduce((sum, coupon) => sum + coupon.usedCount, 0)
  const rows = [
    ['Statistique', 'Valeur'],
    ['Promotions en cours', active(promotions)],
    ['Coupons en cours', active(coupons)],
    ['Coupons utilisés', uses],
  ]

  return (
    '\uFEFF' +
    rows.map((row) => row.map(cell).join(';')).join('\r\n') +
    '\r\n'
  )
}
