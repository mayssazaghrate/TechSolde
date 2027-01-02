import test from 'node:test'
import assert from 'node:assert/strict'
import { buildStatsCsv } from './csv.js'

test('exports the dashboard statistics as a French CSV', () => {
  const csv = buildStatsCsv(
    [{ status: 'active' }, { status: 'scheduled' }, { status: 'active' }],
    [
      { status: 'active', usedCount: 2 },
      { status: 'expired', usedCount: 3 },
    ],
  )

  assert.equal(
    csv,
    '\uFEFF"Statistique";"Valeur"\r\n' +
      '"Promotions en cours";"2"\r\n' +
      '"Coupons en cours";"1"\r\n' +
      '"Coupons utilisés";"5"\r\n',
  )
})
