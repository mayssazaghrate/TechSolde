const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: 'Accessoires' },
    price: { type: Number, required: true, min: 0 },
    description: { type: String },
    stock: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    numReviews: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);