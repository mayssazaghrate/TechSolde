const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Product = require('../models/Product');
const { round2 } = require('../utils/orderHelpers');

const REVENUE_STATUSES = ['paid', 'shipped', 'delivered'];

async function getRevenueAndStatusStats() {
  const [revenueAgg, monthlyRevenue, statusCounts] = await Promise.all([
    Order.aggregate([
      { $match: { status: { $in: REVENUE_STATUSES } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$totalAmount' },
          paidOrdersCount: { $sum: 1 },
          averageOrderValue: { $avg: '$totalAmount' },
        },
      },
    ]),
    Order.aggregate([
      { $match: { status: { $in: REVENUE_STATUSES } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          revenue: { $sum: '$totalAmount' },
          ordersCount: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          month: '$_id',
          revenue: { $round: ['$revenue', 2] },
          ordersCount: 1,
        },
      },
    ]),
    Order.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const ordersByStatus = { pending: 0, paid: 0, shipped: 0, delivered: 0, cancelled: 0 };
  let totalOrders = 0;
  for (const entry of statusCounts) {
    ordersByStatus[entry._id] = entry.count;
    totalOrders += entry.count;
  }

  const rev = revenueAgg[0] || { totalRevenue: 0, paidOrdersCount: 0, averageOrderValue: 0 };
  const cancellationRate =
    totalOrders > 0 ? round2((ordersByStatus.cancelled / totalOrders) * 100) : 0;

  return {
    overview: {
      totalRevenue: round2(rev.totalRevenue),
      paidOrdersCount: rev.paidOrdersCount,
      averageOrderValue: round2(rev.averageOrderValue),
      totalOrders,
      cancellationRatePercent: cancellationRate,
    },
    monthlyRevenue,
    ordersByStatus,
  };
}

async function getTopProducts(limit = 5) {
  return Order.aggregate([
    { $match: { status: { $in: REVENUE_STATUSES } } },
    { $unwind: '$items' },
    {
      $group: {
        _id: '$items.product',
        totalQuantitySold: { $sum: '$items.quantity' },
        totalRevenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
      },
    },
    { $sort: { totalQuantitySold: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'products',
        localField: '_id',
        foreignField: '_id',
        as: 'product',
      },
    },
    { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        productId: '$_id',
        name: '$product.name',
        currentStock: '$product.stock',
        totalQuantitySold: 1,
        totalRevenue: { $round: ['$totalRevenue', 2] },
      },
    },
  ]);
}

async function getLowStockProducts(threshold = 5) {
  return Product.find({ stock: { $lte: threshold } })
    .select('name price stock averageRating numReviews')
    .sort({ stock: 1 });
}

async function getTopCustomers(limit = 5) {
  return Order.aggregate([
    { $match: { status: { $in: REVENUE_STATUSES } } },
    {
      $group: {
        _id: '$customerEmail',
        customerName: { $first: '$customerName' },
        ordersCount: { $sum: 1 },
        totalSpent: { $sum: '$totalAmount' },
      },
    },
    { $sort: { totalSpent: -1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        customerEmail: '$_id',
        customerName: 1,
        ordersCount: 1,
        totalSpent: { $round: ['$totalSpent', 2] },
      },
    },
  ]);
}

// GET full analytics dashboard
router.get('/', async (req, res) => {
  try {
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 5);
    const threshold = Math.max(0, parseInt(req.query.lowStockThreshold ?? 5, 10));

    const [revenueStats, topProducts, lowStockProducts, topCustomers] = await Promise.all([
      getRevenueAndStatusStats(),
      getTopProducts(limit),
      getLowStockProducts(threshold),
      getTopCustomers(limit),
    ]);

    res.json({
      ...revenueStats,
      topProducts,
      lowStockProducts,
      topCustomers,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET revenue & monthly breakdown
router.get('/revenue', async (req, res) => {
  try {
    const stats = await getRevenueAndStatusStats();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET top selling products
router.get('/top-products', async (req, res) => {
  try {
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 5);
    const topProducts = await getTopProducts(limit);
    res.json(topProducts);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET low stock alert products
router.get('/low-stock', async (req, res) => {
  try {
    const threshold = Math.max(0, parseInt(req.query.threshold ?? 5, 10));
    const products = await getLowStockProducts(threshold);
    res.json(products);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET top customers
router.get('/top-customers', async (req, res) => {
  try {
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 5);
    const customers = await getTopCustomers(limit);
    res.json(customers);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

