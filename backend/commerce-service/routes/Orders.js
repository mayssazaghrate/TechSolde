const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const User = require('../models/User');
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
  let appliedCouponId = null;

  try {
    const { user: userId, items, couponCode } = req.body;
    let { customerName, customerEmail } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Order must have at least one item' });
    }

    if (userId) {
      const userDoc = await User.findById(userId);
      if (!userDoc) {
        return res.status(404).json({ message: 'User not found' });
      }
      customerName = customerName || userDoc.name;
      customerEmail = customerEmail || userDoc.email;
    }

    const stockResult = await reserveOrderStock(items);
    reserved = stockResult.reserved;
    const { orderItems, subtotal } = stockResult;

    let discountAmount = 0;
    let appliedCode = null;
    if (couponCode) {
      const couponResult = await validateAndApplyCoupon(couponCode, subtotal, { consume: true });
      appliedCouponId = couponResult.coupon._id;
      appliedCode = couponResult.coupon.code;
      discountAmount = couponResult.discountAmount;
    }

    const shippingFee = calculateShippingFee(subtotal);
    const totalAmount = Math.max(0, round2(subtotal - discountAmount + shippingFee));

    const order = await Order.create({
      user: userId || null,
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
      .populate('user', '-password')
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
      .populate('user', '-password')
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
    if (status !== undefined) order.status = status;

    await order.save();

    if (previousStatus !== 'cancelled' && order.status === 'cancelled') {
      await restoreOrderStock(order.items);
    }

    res.json(order);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE (restores stock if order was still pending)
router.delete('/:id', async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.status === 'pending') {
      await restoreOrderStock(order.items);
    }

    res.json({ message: 'Order deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
