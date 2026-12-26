const mongoose = require('mongoose');

const FormSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  displayName: { type: String, required: true },
  config: { type: Array, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  deletedAt: { type: Date, default: null },
  deletedBy: { type: String, default: null },
  purgeAt: { type: Date, default: null },
  trashStatus: { type: String, enum: ['active', 'trashed'], default: 'active', index: true }
});

FormSchema.index({ deletedAt: 1, purgeAt: 1 });
FormSchema.index({ trashStatus: 1, deletedAt: 1, purgeAt: 1 });

module.exports = mongoose.model('Form', FormSchema);
