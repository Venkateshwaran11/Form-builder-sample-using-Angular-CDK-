// Compatibility alias; no separate Setting model or collection is created.
const FormTrashSetting = require('./FormTrashSetting');

module.exports = {
  TRASH_RETENTION_DAYS_KEY: 'formTrashRetention',
  DEFAULT_TRASH_RETENTION_DAYS: 30,
  getTrashRetentionDays: async function() {
    const setting = await FormTrashSetting.findOne({ key: 'formTrashRetention' }).select('retentionDays').lean();
    return setting && setting.retentionDays ? setting.retentionDays : 30;
  },
  setTrashRetentionDays: async function(retentionDays, updatedBy = null) {
    return FormTrashSetting.findOneAndUpdate(
      { key: 'formTrashRetention' },
      { $set: { retentionDays, updatedBy } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  }
};
