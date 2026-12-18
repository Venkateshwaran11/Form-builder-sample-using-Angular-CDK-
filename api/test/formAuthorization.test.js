const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getActorId,
  evaluateFormAccess,
  hasFormPermission,
  evaluatePublicFormAccess
} = require('../_src/middlewares/formAuthorization.middleware');

test('getActorId supports existing JWT payload shapes', () => {
  assert.equal(getActorId({ user: { user: 'user-1' } }), 'user-1');
  assert.equal(getActorId({ user: { user: 'user-1', id: 'ignored' } }), 'user-1');
  assert.equal(getActorId({ user: 'user-1' }), 'user-1');
  assert.equal(getActorId({ user: { id: 'user-2' } }), 'user-2');
  assert.equal(getActorId({ user: { _id: 'user-3' } }), 'user-3');
  assert.equal(getActorId({}), null);
});

test('createdBy grants owner access for legacy forms without assignments', () => {
  const access = evaluateFormAccess({
    actorId: 'owner-1',
    accountRole: 'user',
    form: { createdBy: 'owner-1', assignments: [] }
  });

  assert.equal(access.effectiveRole, 'owner');
  assert.equal(hasFormPermission(access, 'view'), true);
  assert.equal(hasFormPermission(access, 'edit'), true);
  assert.equal(hasFormPermission(access, 'delete'), true);
});

test('admin receives workspace-wide form permissions', () => {
  const access = evaluateFormAccess({
    actorId: 'admin-1',
    accountRole: 'admin',
    form: { createdBy: 'owner-1', assignments: [] }
  });

  assert.equal(access.isAdmin, true);
  assert.equal(access.effectiveRole, 'admin');
  assert.equal(hasFormPermission(access, 'view'), true);
  assert.equal(hasFormPermission(access, 'edit'), true);
  assert.equal(hasFormPermission(access, 'delete'), true);
});

test('editor can view and edit but cannot delete', () => {
  const access = evaluateFormAccess({
    actorId: 'editor-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [{ userId: 'editor-1', role: 'editor' }]
    }
  });

  assert.equal(access.effectiveRole, 'editor');
  assert.equal(hasFormPermission(access, 'view'), true);
  assert.equal(hasFormPermission(access, 'edit'), true);
  assert.equal(hasFormPermission(access, 'delete'), false);
});

test('viewer is read-only', () => {
  const access = evaluateFormAccess({
    actorId: 'viewer-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [{ userId: 'viewer-1', role: 'viewer' }]
    }
  });

  assert.equal(access.effectiveRole, 'viewer');
  assert.equal(hasFormPermission(access, 'view'), true);
  assert.equal(hasFormPermission(access, 'edit'), false);
  assert.equal(hasFormPermission(access, 'delete'), false);
});

test('respondent can respond but cannot view, edit or delete private form metadata', () => {
  const access = evaluateFormAccess({
    actorId: 'respondent-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [{ userId: 'respondent-1', role: 'respondent' }]
    }
  });

  assert.equal(access.effectiveRole, 'respondent');
  assert.equal(hasFormPermission(access, 'respond'), true);
  assert.equal(hasFormPermission(access, 'view'), false);
  assert.equal(hasFormPermission(access, 'edit'), false);
  assert.equal(hasFormPermission(access, 'delete'), false);
});

test('unassigned user has no form permissions', () => {
  const access = evaluateFormAccess({
    actorId: 'other-1',
    accountRole: 'user',
    form: { createdBy: 'owner-1', assignments: [] }
  });

  assert.equal(access.effectiveRole, null);
  assert.deepEqual(access.permissions, []);
});

test('public forms allow anonymous access and return published configuration only', () => {
  const result = evaluatePublicFormAccess({
    isAuthenticated: false,
    actorAccess: null,
    form: { visibility: 'Public' }
  });

  assert.equal(result.allowed, true);
  assert.equal(result.publishedConfigurationOnly, true);
});

test('missing visibility is private and hidden from anonymous users', () => {
  const result = evaluatePublicFormAccess({
    isAuthenticated: false,
    actorAccess: null,
    form: {}
  });

  assert.equal(result.visibility, 'Private');
  assert.equal(result.allowed, false);
  assert.equal(result.shouldHideAnonymousResource, true);
});

test('protected forms allow assigned respondents', () => {
  const respondentAccess = evaluateFormAccess({
    actorId: 'respondent-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [{ userId: 'respondent-1', role: 'respondent' }]
    }
  });

  const result = evaluatePublicFormAccess({
    isAuthenticated: true,
    actorAccess: respondentAccess,
    form: { visibility: 'Protected' }
  });

  assert.equal(result.allowed, true);
  assert.equal(result.publishedConfigurationOnly, true);
});

test('anonymous protected form access is denied', () => {
  const result = evaluatePublicFormAccess({
    isAuthenticated: false,
    actorAccess: null,
    form: { visibility: 'Protected' }
  });

  assert.equal(result.allowed, false);
  assert.equal(result.shouldHideAnonymousResource, true);
});

