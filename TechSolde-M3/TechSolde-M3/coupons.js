import { createCrud } from './crud.js'
import {
  check,
  discountFields,
  discountOf,
  money,
  reference,
  round,
  statusOf,
  text,
} from './validation.js'

const refusals = {
  disabled: 'Coupon désactivé',
  scheduled: 'Coupon pas encore valable',
  expired: 'Coupon expiré',
  exhausted: 'Coupon épuisé',
}

function codeOf(value) {
  const code = text(value, 'Code', 20).toUpperCase()
  check(/^[A-Z0-9-]{3,20}$/.test(code), 'Code : 3 à 20 lettres, chiffres ou tirets')
  return code
}

function parse(data) {
  const maxUses = data.maxUses ?? null
  check(
    maxUses === null || (Number.isSafeInteger(maxUses) && maxUses >= 1),
    'Nombre maximal d’utilisations invalide',
  )
  return {
    code: codeOf(data.code),
    minAmount: money(data.minAmount ?? 0, 'Montant minimum'),
    maxUses,
    ...discountFields(data),
  }
}

export async function createCoupons(db) {
  const crud = createCrud(db, 'coupons', parse, { usedCount: 0 })
  const coupons = crud.collection
  const redemptions = db.collection('redemptions')
  await coupons.createIndex({ id: 1 }, { unique: true })
  await coupons.createIndex({ code: 1 }, { unique: true })
  await redemptions.createIndex({ couponId: 1, userId: 1 }, { unique: true })
  await redemptions.createIndex({ userId: 1, orderId: 1 }, { unique: true })

  const result = ({ code, amount, discount }) => ({
    code,
    amount,
    discount,
    total: round(amount - discount),
  })

  async function usable(data, userId) {
    const code = codeOf(data.code)
    const amount = money(data.amount, 'Montant', 0.001)
    const coupon = await coupons.findOne({ code })
    check(coupon, 'Coupon introuvable', 404)
    const status = statusOf(coupon)
    check(status === 'active', refusals[status], 409)
    check(
      amount >= coupon.minAmount,
      `Montant minimum de ${coupon.minAmount} DT requis`,
      409,
    )
    check(
      !(await redemptions.findOne({ couponId: coupon.id, userId })),
      'Coupon déjà utilisé',
      409,
    )
    return { coupon, code, amount, discount: discountOf(coupon, amount) }
  }

  return {
    ...crud,
    async update(id, data) {
      const { usedCount } = await crud.find(id)
      const { maxUses } = parse(data)
      check(
        maxUses === null || maxUses >= usedCount,
        `Coupon déjà utilisé ${usedCount} fois`,
        409,
      )
      return crud.update(id, data)
    },
    async remove(id) {
      await crud.find(id)
      const { deletedCount } = await coupons.deleteOne({ id, usedCount: 0 })
      check(deletedCount, 'Coupon déjà utilisé : désactivez-le', 409)
    },
    async validate(data, user) {
      return result(await usable(data, user.id))
    },
    async redeem(data, user) {
      const orderId = reference(data.orderId, 'Identifiant de commande')
      const previous = await redemptions.findOne({ userId: user.id, orderId })
      if (previous) {
        check(
          previous.code === codeOf(data.code) && previous.amount === data.amount,
          'Un coupon est déjà appliqué à cette commande',
          409,
        )
        return result(previous)
      }
      const { coupon, code, amount, discount } = await usable(data, user.id)
      const redemption = {
        couponId: coupon.id,
        userId: user.id,
        orderId,
        code,
        amount,
        discount,
        usedAt: new Date(),
      }
      // Les index uniques bloquent deux utilisations simultanées
      await redemptions.insertOne(redemption)
      const limit = coupon.maxUses != null ? { usedCount: { $lt: coupon.maxUses } } : {}
      const { modifiedCount } = await coupons.updateOne(
        { id: coupon.id, active: 1, updatedAt: coupon.updatedAt, endsAt: { $gt: new Date() }, ...limit },
        { $inc: { usedCount: 1 } },
      )
      if (!modifiedCount) {
        await redemptions.deleteOne({ _id: redemption._id })
        check(false, refusals.exhausted, 409)
      }
      return result(redemption)
    },
    // Rend le coupon au client après l’annulation de sa commande
    async release(data) {
      const orderId = reference(data.orderId, 'Identifiant de commande')
      check(Number.isSafeInteger(data.userId), 'Identifiant utilisateur invalide')
      const redemption = await redemptions.findOneAndDelete({
        userId: data.userId,
        orderId,
      })
      check(redemption, 'Aucun coupon pour cette commande', 404)
      await coupons.updateOne(
        { id: redemption.couponId },
        { $inc: { usedCount: -1 } },
      )
      return { code: redemption.code, released: true }
    },
  }
}
