const express = require('express');
const router = express.Router();
const marketplaceController = require('../controllers/marketplaceController');
const { searchQueryValidator, validate } = require('../validators/marketplaceValidator');

router.get('/landing', marketplaceController.getLandingData);
router.get('/search', searchQueryValidator, validate, marketplaceController.searchMarketplace);
router.get('/categories/:slug', marketplaceController.getCategoryBySlug);

module.exports = router;
