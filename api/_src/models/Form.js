const mongoose = require('mongoose');

const FormSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  displayName: { type: String, required: true },
  status: {
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft'
  },
  currentPublishedVersion: { type: Number, default: null },
  latestVersion: { type: Number, default: 0 }, // Highest published version number
  hasDraftChanges: { type: Boolean, default: true },

  // Working draft configuration edited in Form Builder
  draftConfig: { type: Array, default: [] },

  // Active published configuration served to public respondents
  publishedConfig: { type: Array, default: [] },

  // Legacy field preserved for backward compatibility
  config: { type: Array, default: [] },
  visibility : {type:String, enum:['Public','Private','Protected']},
  publishedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  createdBy: { type: String, required: true },
  modifiedBy: { type: String, default: null },
  deletedAt: { type: Date, default: null },
  deletedBy: { type: String, default: null },
  purgeAt: { type: Date, default: null },
  // Compatibility for the completed backend contract; trashed state is primarily deletedAt/purgeAt.
  trashStatus: { type: String, enum: ['active', 'trashed'], default: 'active', index: true },
  assignments: [
    {
      userId: { type: String, required: true },
      userEmail: { type: String, required: true },
      role: { type: String, enum: ['owner', 'editor', 'viewer', 'respondent'], default: 'editor' }
    }
  ]
});

FormSchema.index({ deletedAt: 1, purgeAt: 1 });
FormSchema.index({ trashStatus: 1, deletedAt: 1, purgeAt: 1 });

// Synchronize draftConfig and config so legacy code reading/writing either works smoothly
FormSchema.pre('save', function(next) {
  if ((!this.draftConfig || this.draftConfig.length === 0) && (this.config && this.config.length > 0)) {
    this.draftConfig = this.config;
  }
  if ((!this.config || this.config.length === 0) && (this.draftConfig && this.draftConfig.length > 0)) {
    this.config = this.draftConfig;
  }
  next();
});

module.exports = mongoose.model('Form', FormSchema);
