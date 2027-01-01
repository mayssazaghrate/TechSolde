const express = require('express');
const router = express.Router();
const Coupon = require('../models/Coupon');
const { validateAndApplyCoupon, calculateShippingFee, round2 } = require('../utils/orderHelpers');

// CREATE coupon
router.post('/', async (req, res) => {
  try {
    const { code, discountType, discountValue, minOrderAmount, maxUses, expiresAt, isActive } =
      req.body;
    const coupon = await Coupon.create({
      code,
      discountType,
      discountValue,
      minOrderAmount,
      maxUses,
      expiresAt,
      isActive,
    });
    res.status(201).json(coupon);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// VALIDATE coupon preview without consuming a use
router.post('/validate', async (req, res) => {
  try {
    const { code, subtotal } = req.body;
    if (!code || subtotal === undefined || Number(subtotal) < 0) {
      return res.status(400).json({ message: 'Valid code and subtotal >= 0 are required' });
    }
    const numSubtotal = Number(subtotal);
    const { coupon, discountAmount } = await validateAndApplyCoupon(code, numSubtotal, {
      consume: false,
    });
    const shippingFee = calculateShippingFee(numSubtotal);
    const totalAmount = Math.max(0, round2(numSubtotal - discountAmount + shippingFee));

    res.json({
      valid: true,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      subtotal: round2(numSubtotal),
      discountAmount,
      shippingFee,
      totalAmount,
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({ valid: false, message: err.message });
  }
});

// READ all coupons
router.get('/', async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    res.json(coupons);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// READ one coupon
router.get('/:id', async (req, res) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found' });
    res.json(coupon);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// UPDATE coupon
router.put('/:id', async (req, res) => {
  try {
    const { discountType, discountValue, minOrderAmount, maxUses, expiresAt, isActive } = req.body;
    const coupon = await Coupon.findById(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found' });

    if (discountType !== undefined) coupon.discountType = discountType;
    if (discountValue !== undefined) coupon.discountValue = discountValue;
    if (minOrderAmount !== undefined) coupon.minOrderAmount = minOrderAmount;
    if (maxUses !== undefined) coupon.maxUses = maxUses;
    if (expiresAt !== undefined) coupon.expiresAt = expiresAt;
    if (isActive !== undefined) coupon.isActive = isActive;

    await coupon.save();
    res.json(coupon);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE coupon
router.delete('/:id', async (req, res) => {
  try {
    const coupon = await Coupon.findByIdAndDelete(req.params.id);
    if (!coupon) return res.status(404).json({ message: 'Coupon not found' });
    res.json({ message: 'Coupon deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;

