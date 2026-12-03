const MarketplaceService = require('../services/marketplaceService');
const ApiResponse = require('../utils/ApiResponse');

class MarketplaceController {
  async getLandingData(req, res, next) {
    try {
      const data = await MarketplaceService.getLandingData({ city: req.query.city });
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.status(200).json(new ApiResponse(200, data, 'Marketplace landing data fetched successfully'));
    } catch (error) {
      next(error);
    }
  }

  async searchMarketplace(req, res, next) {
    try {
      const result = await MarketplaceService.searchMarketplace({
        q: req.query.q || '',
        city: req.query.city || '',
        pillar: req.query.pillar || '',
        serviceType: req.query.serviceType || '',
      });
      res.status(200).json(new ApiResponse(200, result, 'Marketplace search results fetched successfully'));
    } catch (error) {
      next(error);
    }
  }

  async getCategoryBySlug(req, res, next) {
    try {
      const result = await MarketplaceService.getCategoryBySlug(req.params.slug, { city: req.query.city || '' });
      res.status(200).json(new ApiResponse(200, result, 'Service category fetched successfully'));
    } catch (error) {
      next(error);
    }
  }

  async getAdminMarketplaceConfig(req, res, next) {
    try {
      const data = await MarketplaceService.getAdminMarketplaceConfig();
      res.status(200).json(new ApiResponse(200, data, 'Admin marketplace config fetched successfully'));
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req, res, next) {
    try {
      const settings = await MarketplaceService.updateSettings(req.user.id, req.body);
      res.status(200).json(new ApiResponse(200, settings, 'Marketplace settings updated successfully'));
    } catch (error) {
      next(error);
    }
  }

  async createCategory(req, res, next) {
    try {
      const category = await MarketplaceService.upsertCategory(null, req.body);
      res.status(201).json(new ApiResponse(201, category, 'Service category created successfully'));
    } catch (error) {
      next(error);
    }
  }

  async updateCategory(req, res, next) {
    try {
      const category = await MarketplaceService.upsertCategory(req.params.id, req.body);
      res.status(200).json(new ApiResponse(200, category, 'Service category updated successfully'));
    } catch (error) {
      next(error);
    }
  }

  async updateFaqs(req, res, next) {
    try {
      const faqs = await MarketplaceService.updateFaqs(req.user.id, req.body.faqs);
      res.status(200).json(new ApiResponse(200, faqs, 'Marketplace FAQs updated successfully'));
    } catch (error) {
      next(error);
    }
  }

  async addTestimonial(req, res, next) {
    try {
      const testimonials = await MarketplaceService.addTestimonial(req.user.id, req.body);
      res.status(201).json(new ApiResponse(201, testimonials, 'Testimonial added successfully'));
    } catch (error) {
      next(error);
    }
  }

  async updateTestimonial(req, res, next) {
    try {
      const testimonials = await MarketplaceService.updateTestimonial(req.user.id, req.params.id, req.body);
      res.status(200).json(new ApiResponse(200, testimonials, 'Testimonial updated successfully'));
    } catch (error) {
      next(error);
    }
  }

  async deleteTestimonial(req, res, next) {
    try {
      const testimonials = await MarketplaceService.deleteTestimonial(req.user.id, req.params.id);
      res.status(200).json(new ApiResponse(200, testimonials, 'Testimonial removed successfully'));
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new MarketplaceController();
