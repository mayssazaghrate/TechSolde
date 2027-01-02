const express = require('express');
const router = express.Router();
const Payment = require('../models/Payment');
const Order = require('../models/Order');
const {
  ALLOWED_PAYMENT_TRANSITIONS,
  validateStatusTransition,
  restoreOrderStock,
} = require('../utils/orderHelpers');

// CREATE (rejects already paid/cancelled orders and duplicate completed payments)
router.post('/', async (req, res) => {
  try {
    const order = await Order.findById(req.body.order);
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.status !== 'pending') {
      return res.status(400).json({
        message: `Order cannot be paid because its status is '${order.status}'`,
      });
    }

    const existingCompleted = await Payment.findOne({
      order: order._id,
      status: 'completed',
    });
    if (existingCompleted) {
      return res.status(400).json({ message: 'Order already has a completed payment' });
    }

    if (req.body.status === 'refunded') return res.status(400).json({ message: 'Paiement non encaissé' });
    const payment = await Payment.create({
      order: order._id,
      amount: order.totalAmount,
      method: req.body.method,
      status: req.body.status || 'completed',
      transactionId: 'TXN-' + require('node:crypto').randomUUID(),
    });

    if (payment.status === 'completed') {
      order.status = 'paid';
      await order.save();
    }

    res.status(201).json(payment);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// READ all
router.get('/', async (req, res) => {
  try {
    const payments = await Payment.find().populate('order');
    res.json(payments);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// READ one
router.get('/:id', async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id).populate('order');
    if (!payment) return res.status(404).json({ message: 'Payment not found' });
    res.json(payment);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// UPDATE (strict payment workflow; refunding cancels order & restores stock)
router.put('/:id', async (req, res) => {
  try {
    const { status, method } = req.body;
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ message: 'Payment not found' });

    const transitionError = validateStatusTransition(
      payment.status,
      status,
      ALLOWED_PAYMENT_TRANSITIONS,
      'payment'
    );
    if (transitionError) {
      return res.status(400).json({ message: transitionError });
    }

    const previousStatus = payment.status;
    if (method !== undefined) payment.method = method;
    if (status !== undefined) payment.status = status;

    if (previousStatus !== 'completed' && payment.status === 'completed') {
      const order = await Order.findById(payment.order);
      if (!order) return res.status(404).json({ message: 'Associated order not found' });
      if (order.status !== 'pending') {
        return res.status(400).json({
          message: `Cannot complete payment because order status is '${order.status}'`,
        });
      }
      await payment.save();
      order.status = 'paid';
      await order.save();
      return res.json(payment);
    }

    await payment.save();

    if (previousStatus !== 'refunded' && payment.status === 'refunded') {
      const order = await Order.findById(payment.order);
      if (order && order.status !== 'cancelled') {
        order.status = 'cancelled';
        await order.save();
        await restoreOrderStock(order.items);
        await require('../utils/integration').release(req, order);
      }
    }

    res.json(payment);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE
router.delete('/:id', async (req, res) => {
  try {
    const payment = await Payment.findByIdAndDelete(req.params.id);
    if (!payment) return res.status(404).json({ message: 'Payment not found' });
    res.json({ message: 'Payment deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