test('admin access requires a valid actor ID', () => {
  for (const actorId of [null, undefined, '', '   ']) {
    const access = evaluateFormAccess({
      actorId,
      accountRole: 'admin',
      form: { createdBy: 'owner-1', assignments: [] }
    });

    assert.equal(access.isAdmin, false);
    assert.equal(access.effectiveRole, null);
    assert.deepEqual(access.permissions, []);
  }

  const accessWithoutForm = evaluateFormAccess({
    actorId: null,
    accountRole: 'admin'
  });
  assert.equal(accessWithoutForm.isAdmin, false);
  assert.equal(accessWithoutForm.effectiveRole, null);
  assert.deepEqual(accessWithoutForm.permissions, []);
});

test('authenticated access to private forms is denied by public-access policy', () => {
  const result = evaluatePublicFormAccess({
    isAuthenticated: true,
    actorAccess: evaluateFormAccess({
      actorId: 'owner-1',
      accountRole: 'user',
      form: { createdBy: 'owner-1', assignments: [] }
    }),
    form: { visibility: 'Private' }
  });

  assert.equal(result.allowed, false);
  assert.equal(result.visibility, 'Private');
  assert.equal(result.shouldHideAnonymousResource, false);
});

test('protected forms deny viewers', () => {
  const viewerAccess = evaluateFormAccess({
    actorId: 'viewer-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [{ userId: 'viewer-1', role: 'viewer' }]
    }
  });

  const result = evaluatePublicFormAccess({
    isAuthenticated: true,
    actorAccess: viewerAccess,
    form: { visibility: 'Protected' }
  });

  assert.equal(result.allowed, false);
});

test('protected forms allow admins with a valid actor ID', () => {
  const adminAccess = evaluateFormAccess({
    actorId: 'admin-1',
    accountRole: 'admin',
    form: { createdBy: 'owner-1', assignments: [] }
  });

  const result = evaluatePublicFormAccess({
    isAuthenticated: true,
    actorAccess: adminAccess,
    form: { visibility: 'Protected' }
  });

  assert.equal(result.allowed, true);
  assert.equal(result.publishedConfigurationOnly, true);
});

test('unknown visibility values fail closed as private', () => {
  for (const visibility of ['Internal', 'public', null, '']) {
    const form = visibility === null || visibility === ''
      ? { visibility }
      : { visibility };
    const result = evaluatePublicFormAccess({
      isAuthenticated: false,
      actorAccess: null,
      form
    });

    assert.equal(result.visibility, 'Private');
    assert.equal(result.allowed, false);
    assert.equal(result.shouldHideAnonymousResource, true);
  }
});

test('public policy may allow public form visibility without evaluating configuration contents', () => {
  const result = evaluatePublicFormAccess({
    isAuthenticated: false,
    actorAccess: null,
    form: { visibility: 'Public' }
  });

  assert.equal(result.allowed, true);
  assert.equal(result.publishedConfigurationOnly, true);
  assert.equal(Object.prototype.hasOwnProperty.call(result, 'publishedConfigurationAvailable'), false);
});

test('hasFormPermission safely handles malformed access and permissions', () => {
  assert.equal(hasFormPermission(null, 'view'), false);
  assert.equal(hasFormPermission({}, 'view'), false);
  assert.equal(hasFormPermission({ permissions: null }, 'view'), false);
  assert.equal(hasFormPermission({ permissions: 'view' }, 'view'), false);
  assert.equal(hasFormPermission({ permissions: ['view'] }, null), false);
  assert.equal(hasFormPermission({ permissions: ['view'] }, 'view'), true);
});

test('conflicting duplicate assignments fail closed', () => {
  const access = evaluateFormAccess({
    actorId: 'user-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [
        { userId: 'user-1', role: 'viewer' },
        { userId: 'user-1', role: 'editor' }
      ]
    }
  });

  assert.equal(access.effectiveRole, null);
  assert.deepEqual(access.permissions, []);
});

test('duplicate assignments with the same valid role remain allowed', () => {
  const access = evaluateFormAccess({
    actorId: 'user-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [
        { userId: 'user-1', role: 'viewer' },
        { userId: 'user-1', role: 'viewer' }
      ]
    }
  });

  assert.equal(access.effectiveRole, 'viewer');
  assert.equal(hasFormPermission(access, 'view'), true);
  assert.equal(hasFormPermission(access, 'edit'), false);
});

test('unknown duplicate assignment roles do not create permissions', () => {
  const access = evaluateFormAccess({
    actorId: 'user-1',
    accountRole: 'user',
    form: {
      createdBy: 'owner-1',
      assignments: [
        { userId: 'user-1', role: 'unknown' },
        { userId: 'user-1', role: 'unknown' }
      ]
    }
  });

  assert.equal(access.effectiveRole, null);
  assert.deepEqual(access.permissions, []);
});
