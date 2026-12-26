const Form = require('../models/Form');
const Response = require('../models/Response');
const Setting = require('../models/Setting');

const DEFAULT_RETENTION_DAYS = Setting.DEFAULT_TRASH_RETENTION_DAYS;

async function getRetentionDays() {
  return Setting.getTrashRetentionDays();
}

async function getSetting() {
  const retentionDays = await getRetentionDays();
  return { key: 'formTrashRetention', retentionDays };
}

async function setRetentionDays(retentionDays, updatedBy) {
  const setting = await Setting.setTrashRetentionDays(retentionDays, updatedBy);

  // Keep existing trash on the newly configured retention policy.
  const trashedForms = await Form.find({ trashStatus: 'trashed', deletedAt: { $ne: null } }).select('_id deletedAt');
  for (const form of trashedForms) {
    form.purgeAt = new Date(form.deletedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000);
    await form.save();
  }
  return {
    key: setting.key,
    retentionDays: setting.retentionDays,
    updatedBy: setting.updatedBy
  };
}

function purgeDate(now, retentionDays) {
  return new Date(now.getTime() + retentionDays * 24 * 60 * 60 * 1000);
}

async function moveToTrash(form, actorId) {
  const now = new Date();
  const retentionDays = await getRetentionDays();
  form.deletedAt = now;
  form.deletedBy = String(actorId);
  form.purgeAt = purgeDate(now, retentionDays);
  form.trashStatus = 'trashed';
  await form.save();
  return form;
}

async function restoreFromTrash(form) {
  form.deletedAt = null;
  form.deletedBy = null;
  form.purgeAt = null;
  form.trashStatus = 'active';
  await form.save();
  return form;
}

async function purgeExpiredTrash(now = new Date()) {
  const expiredForms = await Form.find({
    trashStatus: 'trashed',
    deletedAt: { $ne: null },
    purgeAt: { $ne: null, $lte: now }
  }).select('name');

  let purgedForms = 0;
  let purgedResponses = 0;
  for (const form of expiredForms) {
    const responseResult = await Response.deleteMany({ formId: form.name });
    const formResult = await Form.deleteOne({
      _id: form._id,
      trashStatus: 'trashed',
      purgeAt: { $lte: now },
      deletedAt: { $ne: null }
    });
    if (formResult.deletedCount > 0) {
      purgedForms += 1;
      purgedResponses += responseResult.deletedCount || 0;
    }
  }
  return { purgedForms, purgedResponses };
}

module.exports = {
  DEFAULT_RETENTION_DAYS,
  getRetentionDays,
  getSetting,
  setRetentionDays,
  moveToTrash,
  restoreFromTrash,
  purgeExpiredTrash
};
