const { body, query, validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ApiError(400, errors.array().map((e) => e.msg).join(', ')));
  }
  next();
};

const searchQueryValidator = [
  query('q').optional().isString().isLength({ max: 120 }).withMessage('Search query too long'),
  query('city').optional().isString().isLength({ max: 60 }).withMessage('City filter too long'),
  query('pillar').optional().isIn(['', 'everyday_help', 'home_services', 'digital_freelance']).withMessage('Invalid pillar'),
  query('serviceType').optional().isIn(['', 'local', 'digital']).withMessage('Invalid service type'),
];

const updateSettingsValidator = [
  body('hero').optional().isObject().withMessage('Hero config must be an object'),
  body('hero.headline').optional().isString().trim().notEmpty().isLength({ max: 160 }).withMessage('Headline must be 1–160 characters'),
  body('hero.description').optional().isString().trim().isLength({ max: 400 }),
  body('promoBanner').optional().isObject().withMessage('Promo banner must be an object'),
  body('supportedLocations').optional().isArray().withMessage('Supported locations must be an array'),
  body('sectionOrder').optional().isArray().withMessage('Section order must be an array'),
];

const categoryValidator = [
  body('name').optional().isString().trim().notEmpty().isLength({ max: 80 }),
  body('pillar').optional().isIn(['everyday_help', 'home_services', 'digital_freelance']),
  body('phase').optional().isInt({ min: 1, max: 3 }),
  body('serviceType').optional().isIn(['local', 'digital']),
  body('availabilityStatus').optional().isIn(['operational', 'coming_soon', 'unavailable']),
  body('isActive').optional().isBoolean(),
  body('isFeatured').optional().isBoolean(),
  body('startingPrice').optional({ nullable: true }).isFloat({ min: 0 }).withMessage('Starting price must be >= 0'),
  body('shortDesc').optional().isString().trim().isLength({ max: 220 }),
  body('displayOrder').optional().isInt({ min: 0, max: 1000 }),
];

const updateFaqsValidator = [
  body('faqs').isArray().withMessage('FAQs must be an array'),
  body('faqs.*.question').isString().trim().notEmpty().isLength({ max: 220 }),
  body('faqs.*.answer').isString().trim().notEmpty().isLength({ max: 1600 }),
];

const testimonialValidator = [
  body('authorName').isString().trim().notEmpty().isLength({ max: 80 }),
  body('quote').isString().trim().notEmpty().isLength({ max: 600 }),
  body('rating').optional().isInt({ min: 1, max: 5 }),
  body('isApproved').optional().isBoolean(),
];

module.exports = {
  validate,
  searchQueryValidator,
  updateSettingsValidator,
  categoryValidator,
  updateFaqsValidator,
  testimonialValidator,
};
