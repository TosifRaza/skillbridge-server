const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Job title is required'],
    trim: true,
    maxlength: 100,
  },
  description: {
    type: String,
    required: [true, 'Job description is required'],
    trim: true,
    maxlength: 2000,
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    enum: [
      // Phase 1
      'House Cleaning', 'Moving Help', 'Moving Helper', 'Gardening & Landscaping', 'Gardening', 'Event Staffing', 'Event Helper', 'General Labor', 'Loading/Unloading',
      // Phase 2
      'Electrical Work', 'Electrician', 'Plumbing', 'Plumber', 'Carpentry', 'Carpenter', 'Painting', 'Painter', 'Appliance Repair', 'TV Repair', 'AC Repair',
      // Phase 3
      'Web & App Development', 'Web Development', 'Graphic Design', 'Video & Audio Editing', 'Video Editing', 'Content & Copywriting', 'Content Writing', 'Data Entry & Virtual Assistance', 'Data Entry'
    ],
  },
  budget: {
    type: Number,
    required: [true, 'Budget is required'],
    min: [0, 'Budget cannot be negative'],
  },
  // Frozen price once a worker is hired; differs from budget when the customer accepts a bid.
  contractAmount: {
    type: Number,
    default: null,
    min: [0, 'Contract amount cannot be negative'],
  },
  deadline: {
    type: Date,
    required: [true, 'Deadline is required'],
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      index: '2dsphere',
    },
    address: {
      type: String,
      trim: true,
    }
  },
  images: [{
    url: String,
    public_id: String,
  }],
  status: {
    type: String,
    enum: ['Open', 'Assigned', 'In-Progress', 'Completed', 'Cancelled', 'Closed'],
    default: 'Open',
  },
  // ADDED: Service Type for Hybrid Model
  serviceType: {
    type: String,
    enum: ['local', 'digital'],
    default: 'local',
  },
  bookingType: {
    type: String,
    enum: ['marketplace', 'direct'],
    default: 'marketplace',
  },
  hiredProvider: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null, // Defaults to null until someone is hired
  },
  workSubmittedAt: {
    type: Date,
    default: null,
  },
  workCompletionMessage: {
    type: String,
    default: '',
  },
  customerApproved: {
    type: Boolean,
    default: false,
  },
  customerApprovedAt: {
    type: Date,
    default: null,
  },
  paymentMethod: {
    type: String,
    default: '',
  },
  paidAmount: {
    type: Number,
    default: 0,
  },
  paymentReference: {
    type: String,
    default: '',
    trim: true,
    maxlength: 64,
  },
  workerPaymentConfirmedAt: {
    type: Date,
    default: null,
  },
  completedAt: {
    type: Date,
    default: null,
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  // hiredProvider will be added in Application Module
}, { timestamps: true });

// Create a text index for search functionality
jobSchema.index({ title: 'text', description: 'text', category: 'text' });

module.exports = mongoose.model('Job', jobSchema);
