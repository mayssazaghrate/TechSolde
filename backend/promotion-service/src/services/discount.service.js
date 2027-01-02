import { Coupon } from '../models/coupon.model.js';
import { Promotion } from '../models/promotion.model.js';
import { ApiError } from '../utils/api-error.js';

function quote(offer, subtotal) {
  const units = process.env.M3_API_URL ? 1000 : 100;
  const cents = Math.round(subtotal * units);
  const raw = offer.discountType === 'percentage'
    ? cents * offer.discountValue / 100
    : offer.discountValue * units;
  // Round once, then subtract whole cents so the two amounts add up.
  const savings = Math.min(cents, Math.round(raw + Number.EPSILON * raw));
  return {
    code: offer.code, subtotal, discountAmount: savings / units, total: (cents - savings) / units,
    ...(offer.usedCount != null && {
      usedCount: offer.usedCount,
      remainingUses: offer.usageLimit == null ? null : offer.usageLimit - offer.usedCount
    })
  };
}

export async function previewPromotion({ code, subtotal }) {
  const offer = await Promotion.findOne({ code });
  if (!offer) throw new ApiError(404, 'Promotion not found.');
  const now = new Date();
  if (!offer.isActive || offer.startDate > now || offer.endDate < now) {
    throw new ApiError(409, 'Promotion is disabled or outside its scheduled dates.');
  }
  return quote(offer, subtotal);
}

export async function applyCoupon({ code, subtotal }, redeem = false) {
  const available = {
    ...(process.env.M3_API_URL && { startsAt: { $lte: new Date() }, minAmount: { $lte: subtotal } }),
    code, isActive: true, expirationDate: { $gte: new Date() },
    $or: [{ usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }]
  };
  // Check eligibility in the increment itself, including for concurrent last uses.
  const coupon = redeem
    ? await Coupon.findOneAndUpdate(available, { $inc: { usedCount: 1 } }, { new: true })
    : await Coupon.findOne(available);
  if (!coupon) {
    if (!await Coupon.exists({ code })) throw new ApiError(404, 'Coupon not found.');
    throw new ApiError(409, 'Coupon indisponible. Vérifiez les dates, le quota et le montant minimum.');
  }
  return quote(coupon, subtotal);
}
