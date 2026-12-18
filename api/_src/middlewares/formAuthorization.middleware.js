const FORM_PERMISSIONS = Object.freeze({
  view: 'view',
  edit: 'edit',
  delete: 'delete',
  respond: 'respond'
});

const FORM_ROLES = Object.freeze({
  owner: 'owner',
  editor: 'editor',
  viewer: 'viewer',
  respondent: 'respondent'
});

const ROLE_PERMISSIONS = Object.freeze({
  [FORM_ROLES.owner]: Object.freeze(['view', 'edit', 'delete', 'respond']),
  [FORM_ROLES.editor]: Object.freeze(['view', 'edit', 'respond']),
  [FORM_ROLES.viewer]: Object.freeze(['view']),
  [FORM_ROLES.respondent]: Object.freeze(['respond'])
});

function getActorId(req) {
  if (!req || !req.user) {
    return null;
  }

  if (typeof req.user === 'string' || typeof req.user === 'number') {
    return req.user;
  }

  const candidates = [req.user.user, req.user.id, req.user._id];
  for (const candidate of candidates) {
    if ((typeof candidate === 'string' && candidate) ||
        (typeof candidate === 'number')) {
      return candidate;
    }
  }
  return null;
}

function normalizeId(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    const normalized = value.trim();
    return normalized ? normalized : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function evaluateFormAccess({ actorId, accountRole, form }) {
  const normalizedActorId = normalizeId(actorId);

  if (!form) {
    const isAdmin = accountRole === 'admin' && Boolean(normalizedActorId);
    return {
      isAuthenticated: Boolean(normalizedActorId),
      isAdmin,
      effectiveRole: isAdmin ? 'admin' : null,
      permissions: isAdmin
        ? Object.freeze(['view', 'edit', 'delete', 'respond'])
        : Object.freeze([])
    };
  }

  if (accountRole === 'admin' && normalizedActorId) {
    return {
      isAuthenticated: Boolean(normalizedActorId),
      isAdmin: true,
      effectiveRole: 'admin',
      permissions: Object.freeze(['view', 'edit', 'delete', 'respond'])
    };
  }

  if (normalizedActorId && normalizeId(form.createdBy) === normalizedActorId) {
    return {
      isAuthenticated: true,
      isAdmin: false,
      effectiveRole: FORM_ROLES.owner,
      permissions: ROLE_PERMISSIONS[FORM_ROLES.owner]
    };
  }

  if (normalizedActorId) {
    const assignments = Array.isArray(form.assignments) ? form.assignments : [];
    const matchingRoles = [...new Set(assignments
      .filter(item =>
        item &&
        normalizeId(item.userId) === normalizedActorId &&
        ROLE_PERMISSIONS[item.role]
      )
      .map(item => item.role))];

    if (matchingRoles.length === 1) {
      const role = matchingRoles[0];
      return {
        isAuthenticated: true,
        isAdmin: false,
        effectiveRole: role,
        permissions: ROLE_PERMISSIONS[role]
      };
    }
  }

  return {
    isAuthenticated: Boolean(normalizedActorId),
    isAdmin: false,
    effectiveRole: null,
    permissions: Object.freeze([])
  };
}

function hasFormPermission(access, permission) {
  return typeof permission === 'string' &&
    Array.isArray(access && access.permissions) &&
    access.permissions.includes(permission);
}

function evaluatePublicFormAccess({ isAuthenticated, actorAccess, form }) {
  const visibility = form && form.visibility ? form.visibility : 'Private';

  if (visibility === 'Public') {
    return {
      allowed: true,
      visibility,
      publishedConfigurationOnly: true
    };
  }

  if (visibility === 'Private') {
    return {
      allowed: false,
      visibility,
      publishedConfigurationOnly: false,
      shouldHideAnonymousResource: !isAuthenticated
    };
  }

  if (visibility === 'Protected') {
    if (!isAuthenticated) {
      return {
        allowed: false,
        visibility,
        publishedConfigurationOnly: false,
        shouldHideAnonymousResource: true
      };
    }

    const allowed = hasFormPermission(actorAccess, FORM_PERMISSIONS.respond);
    return {
      allowed,
      visibility,
      publishedConfigurationOnly: allowed,
      shouldHideAnonymousResource: false
    };
  }

  return {
    allowed: false,
    visibility: 'Private',
    publishedConfigurationOnly: false,
    shouldHideAnonymousResource: !isAuthenticated
  };
}

module.exports = {
  FORM_PERMISSIONS,
  FORM_ROLES,
  ROLE_PERMISSIONS,
  getActorId,
  evaluateFormAccess,
  hasFormPermission,
  evaluatePublicFormAccess
};
