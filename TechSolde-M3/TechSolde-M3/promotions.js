import { createCrud } from './crud.js'
import {
  check,
  discountFields,
  discountOf,
  money,
  reference,
  round,
  text,
} from './validation.js'

function parse(data) {
  const { scope } = data
  check(['all', 'category', 'product'].includes(scope), 'Portée invalide')
  return {
    name: text(data.name, 'Nom', 120),
    scope,
    targetId:
      scope === 'all'
        ? null
        : reference(data.targetId, 'Identifiant du produit ou de la catégorie'),
    ...discountFields(data),
  }
}

function applies(promotion, item) {
  if (promotion.scope === 'all') return true
  const id = promotion.scope === 'product' ? item.productId : item.categoryId
  return promotion.targetId === String(id)
}

export async function createPromotions(db) {
  const crud = createCrud(db, 'promotions', parse)
  await crud.collection.createIndex({ id: 1 }, { unique: true })

  await crud.collection.createIndex({ code: 1 }, { unique: true })

  async function active() {
    const now = new Date()
    const items = await crud.collection
      .find({ active: 1, startsAt: { $lte: now }, endsAt: { $gt: now } })
      .sort({ id: 1 })
      .toArray()
    return items.map(crud.output)
  }

  // Applique à chaque produit la promotion la plus avantageuse, sans cumul
  async function price(data) {
    const { items } = data
    check(
      Array.isArray(items) && items.length >= 1 && items.length <= 100,
      'Liste de 1 à 100 produits requise',
    )
    const promotions = await active()
    return items.map((item) => {
      check(item && typeof item === 'object', 'Produit invalide')
      const productId = reference(item.productId, 'Identifiant du produit')
      const originalPrice = money(item.price, 'Prix')
      let best = null
      let discount = 0
      for (const promotion of promotions) {
        const value = discountOf(promotion, originalPrice)
        if (applies(promotion, item) && value > discount) {
          best = promotion
          discount = value
        }
      }
      return {
        productId,
        originalPrice,
        discount,
        finalPrice: round(originalPrice - discount),
        promotion: best && { id: best.id, name: best.name, endsAt: best.endsAt },
      }
    })
  }

  return { ...crud, active, price }
}
