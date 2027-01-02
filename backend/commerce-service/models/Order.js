const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  user: { ...(process.env.IDENTITY_API_URL ? { type: Number } : { type: mongoose.Schema.Types.ObjectId, ref: 'User' }), default: null },
  customerName: { type: String, required: true, trim: true },
  customerEmail: { type: String, required: true, trim: true, lowercase: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1 },
    originalPrice: Number, promotion: String,
    price: { type: Number, min: 0 }
  }],
  subtotal: { type: Number, default: 0, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  shippingFee: { type: Number, default: 0, min: 0 },
  coupon: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon', default: null },
  couponCode: { type: String, default: null },
  totalAmount: { type: Number, default: 0, min: 0 },
  status: {
    type: String,
    enum: ['pending', 'paid', 'shipped', 'delivered', 'cancelled'],
    default: 'pending'
  }
}, { timestamps: true, optimisticConcurrency: true });

module.exports = mongoose.model('Order', orderSchema);
