const mongoose = require('mongoose');
const ServiceCategory = require('../models/ServiceCategory');
const MarketplaceSettings = require('../models/MarketplaceSettings');
const User = require('../models/User');
const Job = require('../models/Job');
const Review = require('../models/Review');
const ApiError = require('../utils/ApiError');
const config = require('../config');
const { ensureMarketplaceBootstrapped } = require('../utils/marketplaceSeed');

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'my', 'me', 'near', 'for', 'to', 'in', 'on', 'with',
  'i', 'need', 'want', 'find', 'get', 'help', 'someone', 'of', 'and', 'or',
]);

const LEGACY_JOB_ALIASES = {
  'House Cleaning': ['House Cleaning'],
  'Moving Help': ['Moving Help', 'Moving Helper', 'Loading/Unloading'],
  'Gardening & Landscaping': ['Gardening & Landscaping', 'Gardening'],
  'Event Staffing': ['Event Staffing', 'Event Helper'],
  'General Labor': ['General Labor', 'Loading/Unloading'],
  'Electrical Work': ['Electrical Work', 'Electrician'],
  'Plumbing': ['Plumbing', 'Plumber'],
  'Carpentry': ['Carpentry', 'Carpenter'],
  'Painting': ['Painting', 'Painter'],
  'Appliance Repair': ['Appliance Repair', 'TV Repair', 'AC Repair'],
  'Web & App Development': ['Web & App Development', 'Web Development'],
  'Graphic Design': ['Graphic Design'],
  'Video & Audio Editing': ['Video & Audio Editing', 'Video Editing'],
  'Content & Copywriting': ['Content & Copywriting', 'Content Writing'],
  'Data Entry & Virtual Assistance': ['Data Entry & Virtual Assistance', 'Data Entry'],
};

const normalizeText = (value = '') => String(value).toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();

const tokenizeQuery = (value = '') => normalizeText(value)
  .split(' ')
  .filter((token) => token.length > 1 && !STOP_WORDS.has(token));

const toPublicProvider = (worker) => {
  const defaultCity = worker.addresses?.find((addr) => addr.isDefault)?.city || worker.addresses?.[0]?.city || '';
  const fullName = String(worker.fullName || '').trim();
  return {
    _id: worker._id,
    displayName: fullName || 'SkillBridge Partner',
    avatarUrl: worker.avatar?.url || '',
    skills: Array.isArray(worker.skills) ? worker.skills : [],
    averageRating: Number(worker.averageRating || 0),
    totalReviews: Number(worker.totalReviews || 0),
    isVerified: worker.verificationStatus === 'Verified',
    verificationStatus: worker.verificationStatus || 'None',
    city: defaultCity || '',
  };
};

const workerMatchesCategory = (worker, category) => {
  const skills = Array.isArray(worker.skills) ? worker.skills : [];
  if (!skills.length) return false;
  const categoryTerms = [
    category.name,
    category.jobCategory,
    category.slug.replace(/-/g, ' '),
    ...(category.keywords || []),
    ...(LEGACY_JOB_ALIASES[category.name] || []),
  ].map((term) => normalizeText(term)).filter(Boolean);

  return skills.some((skill) => {
    const normalizedSkill = normalizeText(skill);
    if (!normalizedSkill) return false;
    return categoryTerms.some((term) => term.includes(normalizedSkill) || normalizedSkill.includes(term));
  });
};

const evaluateAvailability = (category, selectedCity, activeCitiesSet) => {
  if (!category.isActive || category.availabilityStatus === 'unavailable') {
    return {
      isOperational: false,
      availableInSelectedCity: false,
      availabilityLabel: 'Unavailable',
    };
  }

  if (category.availabilityStatus === 'coming_soon') {
    return {
      isOperational: false,
      availableInSelectedCity: false,
      availabilityLabel: 'Coming soon',
    };
  }

  if (category.serviceType === 'digital' || category.requiresLocation === false) {
    return {
      isOperational: true,
      availableInSelectedCity: true,
      availabilityLabel: 'Available remotely',
    };
  }

  const normalizedCity = normalizeText(selectedCity);
  if (!normalizedCity) {
    return {
      isOperational: true,
      availableInSelectedCity: true,
      availabilityLabel: 'Available locally',
    };
  }

  const citySupported = activeCitiesSet.has(normalizedCity);
  const categoryCities = Array.isArray(category.supportedCities)
    ? category.supportedCities.map((c) => normalizeText(c)).filter(Boolean)
    : [];
  const categoryCoversCity = categoryCities.length === 0 || categoryCities.includes(normalizedCity);

  if (citySupported && categoryCoversCity) {
    return {
      isOperational: true,
      availableInSelectedCity: true,
      availabilityLabel: `Available in ${selectedCity}`,
    };
  }

  return {
    isOperational: false,
    availableInSelectedCity: false,
    availabilityLabel: `Not yet in ${selectedCity}`,
  };
};

