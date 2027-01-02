const { customer } = require('../utils/integration');
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Review = require('../models/Review');
const Product = require('../models/Product');
const User = require('../models/User');
const Order = require('../models/Order');
const { round2 } = require('../utils/orderHelpers');

async function recalculateProductRating(productId) {
  const objectId = new mongoose.Types.ObjectId(productId);
  const stats = await Review.aggregate([
    { $match: { product: objectId } },
    {
      $group: {
        _id: '$product',
        averageRating: { $avg: '$rating' },
        numReviews: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    await Product.findByIdAndUpdate(productId, {
      averageRating: round2(stats[0].averageRating),
      numReviews: stats[0].numReviews,
    });
  } else {
    await Product.findByIdAndUpdate(productId, {
      averageRating: 0,
      numReviews: 0,
    });
  }
}

// CREATE verified review (only allowed if user has a 'delivered' order with this product)
router.post('/', async (req, res) => {
  try {
    const { product: productId, user: userId, rating, comment } = req.body;

    const [product, user] = await Promise.all([
      Product.findById(productId),
      process.env.IDENTITY_API_URL ? customer(req, userId) : User.findById(userId),
    ]);

    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const deliveredOrder = await Order.findOne({
      status: 'delivered',
      'items.product': product._id,
      ...(process.env.IDENTITY_API_URL ? { user: user.id } : { $or: [{ user: user._id }, { customerEmail: user.email }] }),
    });

    if (!deliveredOrder) {
      return res.status(403).json({
        message: 'Verified purchase required: product must belong to a delivered order for this user',
      });
    }

    const existingReview = await Review.findOne({ product: product._id, user: user._id ?? user.id });
    if (existingReview) {
      return res.status(400).json({ message: 'User has already reviewed this product' });
    }

    const review = await Review.create({
      product: product._id,
      user: user._id ?? user.id,
      customerName: user.name,
      rating,
      comment,
    });

    await recalculateProductRating(product._id);

    res.status(201).json(review);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// READ all reviews (optional ?product= or ?user= filter)
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.product) filter.product = req.query.product;
    if (req.query.user) filter.user = req.query.user;

    const reviews = await Review.find(filter)
      .populate('product', 'name price averageRating numReviews')
      .populate(process.env.IDENTITY_API_URL ? [] : [{ path: 'user', select: 'name email' }])
      .sort({ createdAt: -1 });
    res.json(reviews);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// READ one review
router.get('/:id', async (req, res) => {
  try {
    const review = await Review.findById(req.params.id)
      .populate('product', 'name price averageRating numReviews')
      .populate(process.env.IDENTITY_API_URL ? [] : [{ path: 'user', select: 'name email' }]);
    if (!review) return res.status(404).json({ message: 'Review not found' });
    res.json(review);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// UPDATE review & recalculate product rating
router.put('/:id', async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found' });

    if (rating !== undefined) review.rating = rating;
    if (comment !== undefined) review.comment = comment;

    await review.save();
    await recalculateProductRating(review.product);

    res.json(review);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE review & recalculate product rating
router.delete('/:id', async (req, res) => {
  try {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found' });

    await recalculateProductRating(review.product);

    res.json({ message: 'Review deleted' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;

