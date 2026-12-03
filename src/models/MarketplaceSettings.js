const mongoose = require('mongoose');

const locationCoverageSchema = new mongoose.Schema({
  city: { type: String, required: true, trim: true, maxlength: 60 },
  state: { type: String, trim: true, maxlength: 60, default: '' },
  isActive: { type: Boolean, default: true },
  displayOrder: { type: Number, default: 0 },
}, { _id: false });

const faqItemSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true, maxlength: 220 },
  answer: { type: String, required: true, trim: true, maxlength: 1600 },
  category: { type: String, trim: true, maxlength: 60, default: 'General' },
  isPublished: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
});

const testimonialSchema = new mongoose.Schema({
  authorName: { type: String, required: true, trim: true, maxlength: 80 },
  roleLabel: { type: String, trim: true, maxlength: 80, default: 'Verified Customer' },
  city: { type: String, trim: true, maxlength: 60, default: '' },
  serviceCategory: { type: String, trim: true, maxlength: 80, default: '' },
  quote: { type: String, required: true, trim: true, maxlength: 600 },
  rating: { type: Number, min: 1, max: 5, default: 5 },
  isApproved: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

const marketplaceSettingsSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    default: 'public-landing',
  },
  hero: {
    eyebrow: { type: String, trim: true, maxlength: 80, default: 'HYBRID SERVICE MARKETPLACE' },
    headline: { type: String, trim: true, maxlength: 160, default: 'Every skill. Every service. One platform.' },
    description: {
      type: String,
      trim: true,
      maxlength: 400,
      default: 'Book trusted everyday helpers and home professionals in your city, or collaborate with remote digital specialists—backed by verification, direct messaging, and protected payments.',
    },
    primaryCtaLabel: { type: String, trim: true, maxlength: 40, default: 'Explore Services' },
    secondaryCtaLabel: { type: String, trim: true, maxlength: 40, default: 'Post a Job' },
    tags: [{ type: String, trim: true, maxlength: 60 }],
  },
  promoBanner: {
    enabled: { type: Boolean, default: true },
    badge: { type: String, trim: true, maxlength: 40, default: 'Hybrid Marketplace' },
    title: { type: String, trim: true, maxlength: 160, default: 'Everyday help, skilled home pros, and digital freelancers—now organized in one place.' },
    subtitle: { type: String, trim: true, maxlength: 240, default: 'Phase 1 Everyday Local Services are open for booking across supported cities. Home Services & Digital pillars show live launch status.' },
    ctaLabel: { type: String, trim: true, maxlength: 40, default: 'Post a custom job' },
    ctaHref: { type: String, trim: true, maxlength: 120, default: '#custom-job-section' },
  },
  supportedLocations: [locationCoverageSchema],
  sectionOrder: [{
    type: String,
    trim: true,
    enum: [
      'explore_all',
      'popular_services',
      'everyday_help',
      'home_services',
      'digital_freelance',
      'custom_job',
      'how_it_works',
      'trust_safety',
      'become_partner',
      'testimonials',
      'faqs',
    ],
  }],
  faqs: [faqItemSchema],
  testimonials: [testimonialSchema],
  socialLinks: {
    linkedin: { type: String, trim: true, default: '' },
    instagram: { type: String, trim: true, default: '' },
    x: { type: String, trim: true, default: '' },
    youtube: { type: String, trim: true, default: '' },
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
}, { timestamps: true });

module.exports = mongoose.model('MarketplaceSettings', marketplaceSettingsSchema);
