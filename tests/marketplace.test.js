process.env.MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/skillbridge_test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_value';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_value';

const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const User = require('../src/models/User');
const Job = require('../src/models/Job');
const ServiceCategory = require('../src/models/ServiceCategory');
const MarketplaceSettings = require('../src/models/MarketplaceSettings');

let mongoServer;
let adminToken;
let customerToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const adminUser = await User.create({
    email: 'admin@skillbridge.com',
    password: 'Password123',
    role: 'admin',
    fullName: 'Admin Operator',
  });
  const customerUser = await User.create({
    email: 'customer@skillbridge.com',
    password: 'Password123',
    role: 'customer',
    fullName: 'Customer One',
  });
  await User.create({
    email: 'private.worker@skillbridge.com',
    password: 'Password123',
    role: 'provider',
    fullName: 'Aarav Mehta',
    phone: '+919999988888',
    skills: ['House Cleaning', 'Deep Home Cleaning'],
    verificationStatus: 'Verified',
    averageRating: 4.8,
    totalReviews: 12,
    addresses: [{ street: '42 Secret Lane', city: 'Mumbai', zip: '400001', isDefault: true }],
  });

  adminToken = jwt.sign({ id: adminUser._id, role: 'admin' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '1h' });
  customerToken = jwt.sign({ id: customerUser._id, role: 'customer' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '1h' });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Public & Admin Marketplace API', () => {
  test('GET /api/v1/marketplace/landing returns all 3 service pillars, real metrics, and redacts private user fields', async () => {
    const res = await request(app).get('/api/v1/marketplace/landing?city=Mumbai');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const { data } = res.body;
    expect(data.pillars.everyday_help).toHaveLength(5);
    expect(data.pillars.home_services).toHaveLength(5);
    expect(data.pillars.digital_freelance).toHaveLength(5);

    const houseCleaning = data.pillars.everyday_help.find((c) => c.slug === 'house-cleaning');
    expect(houseCleaning.isOperational).toBe(true);
    expect(houseCleaning.availableInSelectedCity).toBe(true);
    expect(houseCleaning.metrics.providerCount).toBe(1);
    expect(houseCleaning.metrics.verifiedProviderCount).toBe(1);
    expect(houseCleaning.metrics.averageRating).toBe(4.8);
    expect(houseCleaning.metrics.reviewCount).toBe(12);

    // Ensure PII is never leaked on public endpoints
    const serialized = JSON.stringify(data);
    expect(serialized).not.toContain('private.worker@skillbridge.com');
    expect(serialized).not.toContain('+919999988888');
    expect(serialized).not.toContain('42 Secret Lane');
    expect(serialized).not.toContain('400001');

    // Phase 2 and 3 default to coming_soon
    const electrical = data.pillars.home_services.find((c) => c.slug === 'electrical-work');
    expect(electrical.availabilityStatus).toBe('coming_soon');
    expect(electrical.isOperational).toBe(false);

    const webDev = data.pillars.digital_freelance.find((c) => c.slug === 'web-app-development');
    expect(webDev.requiresLocation).toBe(false);

    // Testimonials are strictly empty unless admin-approved
    expect(data.testimonials).toEqual([]);
  });

  test('Digital services remain accessible regardless of unsupported physical city', async () => {
    const res = await request(app).get('/api/v1/marketplace/landing?city=UnknownTown');
    expect(res.status).toBe(200);
    const houseCleaning = res.body.data.pillars.everyday_help.find((c) => c.slug === 'house-cleaning');
    expect(houseCleaning.availableInSelectedCity).toBe(false);

    // Activate web dev temporarily to check digital independence
    const webDoc = await ServiceCategory.findOne({ slug: 'web-app-development' });
    webDoc.availabilityStatus = 'operational';
    await webDoc.save();

    const res2 = await request(app).get('/api/v1/marketplace/landing?city=UnknownTown');
    const webDev = res2.body.data.pillars.digital_freelance.find((c) => c.slug === 'web-app-development');
    expect(webDev.isOperational).toBe(true);
    expect(webDev.availableInSelectedCity).toBe(true);

    // Reset back
    webDoc.availabilityStatus = 'coming_soon';
    await webDoc.save();
  });

  test('GET /api/v1/marketplace/search matches natural-language queries across all 3 pillars', async () => {
    const queries = [
      ['clean my house', 'house-cleaning'],
      ['electrician near me', 'electrical-work'],
      ['ac repair', 'appliance-repair'],
      ['help moving furniture', 'moving-help'],
      ['wedding event staff', 'event-staffing'],
      ['build a website', 'web-app-development'],
      ['design a logo', 'graphic-design'],
      ['edit a youtube video', 'video-audio-editing'],
    ];

    for (const [q, expectedSlug] of queries) {
      const res = await request(app).get(`/api/v1/marketplace/search?q=${encodeURIComponent(q)}`);
      expect(res.status).toBe(200);
      expect(res.body.data.categories.length).toBeGreaterThan(0);
      expect(res.body.data.categories[0].slug).toBe(expectedSlug);
    }
  });

  test('Admin marketplace routes enforce RBAC and allow category activation & testimonial approval', async () => {
    const unauthorized = await request(app).get('/api/v1/admin/marketplace');
    expect(unauthorized.status).toBe(401);

    const forbidden = await request(app)
      .get('/api/v1/admin/marketplace')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const adminList = await request(app)
      .get('/api/v1/admin/marketplace')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.categories.length).toBe(15);

    const electrical = adminList.body.data.categories.find((c) => c.slug === 'electrical-work');
    const activateRes = await request(app)
      .patch(`/api/v1/admin/marketplace/categories/${electrical._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ availabilityStatus: 'operational', startingPrice: 299, isFeatured: true });
    expect(activateRes.status).toBe(200);
    expect(activateRes.body.data.availabilityStatus).toBe('operational');
    expect(activateRes.body.data.startingPrice).toBe(299);

    const testimonialRes = await request(app)
      .post('/api/v1/admin/marketplace/testimonials')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        authorName: 'Riya S.',
        roleLabel: 'Verified Customer',
        city: 'Mumbai',
        serviceCategory: 'House Cleaning',
        quote: 'Punctual arrival and thorough deep cleaning across our entire flat.',
        rating: 5,
        isApproved: true,
      });
    expect(testimonialRes.status).toBe(201);

    const landingAfter = await request(app).get('/api/v1/marketplace/landing?city=Mumbai');
    expect(landingAfter.body.data.testimonials).toHaveLength(1);
    expect(landingAfter.body.data.testimonials[0].authorName).toBe('Riya S.');
  });

  test('Job model supports all 3 phase categories and remote digital jobs', async () => {
    const customer = await User.findOne({ role: 'customer' });
    const digitalJob = await Job.create({
      title: 'Build marketing landing page',
      description: 'Need responsive React site',
      category: 'Web & App Development',
      budget: 15000,
      deadline: new Date(Date.now() + 86400000 * 5),
      serviceType: 'digital',
      location: { type: 'Point', coordinates: [0, 0], address: 'Remote / Online' },
      customer: customer._id,
    });
    expect(digitalJob.category).toBe('Web & App Development');
    expect(digitalJob.serviceType).toBe('digital');

    await MarketplaceSettings.deleteMany({});
  });
});
