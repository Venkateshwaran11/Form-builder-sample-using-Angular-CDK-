const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'formTrashRetention' },
  retentionDays: { type: Number, required: true, default: 30, min: 1, max: 3650 },
  updatedBy: { type: String, default: null }
}, { timestamps: true });
module.exports = mongoose.models.FormTrashSetting || mongoose.model('FormTrashSetting', schema);