class MarketplaceService {
  async _loadPublicMetrics() {
    const [providers, completedJobsByCat, completedJobsTotal, verifiedProvidersCount, activeProvidersCount, totalReviews] = await Promise.all([
      User.find({ role: 'provider', isBlocked: false })
        .select('fullName avatar skills averageRating totalReviews verificationStatus addresses.city addresses.isDefault')
        .lean(),
      Job.aggregate([
        { $match: { status: 'Completed' } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
      ]),
      Job.countDocuments({ status: 'Completed' }),
      User.countDocuments({ role: 'provider', isBlocked: false, verificationStatus: 'Verified' }),
      User.countDocuments({ role: 'provider', isBlocked: false }),
      Review.countDocuments(),
    ]);

    const completedMap = new Map(completedJobsByCat.map((item) => [item._id, item.count]));
    return {
      providers,
      completedMap,
      platformStats: {
        completedJobs: completedJobsTotal,
        verifiedProviders: verifiedProvidersCount,
        activeProviders: activeProvidersCount,
        totalReviews,
        platformCommissionPercent: config.platformCommissionPercent,
      },
    };
  }

  _enrichCategory(category, selectedCity, activeCitiesSet, providers, completedMap) {
    const availability = evaluateAvailability(category, selectedCity, activeCitiesSet);
    const matchingProviders = providers.filter((worker) => workerMatchesCategory(worker, category));
    const verifiedCount = matchingProviders.filter((worker) => worker.verificationStatus === 'Verified').length;
    const ratedProviders = matchingProviders.filter((worker) => Number(worker.totalReviews) > 0);
    const reviewCount = ratedProviders.reduce((sum, worker) => sum + Number(worker.totalReviews || 0), 0);
    const averageRating = reviewCount > 0
      ? Math.round(
          (ratedProviders.reduce((sum, worker) => sum + Number(worker.averageRating || 0) * Number(worker.totalReviews || 0), 0) / reviewCount) * 10
        ) / 10
      : null;

    const aliases = LEGACY_JOB_ALIASES[category.name] || [category.jobCategory, category.name];
    const completedJobsCount = [...new Set(aliases)].reduce((sum, name) => sum + (completedMap.get(name) || 0), 0);

    return {
      _id: category._id,
      slug: category.slug,
      name: category.name,
      jobCategory: category.jobCategory,
      pillar: category.pillar,
      phase: category.phase,
      serviceType: category.serviceType,
      requiresLocation: category.requiresLocation,
      shortDesc: category.shortDesc,
      description: category.description,
      subcategories: category.subcategories || [],
      keywords: category.keywords || [],
      iconKey: category.iconKey,
      imageUrl: category.imageUrl || '',
      startingPrice: typeof category.startingPrice === 'number' && category.startingPrice > 0 ? category.startingPrice : null,
      currency: category.currency || 'INR',
      estimatedDuration: category.estimatedDuration || '',
      deliveryEstimate: category.deliveryEstimate || '',
      packages: Array.isArray(category.packages) ? category.packages : [],
      availabilityStatus: category.availabilityStatus,
      isActive: category.isActive,
      isFeatured: Boolean(category.isFeatured),
      supportedCities: category.supportedCities || [],
      displayOrder: category.displayOrder || 0,
      ...availability,
      metrics: {
        providerCount: matchingProviders.length,
        verifiedProviderCount: verifiedCount,
        averageRating,
        reviewCount,
        completedJobsCount,
      },
      sampleProviders: matchingProviders.slice(0, 4).map(toPublicProvider),
    };
  }

  async getLandingData({ city } = {}) {
    await ensureMarketplaceBootstrapped();

    const [settings, categories, metricsData] = await Promise.all([
      MarketplaceSettings.findOne({ key: 'public-landing' }).lean(),
      ServiceCategory.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).lean(),
      this._loadPublicMetrics(),
    ]);

    const activeLocations = (settings?.supportedLocations || [])
      .filter((loc) => loc.isActive)
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));

    const activeCitiesSet = new Set(activeLocations.map((loc) => normalizeText(loc.city)));
    const selectedCity = city ? String(city).trim() : '';

    const enrichedCategories = categories.map((category) =>
      this._enrichCategory(category, selectedCity, activeCitiesSet, metricsData.providers, metricsData.completedMap)
    );

    const pillars = {
      everyday_help: enrichedCategories.filter((cat) => cat.pillar === 'everyday_help'),
      home_services: enrichedCategories.filter((cat) => cat.pillar === 'home_services'),
      digital_freelance: enrichedCategories.filter((cat) => cat.pillar === 'digital_freelance'),
    };

    const featured = enrichedCategories.filter((cat) => cat.isFeatured);
    const popularServices = featured.length > 0
      ? featured.slice(0, 6)
      : enrichedCategories.filter((cat) => cat.availabilityStatus === 'operational').slice(0, 6);

    const digitalProviders = metricsData.providers
      .filter((worker) => pillars.digital_freelance.some((cat) => workerMatchesCategory(worker, cat)))
      .slice(0, 6)
      .map(toPublicProvider);

    const approvedTestimonials = (settings?.testimonials || [])
      .filter((item) => item.isApproved)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const publishedFaqs = (settings?.faqs || [])
      .filter((faq) => faq.isPublished)
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    return {
      hero: settings?.hero || {},
      promoBanner: settings?.promoBanner || { enabled: false },
      supportedLocations: activeLocations,
      sectionOrder: settings?.sectionOrder || [],
      categories: enrichedCategories,
      pillars,
      popularServices,
      digitalProviders,
      faqs: publishedFaqs,
      testimonials: approvedTestimonials,
      socialLinks: settings?.socialLinks || {},
      platformStats: {
        ...metricsData.platformStats,
        totalCategories: enrichedCategories.length,
        operationalCategories: enrichedCategories.filter((cat) => cat.availabilityStatus === 'operational').length,
        supportedCitiesCount: activeLocations.length,
      },
    };
  }

  async searchMarketplace({ q = '', city = '', pillar = '', serviceType = '' } = {}) {
    await ensureMarketplaceBootstrapped();

    const [settings, categories, metricsData] = await Promise.all([
      MarketplaceSettings.findOne({ key: 'public-landing' }).lean(),
      ServiceCategory.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).lean(),
      this._loadPublicMetrics(),
    ]);

    const activeLocations = (settings?.supportedLocations || []).filter((loc) => loc.isActive);
    const activeCitiesSet = new Set(activeLocations.map((loc) => normalizeText(loc.city)));
    const normalizedQuery = normalizeText(q);
    const tokens = tokenizeQuery(q);

    const scoredCategories = categories
      .filter((category) => {
        if (pillar && category.pillar !== pillar) return false;
        if (serviceType && ['local', 'digital'].includes(serviceType) && category.serviceType !== serviceType) return false;
        return true;
      })
      .map((category) => {
        const enriched = this._enrichCategory(category, city, activeCitiesSet, metricsData.providers, metricsData.completedMap);
        if (!normalizedQuery) return { item: enriched, score: 1 };

        const nameNorm = normalizeText(category.name);
        const descNorm = normalizeText(`${category.shortDesc} ${category.description}`);
        const subNorm = normalizeText((category.subcategories || []).join(' '));
        const kwNorm = (category.keywords || []).map((k) => normalizeText(k));

        let score = 0;
        if (nameNorm === normalizedQuery) score += 140;
        else if (nameNorm.includes(normalizedQuery)) score += 90;
        if (kwNorm.some((kw) => kw === normalizedQuery)) score += 120;
        else if (kwNorm.some((kw) => normalizedQuery.includes(kw) || kw.includes(normalizedQuery))) score += 60;
        if (subNorm.includes(normalizedQuery)) score += 45;
        if (descNorm.includes(normalizedQuery)) score += 25;

        for (const token of tokens) {
          if (nameNorm.includes(token)) score += 22;
          if (kwNorm.some((kw) => kw.includes(token))) score += 16;
          if (subNorm.includes(token)) score += 12;
          if (descNorm.includes(token)) score += 4;
        }

        return { item: enriched, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || (a.item.displayOrder - b.item.displayOrder));

    const maxScore = scoredCategories[0]?.score || 0;
    const filteredCategories = (normalizedQuery && maxScore >= 60
      ? scoredCategories.filter((entry) => entry.score >= 25)
      : scoredCategories
    ).map((entry) => entry.item);

    const matchingProviders = normalizedQuery
      ? metricsData.providers
          .filter((worker) => {
            const nameNorm = normalizeText(worker.fullName || '');
            const skillsNorm = normalizeText((worker.skills || []).join(' '));
            return tokens.some((token) => nameNorm.includes(token) || skillsNorm.includes(token));
          })
          .slice(0, 6)
          .map(toPublicProvider)
      : [];

    const grouped = {
      everyday_help: filteredCategories.filter((c) => c.pillar === 'everyday_help'),
      home_services: filteredCategories.filter((c) => c.pillar === 'home_services'),
      digital_freelance: filteredCategories.filter((c) => c.pillar === 'digital_freelance'),
    };

    const pillarOrder = [...new Set(filteredCategories.map((c) => c.pillar))];

    return {
      query: q,
      city,
      categories: filteredCategories,
      grouped,
      pillarOrder,
      providers: matchingProviders,
      totalMatches: filteredCategories.length + matchingProviders.length,
    };
  }

  async getCategoryBySlug(slug, { city = '' } = {}) {
    await ensureMarketplaceBootstrapped();

    const [settings, category, metricsData] = await Promise.all([
      MarketplaceSettings.findOne({ key: 'public-landing' }).lean(),
      ServiceCategory.findOne({ slug: String(slug || '').toLowerCase(), isActive: true }).lean(),
      this._loadPublicMetrics(),
    ]);

    if (!category) {
      throw new ApiError(404, 'Service category not found');
    }

    const activeLocations = (settings?.supportedLocations || []).filter((loc) => loc.isActive);
    const activeCitiesSet = new Set(activeLocations.map((loc) => normalizeText(loc.city)));
    const enriched = this._enrichCategory(category, city, activeCitiesSet, metricsData.providers, metricsData.completedMap);

    const relatedCategories = await ServiceCategory.find({
      pillar: category.pillar,
      isActive: true,
      _id: { $ne: category._id },
    }).sort({ displayOrder: 1 }).limit(4).lean();

    return {
      category: enriched,
      supportedLocations: activeLocations,
      relatedCategories: relatedCategories.map((rel) =>
        this._enrichCategory(rel, city, activeCitiesSet, metricsData.providers, metricsData.completedMap)
      ),
    };
  }

  // ==================== ADMIN MANAGEMENT ====================
  async getAdminMarketplaceConfig() {
    await ensureMarketplaceBootstrapped();

    const [settings, categories] = await Promise.all([
      MarketplaceSettings.findOne({ key: 'public-landing' }).lean(),
      ServiceCategory.find().sort({ displayOrder: 1, name: 1 }).lean(),
    ]);

    return { settings, categories };
  }

  async updateSettings(adminId, payload) {
    await ensureMarketplaceBootstrapped();

    const settings = await MarketplaceSettings.findOne({ key: 'public-landing' });
    if (!settings) throw new ApiError(404, 'Marketplace settings not found');

    if (payload.hero) {
      settings.hero = {
        ...settings.hero.toObject(),
        ...payload.hero,
      };
    }

    if (payload.promoBanner) {
      settings.promoBanner = {
        ...settings.promoBanner.toObject(),
        ...payload.promoBanner,
      };
    }

    if (Array.isArray(payload.supportedLocations)) {
      settings.supportedLocations = payload.supportedLocations.map((loc, index) => ({
        city: String(loc.city || '').trim(),
        state: String(loc.state || '').trim(),
        isActive: loc.isActive !== undefined ? Boolean(loc.isActive) : true,
        displayOrder: Number.isFinite(Number(loc.displayOrder)) ? Number(loc.displayOrder) : index + 1,
      })).filter((loc) => loc.city);
    }

    if (Array.isArray(payload.sectionOrder)) {
      settings.sectionOrder = payload.sectionOrder;
    }

    if (payload.socialLinks) {
      settings.socialLinks = {
        ...settings.socialLinks.toObject(),
        ...payload.socialLinks,
      };
    }

    settings.updatedBy = adminId;
    await settings.save();
    return settings;
  }

  async upsertCategory(categoryId, payload) {
    await ensureMarketplaceBootstrapped();

    const allowedFields = [
      'name', 'jobCategory', 'pillar', 'phase', 'serviceType', 'requiresLocation',
      'shortDesc', 'description', 'subcategories', 'keywords', 'iconKey', 'imageUrl',
      'startingPrice', 'estimatedDuration', 'deliveryEstimate', 'packages',
      'availabilityStatus', 'isActive', 'isFeatured', 'supportedCities', 'displayOrder',
    ];

    if (categoryId) {
      if (!mongoose.Types.ObjectId.isValid(categoryId)) {
        throw new ApiError(400, 'Invalid category ID');
      }
      const category = await ServiceCategory.findById(categoryId);
      if (!category) throw new ApiError(404, 'Service category not found');

      for (const field of allowedFields) {
        if (payload[field] !== undefined) {
          category[field] = payload[field];
        }
      }
      if (category.serviceType === 'digital') {
        category.requiresLocation = false;
      }
      await category.save();
      return category;
    }

    const slug = String(payload.slug || payload.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!slug) throw new ApiError(400, 'Category slug or name is required');

    const created = await ServiceCategory.create({
      ...payload,
      slug,
      jobCategory: payload.jobCategory || payload.name,
      requiresLocation: payload.serviceType === 'digital' ? false : payload.requiresLocation !== false,
    });
    return created;
  }

  async updateFaqs(adminId, faqs = []) {
    await ensureMarketplaceBootstrapped();

    const settings = await MarketplaceSettings.findOne({ key: 'public-landing' });
    if (!settings) throw new ApiError(404, 'Marketplace settings not found');

    settings.faqs = faqs.map((item, idx) => ({
      ...(item._id && mongoose.Types.ObjectId.isValid(item._id) ? { _id: item._id } : {}),
      question: String(item.question || '').trim(),
      answer: String(item.answer || '').trim(),
      category: String(item.category || 'General').trim(),
      isPublished: item.isPublished !== undefined ? Boolean(item.isPublished) : true,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : idx + 1,
    })).filter((item) => item.question && item.answer);

    settings.updatedBy = adminId;
    await settings.save();
    return settings.faqs;
  }

  async addTestimonial(adminId, payload) {
    await ensureMarketplaceBootstrapped();

    const settings = await MarketplaceSettings.findOne({ key: 'public-landing' });
    if (!settings) throw new ApiError(404, 'Marketplace settings not found');

    settings.testimonials.push({
      authorName: String(payload.authorName || '').trim(),
      roleLabel: String(payload.roleLabel || 'Verified Customer').trim(),
      city: String(payload.city || '').trim(),
      serviceCategory: String(payload.serviceCategory || '').trim(),
      quote: String(payload.quote || '').trim(),
      rating: Math.min(5, Math.max(1, Number(payload.rating) || 5)),
      isApproved: Boolean(payload.isApproved),
    });

    settings.updatedBy = adminId;
    await settings.save();
    return settings.testimonials;
  }

  async updateTestimonial(adminId, testimonialId, payload) {
    await ensureMarketplaceBootstrapped();

    const settings = await MarketplaceSettings.findOne({ key: 'public-landing' });
    if (!settings) throw new ApiError(404, 'Marketplace settings not found');

    const item = settings.testimonials.id(testimonialId);
    if (!item) throw new ApiError(404, 'Testimonial not found');

    if (payload.isApproved !== undefined) item.isApproved = Boolean(payload.isApproved);
    if (payload.quote !== undefined) item.quote = String(payload.quote).trim();
    if (payload.authorName !== undefined) item.authorName = String(payload.authorName).trim();
    if (payload.roleLabel !== undefined) item.roleLabel = String(payload.roleLabel).trim();
    if (payload.city !== undefined) item.city = String(payload.city).trim();
    if (payload.serviceCategory !== undefined) item.serviceCategory = String(payload.serviceCategory).trim();
    if (payload.rating !== undefined) item.rating = Math.min(5, Math.max(1, Number(payload.rating) || 5));

    settings.updatedBy = adminId;
    await settings.save();
    return settings.testimonials;
  }

  async deleteTestimonial(adminId, testimonialId) {
    await ensureMarketplaceBootstrapped();

    const settings = await MarketplaceSettings.findOne({ key: 'public-landing' });
    if (!settings) throw new ApiError(404, 'Marketplace settings not found');

    const item = settings.testimonials.id(testimonialId);
    if (!item) throw new ApiError(404, 'Testimonial not found');

    item.deleteOne();
    settings.updatedBy = adminId;
    await settings.save();
    return settings.testimonials;
  }
}

module.exports = new MarketplaceService();
