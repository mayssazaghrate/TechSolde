const bridge = require('../utils/integration');
const { Types } = require('mongoose');
const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const User = require('../models/User');
const Payment = require('../models/Payment');
const Coupon = require('../models/Coupon');
const {
  ALLOWED_ORDER_TRANSITIONS,
  round2,
  calculateShippingFee,
  validateStatusTransition,
  reserveOrderStock,
  restoreOrderStock,
  validateAndApplyCoupon,
} = require('../utils/orderHelpers');

// CREATE (atomic stock reservation, coupon discount, shipping fee, total calculation)
router.post('/', async (req, res) => {
  let reserved = [];
  const _id = new Types.ObjectId();
  let redeemed;
  let appliedCouponId = null;

  try {
    const { user: userId, items, couponCode } = req.body;
    let { customerName, customerEmail } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order must have at least one item' });
    }

    if (process.env.IDENTITY_API_URL && userId) {
      const buyer = await bridge.customer(req, userId);
      customerName = buyer.name;
      customerEmail = buyer.email;
    } else if (userId) {
      const userDoc = await User.findById(userId);
      if (!userDoc) {
        return res.status(404).json({ message: 'User not found' });
      }
      customerName = customerName || userDoc.name;
      customerEmail = customerEmail || userDoc.email;
    }

    const stockResult = await reserveOrderStock(items);
    reserved = stockResult.reserved;
    const { orderItems } = stockResult;
    const subtotal = process.env.M3_API_URL ? await bridge.priceItems(req, orderItems) : stockResult.subtotal;

    let discountAmount = 0;
    let appliedCode = null;
    if (couponCode && process.env.M3_API_URL) {
      if (!userId) throw new Error('Un compte client est requis pour ce coupon.');
      const result = await bridge.coupon(req, 'redeem', { userId, orderId: String(_id), amount: subtotal, code: couponCode });
      redeemed = { _id, user: userId, couponCode };
      appliedCode = result.code;
      discountAmount = result.discount;
    } else if (couponCode) {
      const couponResult = await validateAndApplyCoupon(couponCode, subtotal, { consume: true });
      appliedCouponId = couponResult.coupon._id;
      appliedCode = couponResult.coupon.code;
      discountAmount = couponResult.discountAmount;
    }

    const shippingFee = calculateShippingFee(subtotal);
    const totalAmount = Math.max(0, round2(subtotal - discountAmount + shippingFee));

    const order = await Order.create({
      _id, user: userId || null,
      customerName,
      customerEmail,
      items: orderItems,
      subtotal,
      discountAmount,
      shippingFee,
      coupon: appliedCouponId,
      couponCode: appliedCode,
      totalAmount,
    });

    res.status(201).json(order);
  } catch (err) {
    if (reserved.length > 0) {
      await restoreOrderStock(reserved);
    }
    if (redeemed) await bridge.release(req, redeemed);
    if (appliedCouponId) {
      await Coupon.findByIdAndUpdate(appliedCouponId, { $inc: { usedCount: -1 } });
    }
    res.status(err.statusCode || 400).json({ message: err.message });
  }
});

// READ all (supports optional ?status= or ?customerEmail= filters)
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.customerEmail) filter.customerEmail = req.query.customerEmail.toLowerCase();
    if (req.query.user) filter.user = req.query.user;

    const orders = await Order.find(filter)
      .populate('items.product')
      .populate(process.env.IDENTITY_API_URL ? [] : [{ path: 'user', select: '-password' }])
      .populate('coupon');
    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// READ one
router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate('items.product')
      .populate(process.env.IDENTITY_API_URL ? [] : [{ path: 'user', select: '-password' }])
      .populate('coupon');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// UPDATE (strict status workflow + automatic stock restoration on cancel)
router.put('/:id', async (req, res) => {
  try {
    const { customerName, customerEmail, status } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const transitionError = validateStatusTransition(
      order.status,
      status,
      ALLOWED_ORDER_TRANSITIONS,
      'order'
    );
    if (transitionError) {
      return res.status(400).json({ message: transitionError });
    }

    const previousStatus = order.status;
    if (customerName !== undefined) order.customerName = customerName;
    if (customerEmail !== undefined) order.customerEmail = customerEmail;
    if (process.env.IDENTITY_API_URL && status === 'cancelled' && order.status === 'paid' &&
        await Payment.exists({ order: order.id, status: 'completed' })) {
      return res.status(409).json({ message: 'Remboursez le paiement pour annuler cette commande.' });
    }
    if (status !== undefined) order.status = status;

    await order.save();

    if (previousStatus !== 'cancelled' && order.status === 'cancelled') {
      await restoreOrderStock(order.items);
      await bridge.release(req, order);
    }

    res.json(order);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE (restores stock if order was still pending)
router.delete('/:id', async (req, res) => {
  try {
    if (process.env.IDENTITY_API_URL && await Payment.exists({ order: req.params.id })) {
      return res.status(409).json({ message: 'Cette commande possède encore des paiements.' });
    }
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.status === 'pending') {
      await restoreOrderStock(order.items);
      await bridge.release(req, order);
    }

    res.json({ message: 'Order deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
