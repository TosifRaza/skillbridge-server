const mongoose = require('mongoose');

const servicePackageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 240, default: '' },
  price: { type: Number, min: 0, default: null },
  deliveryEstimate: { type: String, trim: true, maxlength: 60, default: '' },
}, { _id: false });

const serviceCategorySchema = new mongoose.Schema({
  slug: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
    maxlength: 80,
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  jobCategory: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80,
  },
  pillar: {
    type: String,
    required: true,
    enum: ['everyday_help', 'home_services', 'digital_freelance'],
    index: true,
  },
  phase: {
    type: Number,
    required: true,
    enum: [1, 2, 3],
  },
  serviceType: {
    type: String,
    required: true,
    enum: ['local', 'digital'],
  },
  requiresLocation: {
    type: Boolean,
    default: true,
  },
  shortDesc: {
    type: String,
    required: true,
    trim: true,
    maxlength: 220,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1200,
    default: '',
  },
  subcategories: [{
    type: String,
    trim: true,
    maxlength: 80,
  }],
  keywords: [{
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 60,
  }],
  iconKey: {
    type: String,
    trim: true,
    default: 'sparkles',
  },
  imageUrl: {
    type: String,
    trim: true,
    default: '',
  },
  startingPrice: {
    type: Number,
    min: 0,
    default: null,
  },
  currency: {
    type: String,
    enum: ['INR'],
    default: 'INR',
  },
  estimatedDuration: {
    type: String,
    trim: true,
    maxlength: 60,
    default: '',
  },
  deliveryEstimate: {
    type: String,
    trim: true,
    maxlength: 60,
    default: '',
  },
  packages: [servicePackageSchema],
  availabilityStatus: {
    type: String,
    enum: ['operational', 'coming_soon', 'unavailable'],
    default: 'coming_soon',
    index: true,
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true,
  },
  isFeatured: {
    type: Boolean,
    default: false,
    index: true,
  },
  supportedCities: [{
    type: String,
    trim: true,
    maxlength: 60,
  }],
  displayOrder: {
    type: Number,
    default: 0,
  },
}, { timestamps: true });

serviceCategorySchema.index({ pillar: 1, displayOrder: 1 });
serviceCategorySchema.index({ name: 'text', shortDesc: 'text', subcategories: 'text', keywords: 'text' });

module.exports = mongoose.model('ServiceCategory', serviceCategorySchema);
