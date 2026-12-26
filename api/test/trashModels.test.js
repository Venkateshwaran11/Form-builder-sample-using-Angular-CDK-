const test = require('node:test');
const assert = require('node:assert/strict');

const Form = require('../_src/models/Form');
const Response = require('../_src/models/Response');
const Setting = require('../_src/models/Setting');

test('trash fields have backward-compatible defaults', () => {
  const form = new Form({ name: 'trash-test', displayName: 'Trash test', createdBy: 'admin-1' });
  const response = new Response({ formId: 'trash-test', data: { answer: true } });

  assert.equal(form.trashStatus, 'active');
  assert.equal(form.deletedAt, null);
  assert.equal(form.deletedBy, null);
  assert.equal(form.purgeAt, null);
  assert.equal(response.schema.path('trashStatus'), undefined);
  assert.equal(response.schema.path('deletedAt'), undefined);
  assert.equal(response.schema.path('deletedBy'), undefined);
  assert.equal(response.schema.path('purgeAt'), undefined);
});

test('form trash purge and response form indexes are declared', () => {
  assert.ok(Form.schema.indexes().some(([fields]) =>
    fields.deletedAt === 1 && fields.purgeAt === 1));
  assert.ok(Response.schema.indexes().some(([fields]) =>
    fields.formId === 1 && fields.submittedAt === -1));
});

test('FormTrashSetting is canonical and Setting is a compatibility alias', () => {
  const canonicalModel = require('../_src/models/FormTrashSetting');
  assert.equal(canonicalModel.modelName, 'FormTrashSetting');
  assert.equal(Setting.TRASH_RETENTION_DAYS_KEY, 'formTrashRetention');
  assert.equal(Setting.DEFAULT_TRASH_RETENTION_DAYS, 30);
  assert.equal(typeof Setting.getTrashRetentionDays, 'function');
  assert.equal(typeof Setting.setTrashRetentionDays, 'function');
});
