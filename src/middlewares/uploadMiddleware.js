// const multer = require('multer');

// // Store files in memory as Buffer
// const storage = multer.memoryStorage();

// const fileFilter = (req, file, cb) => {
//   if (file.mimetype.startsWith('image/')) {
//     cb(null, true);
//   } else {
//     cb(new Error('Only image files are allowed!'), false);
//   }
// };

// const upload = multer({
//   storage,
//   fileFilter,
//   limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit per file
// });

// // Middleware to handle multiple image uploads for Jobs (max 5 images)
// exports.uploadJobImages = upload.array('images', 5);




const multer = require('multer');
const ApiError = require('../utils/ApiError');

const storage = multer.memoryStorage();
const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image')) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Only images are allowed'), false);
  }
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

exports.uploadJobImages = upload.array('images', 5);

// NEW: Single file upload for Chat Images
exports.uploadChatImage = upload.single('image'); // Expects field name 'image'

exports.uploadChatDocument = multer({ storage, limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('file');

const uploadChatAudio = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const isAudio = file.mimetype.startsWith('audio/') || file.mimetype === 'video/mp4';
    cb(isAudio ? null : new ApiError(400, 'Choose a supported audio recording.'), isAudio);
  },
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});
exports.uploadChatAudio = uploadChatAudio.single('file');

// FIX: Added missing uploadAvatar export for Profile Pictures
exports.uploadAvatar = upload.single('avatar');
