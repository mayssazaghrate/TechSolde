const Product = require('../models/Product');
const Coupon = require('../models/Coupon');

const FREE_SHIPPING_THRESHOLD = 100;
const STANDARD_SHIPPING_FEE = 10;

const ALLOWED_ORDER_TRANSITIONS = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const ALLOWED_PAYMENT_TRANSITIONS = {
  pending: ['completed', 'failed'],
  completed: ['refunded'],
  failed: [],
  refunded: [],
};

function round2(value) {
  const scale = process.env.M3_API_URL ? 1000 : 100;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

function calculateShippingFee(subtotal) {
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
}

function validateStatusTransition(currentStatus, nextStatus, transitionsMap, entityName) {
  if (!nextStatus || nextStatus === currentStatus) {
    return null;
  }
  const allowed = transitionsMap[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    const allowedText = allowed.length > 0 ? allowed.join(', ') : 'none (final state)';
    return `Invalid ${entityName} status transition from '${currentStatus}' to '${nextStatus}'. Allowed: ${allowedText}`;
  }
  return null;
}

async function restoreOrderStock(items) {
  for (const item of items) {
    const productId = item.product && item.product._id ? item.product._id : item.product;
    if (productId && item.quantity > 0) {
      await Product.findByIdAndUpdate(productId, { $inc: { stock: item.quantity } });
    }
  }
}

async function reserveOrderStock(items) {
  const reserved = [];
  const orderItems = [];
  let subtotal = 0;

  try {
    for (const item of items) {
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        const err = new Error('Each item quantity must be an integer >= 1');
        err.statusCode = 400;
        throw err;
      }

      const updatedProduct = await Product.findOneAndUpdate(
        { _id: item.product, stock: { $gte: qty } },
        { $inc: { stock: -qty } },
        { returnDocument: 'after' }
      );

      if (!updatedProduct) {
        const existing = await Product.findById(item.product);
        if (!existing) {
          const err = new Error(`Product not found: ${item.product}`);
          err.statusCode = 404;
          throw err;
        }
        const err = new Error(
          `Insufficient stock for '${existing.name}' (available: ${existing.stock}, requested: ${qty})`
        );
        err.statusCode = 400;
        throw err;
      }

      reserved.push({ product: updatedProduct._id, quantity: qty });
      orderItems.push({
        product: updatedProduct._id,
        quantity: qty,
        price: updatedProduct.price,
        category: updatedProduct.category,
      });
      subtotal += updatedProduct.price * qty;
    }

    return {
      orderItems,
      subtotal: round2(subtotal),
      reserved,
    };
  } catch (err) {
    await restoreOrderStock(reserved);
    throw err;
  }
}

async function validateAndApplyCoupon(couponCode, subtotal, { consume = false } = {}) {
  const normalizedCode = String(couponCode).trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalizedCode });

  if (!coupon) {
    const err = new Error(`Coupon '${normalizedCode}' not found`);
    err.statusCode = 404;
    throw err;
  }
  if (!coupon.isActive) {
    const err = new Error(`Coupon '${normalizedCode}' is inactive`);
    err.statusCode = 400;
    throw err;
  }
  if (coupon.expiresAt <= new Date()) {
    const err = new Error(`Coupon '${normalizedCode}' has expired`);
    err.statusCode = 400;
    throw err;
  }
  if (subtotal < coupon.minOrderAmount) {
    const err = new Error(
      `Minimum order amount of ${coupon.minOrderAmount} required for coupon '${normalizedCode}'`
    );
    err.statusCode = 400;
    throw err;
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    const err = new Error(`Coupon '${normalizedCode}' usage limit reached`);
    err.statusCode = 400;
    throw err;
  }

  let finalCoupon = coupon;
  if (consume) {
    finalCoupon = await Coupon.findOneAndUpdate(
      {
        _id: coupon._id,
        isActive: true,
        expiresAt: { $gt: new Date() },
        $or: [{ maxUses: null }, { $expr: { $lt: ['$usedCount', '$maxUses'] } }],
      },
      { $inc: { usedCount: 1 } },
      { returnDocument: 'after' }
    );
    if (!finalCoupon) {
      const err = new Error(`Coupon '${normalizedCode}' is no longer available`);
      err.statusCode = 400;
      throw err;
    }
  }

  const discountAmount =
    finalCoupon.discountType === 'percent'
      ? round2(subtotal * (finalCoupon.discountValue / 100))
      : round2(Math.min(finalCoupon.discountValue, subtotal));

  return { coupon: finalCoupon, discountAmount };
}

module.exports = {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
  ALLOWED_ORDER_TRANSITIONS,
  ALLOWED_PAYMENT_TRANSITIONS,
  round2,
  calculateShippingFee,
  validateStatusTransition,
  reserveOrderStock,
  restoreOrderStock,
  validateAndApplyCoupon,
};

