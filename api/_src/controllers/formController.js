const Form = require('../models/Form');
const Response = require('../models/Response');
const FormVersion = require('../models/FormVersion');
const User = require('../models/User');
const formTrashService = require('../services/formTrashService');
const { evaluateFormAccess, hasFormPermission, FORM_PERMISSIONS } = require('../middlewares/formAuthorization.middleware');

async function getAuthorizedTrashForm(req, res, permission = FORM_PERMISSIONS.delete) {
  const actorId = req.user?.user || req.user?.id || req.user?._id;
  if (!actorId) {
    res.status(401).json({ error: 'Unauthorized' });
    return null;
  }
  const actor = await User.findById(actorId).select('role');
  if (!actor) {
    res.status(401).json({ error: 'User not found' });
    return null;
  }
  const form = await Form.findOne({ name: req.params.name, trashStatus: 'trashed', deletedAt: { $ne: null } });
  if (!form) {
    res.status(404).json({ error: 'Trashed form not found' });
    return null;
  }
  const access = evaluateFormAccess({ actorId, accountRole: actor.role, form });
  if (!hasFormPermission(access, permission)) {
    res.status(403).json({ error: 'You do not have permission to manage this form' });
    return null;
  }
  return form;
}
// Save or Update a Form Config
exports.saveOrUpdateForm = async (req, res) => {
  try {
    const { name, displayName, config, _id } = req.body;
    const filter = _id ? { _id } : { name };
    const isExistingForm = await Form.find({ name: name });
    if (isExistingForm.length > 0 && !_id) {
      return res.status(400).json({ error: 'Form already exists' });
    }
    const creatorId = req.user?.user;
    const creatorUser = creatorId ? await User.findById(creatorId).select('email') : null;

    let form = await Form.findOneAndUpdate(
      filter,
      {
        $set: {
          name,
          displayName,
          config,
          updatedAt: Date.now(),
          modifiedBy: creatorId
        },
        $setOnInsert: {
          createdAt: Date.now(),
          createdBy: creatorId,
          assignments: creatorUser ? [{
            userId: creatorUser._id.toString(),
            userEmail: creatorUser.email,
            role: 'owner'
          }] : []
        }
      },
      { new: true, upsert: true }
    );
    res.status(201).json(form);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Get All Form Definitions
exports.getAllForms = async (req, res) => {
  try {
    const userId = req.user?.user;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    let query = {
      deletedAt: null,
      $or: [
        { createdBy: userId },
        { "assignments.userId": userId }
      ]
    };

    if (req.query.name) {
      query = {
        $and: [
          query,
          {
            $or: [
              { name: { $regex: req.query.name, $options: 'i' } },
              { displayName: { $regex: req.query.name, $options: 'i' } }
            ]
          }
        ]
      };
    }
    const forms = await Form.find(query).sort({ updatedAt: -1 }).lean();

    const counts = await Response.aggregate([
      {
        $match: {
          formId: { $in: forms.map(form => form._id.toString()) }
        }
      },
      {
        $group: {
          _id: '$formId',
          responseCount: { $sum: 1 }
        }
      }
    ]);

    const countMap = new Map(
      counts.map(c => [c._id, c.responseCount])
    );

    const formsWithCounts = forms.map(form => ({
      ...form,
      responseCount: countMap.get(form._id) ?? 0
    }));
    res.json(formsWithCounts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getFormsDashboard = async (req, res) => {
  try {
    const userId = req.user?.user;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const actor = await User.findById(userId).select('role');
    if (!actor) {
      return res.status(401).json({ error: 'User not found' });
    }

    const status = req.query.status || 'all';
    if (!['all', 'draft', 'published', 'archived'].includes(status)) {
      return res.status(400).json({ error: 'Invalid form status filter' });
    }

    const ownership = req.query.ownership || 'all';
    if (!['all', 'owned', 'shared', 'not-owned'].includes(ownership) ||
        (actor.role !== 'admin' && ownership === 'not-owned')) {
      return res.status(400).json({ error: 'Invalid ownership filter' });
    }

    const dateField = req.query.dateField || 'created';
    if (!['created', 'modified'].includes(dateField)) {
      return res.status(400).json({ error: 'Invalid date field' });
    }

    const search = typeof req.query.name === 'string' ? req.query.name.trim() : '';
    if (search.length > 100) {
      return res.status(400).json({ error: 'Search query must be 100 characters or fewer' });
    }

    const parseDate = value => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
      }
      const date = new Date(`${value}T00:00:00.000Z`);
      return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
        ? null
        : date;
    };

    const from = req.query.from ? parseDate(req.query.from) : null;
    const to = req.query.to ? parseDate(req.query.to) : null;
    if ((req.query.from && !from) || (req.query.to && !to)) {
      return res.status(400).json({ error: 'Date filters must use YYYY-MM-DD format' });
    }
    if (from && to && from > to) {
      return res.status(400).json({ error: 'Start date must not be after end date' });
    }

    const userIdString = String(userId);
    const conditions = [];
    if (actor.role !== 'admin') {
      conditions.push({
        $or: [
          { createdBy: userIdString },
          { 'assignments.userId': userIdString }
        ]
      });
    }

    if (ownership === 'owned') {
      conditions.push({
        $or: [
          { createdBy: userIdString },
          { assignments: { $elemMatch: { userId: userIdString, role: 'owner' } } }
        ]
      });
    } else if (ownership === 'shared') {
      conditions.push({
        createdBy: { $ne: userIdString },
        assignments: { $elemMatch: { userId: userIdString, role: { $ne: 'owner' } } }
      });
    } else if (ownership === 'not-owned') {
      conditions.push({
        createdBy: { $ne: userIdString },
        assignments: { $not: { $elemMatch: { userId: userIdString } } }
      });
    }

    if (status !== 'all') {
      conditions.push({ status });
    }
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      conditions.push({
        $or: [
          { name: { $regex: escapedSearch, $options: 'i' } },
          { displayName: { $regex: escapedSearch, $options: 'i' } }
        ]
      });
    }
    if (from || to) {
      const dateRange = {};
      if (from) {
        dateRange.$gte = from;
      }
      if (to) {
        const endOfDay = new Date(to);
        endOfDay.setUTCHours(23, 59, 59, 999);
        dateRange.$lte = endOfDay;
      }
      conditions.push({ [dateField === 'created' ? 'createdAt' : 'updatedAt']: dateRange });
    }

    conditions.push({ deletedAt: null });
    const query = { $and: conditions };
    const forms = await Form.find(query)
      .select('name displayName status config draftConfig publishedConfig createdAt updatedAt createdBy modifiedBy assignments')
      .sort({ updatedAt: -1, _id: -1 })
      .lean();

    const trendStart = new Date();
    trendStart.setUTCHours(0, 0, 0, 0);
    trendStart.setUTCDate(trendStart.getUTCDate() - 6);

    const [totalForms, draftForms, publishedForms, archivedForms, responseCounts, responseTrendCounts, activeUsers] = await Promise.all([
      Form.countDocuments(query),
      Form.countDocuments({ $and: [query, { status: 'draft' }] }),
      Form.countDocuments({ $and: [query, { status: 'published' }] }),
      Form.countDocuments({ $and: [query, { status: 'archived' }] }),
      forms.length
        ? Response.aggregate([
            { $match: { formId: { $in: forms.map(form => form._id.toString()) } } },
            { $group: { _id: '$formId', responseCount: { $sum: 1 } } }
          ])
        : Promise.resolve([]),
      forms.length
        ? Response.aggregate([
            {
              $match: {
                formId: { $in: forms.map(form => form._id.toString()) },
                submittedAt: { $gte: trendStart }
              }
            },
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: '$submittedAt',
                    timezone: 'UTC'
                  }
                },
                count: { $sum: 1 }
              }
            },
            { $sort: { _id: 1 } }
          ])
        : Promise.resolve([]),
      actor.role === 'admin' ? User.countDocuments({ isActive: true }) : Promise.resolve(null)
    ]);

    const responseCountByFormName = new Map(
      responseCounts.map(count => [count._id, count.responseCount])
    );
    const responseTrendCountByDate = new Map(
      responseTrendCounts.map(count => [count._id, count.count])
    );
    const dashboardForms = forms.map(form => ({
      ...form,
      responseCount: responseCountByFormName.get(String(form._id)) ?? 0
    }));
    const responseTrend = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(trendStart);
      date.setUTCDate(date.getUTCDate() + index);
      const dateKey = date.toISOString().slice(0, 10);
      return { date: dateKey, count: responseTrendCountByDate.get(dateKey) ?? 0 };
    });

    res.json({
      forms: dashboardForms,
      responseTrend,
      summary: {
        totalForms,
        draftForms,
        publishedForms,
        archivedForms,
        totalResponses: dashboardForms.reduce((total, form) => total + form.responseCount, 0),
        activeUsers
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getAdminForms = async (req, res) => {
  try {
    const userId = req.user?.user;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const actor = await User.findById(userId).select('role');
    if (!actor) {
      return res.status(401).json({ error: 'User not found' });
    }
    if (actor.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator access required' });
    }

    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const requestedPageSize = req.query.pageSize === undefined ? 10 : Number(req.query.pageSize);
    if (!Number.isInteger(page) || page < 1 ||
        !Number.isInteger(requestedPageSize) || requestedPageSize < 1) {
      return res.status(400).json({ error: 'Page and pageSize must be positive integers' });
    }
    const pageSize = Math.min(requestedPageSize, 100);

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search.length > 100) {
      return res.status(400).json({ error: 'Search query must be 100 characters or fewer' });
    }

    const ownership = req.query.ownership || 'all';
    if (!['all', 'owned', 'shared', 'not-owned'].includes(ownership)) {
      return res.status(400).json({ error: 'Invalid ownership filter' });
    }

    const conditions = [];
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      conditions.push({
        $or: [
          { name: { $regex: escapedSearch, $options: 'i' } },
          { displayName: { $regex: escapedSearch, $options: 'i' } }
        ]
      });
    }
    if (ownership === 'owned') {
      conditions.push({
        $or: [
          { createdBy: String(userId) },
          { assignments: { $elemMatch: { userId: String(userId), role: 'owner' } } }
        ]
      });
    } else if (ownership === 'shared') {
      conditions.push({
        createdBy: { $ne: String(userId) },
        assignments: { $elemMatch: { userId: String(userId), role: { $ne: 'owner' } } }
      });
    } else if (ownership === 'not-owned') {
      conditions.push({
        createdBy: { $ne: String(userId) },
        assignments: { $not: { $elemMatch: { userId: String(userId) } } }
      });
    }
    const query = conditions.length ? { $and: conditions } : {};

    const [forms, filteredTotal, totalForms, draftForms, publishedForms] = await Promise.all([
      Form.find(query)
        .select('name displayName status currentPublishedVersion latestVersion draftConfig config publishedConfig createdBy modifiedBy createdAt updatedAt assignments')
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Form.countDocuments(query),
      Form.countDocuments({}),
      Form.countDocuments({ status: 'draft' }),
      Form.countDocuments({ status: 'published' })
    ]);

    const responseCounts = forms.length
      ? await Response.aggregate([
          { $match: { formId: { $in: forms.map(form => form._id.toString()) } } },
          { $group: { _id: '$formId', responseCount: { $sum: 1 } } }
        ])
      : [];
    const responseCountByFormName = new Map(
      responseCounts.map(count => [count._id, count.responseCount])
    );

    const userIds = [...new Set(
      forms
        .flatMap(form => [form.createdBy, form.modifiedBy])
        .filter(id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id))
    )];
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } }).select('username email').lean()
      : [];
    const userById = new Map(
      users.map(user => [String(user._id), user.username || user.email || 'Unknown'])
    );

    const rows = forms.map(form => {
      const fields = [form.draftConfig, form.config, form.publishedConfig]
        .find(config => Array.isArray(config) && config.length > 0) || [];

      return {
        _id: String(form._id),
        name: form.name,
        displayName: form.displayName,
        fieldCount: fields.length,
        responseCount: responseCountByFormName.get(String(form._id)) ?? 0,
        createdAt: form.createdAt,
        updatedAt: form.updatedAt,
        status: form.status,
        assignedUsers: (form.assignments || [])
          .map(({ userEmail, role }) => userEmail ? `${userEmail} (${role})` : role)
          .join(', ') || '—',
        assignments: (form.assignments || []).map(({ userId: assignedUserId, userEmail, role }) => ({
          userId: assignedUserId,
          userEmail,
          role
        })),
        currentPublishedVersion: form.currentPublishedVersion,
        latestVersion: form.latestVersion,
        createdByName: userById.get(String(form.createdBy)) || 'Unknown',
        modifiedByName: form.modifiedBy
          ? userById.get(String(form.modifiedBy)) || 'Unknown'
          : '—'
      };
    });

    return res.status(200).json({
      forms: rows,
      pagination: {
        page,
        pageSize,
        total: filteredTotal,
        totalPages: Math.ceil(filteredTotal / pageSize)
      },
      summary: { totalForms, draftForms, publishedForms }
    });
  } catch (error) {
    console.error('Error fetching admin forms:', error);
    return res.status(500).json({ error: 'Failed to fetch forms' });
  }
};

// Get form by id
exports.getFormById = async (req, res) => {
  try {
    const form = /^[a-f\d]{24}$/i.test(req.params.id)
      ? await Form.findOne({ _id: req.params.id, deletedAt: null })
      : await Form.findOne({ name: req.params.id, deletedAt: null });
    res.json(form);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Move a form and its associated responses (via form-level trash state) to trash.
exports.deleteForm = async (req, res) => {
  try {
    const actorId = req.user?.user || req.user?.id || req.user?._id;
    if (!actorId) return res.status(401).json({ error: 'Unauthorized' });
    const actor = await User.findById(actorId).select('role');
    if (!actor) return res.status(401).json({ error: 'User not found' });
    const form = await Form.findOne({
      name: req.params.name,
      deletedAt: null,
      $or: [{ trashStatus: 'active' }, { trashStatus: { $exists: false } }]
    });
    if (!form) return res.status(404).json({ error: 'Form not found' });
    const access = evaluateFormAccess({ actorId, accountRole: actor.role, form });
    if (!hasFormPermission(access, FORM_PERMISSIONS.delete)) {
      return res.status(403).json({ error: 'You do not have permission to delete this form' });
    }
    await formTrashService.moveToTrash(form, actorId);
    res.json({
      message: 'Form moved to trash',
      form: { name: form.name, deletedAt: form.deletedAt, deletedBy: form.deletedBy, purgeAt: form.purgeAt }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getTrashForms = async (req, res) => {
  try {
    const actorId = req.user?.user || req.user?.id || req.user?._id;
    if (!actorId) return res.status(401).json({ error: 'Unauthorized' });
    const actor = await User.findById(actorId).select('role');
    if (!actor) return res.status(401).json({ error: 'User not found' });

    const query = actor.role === 'admin'
      ? { trashStatus: 'trashed', deletedAt: { $ne: null } }
      : {
          trashStatus: 'trashed',
          deletedAt: { $ne: null },
          $or: [{ createdBy: String(actorId) }, { 'assignments.userId': String(actorId) }]
        };
    const forms = await Form.find(query).sort({ deletedAt: -1 }).lean();
    res.json(forms);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.restoreForm = async (req, res) => {
  try {
    const form = await getAuthorizedTrashForm(req, res);
    if (!form) return;
    await formTrashService.restoreFromTrash(form);
    res.json({ message: 'Form restored', form: { name: form.name, deletedAt: form.deletedAt, purgeAt: form.purgeAt } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.permanentlyDeleteForm = async (req, res) => {
  try {
    const form = await getAuthorizedTrashForm(req, res);
    if (!form) return;
    await Response.deleteMany({ formId: form.name });
    await Form.deleteOne({ _id: form._id });
    res.json({ message: 'Form and associated responses permanently deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getTrashRetention = async (req, res) => {
  try {
    const actorId = req.user?.user || req.user?.id || req.user?._id;
    const actor = actorId ? await User.findById(actorId).select('role') : null;
    if (!actor || actor.role !== 'admin') return res.status(403).json({ error: 'Administrator access required' });
    res.json(await formTrashService.getSetting());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.setTrashRetention = async (req, res) => {
  try {
    const actorId = req.user?.user || req.user?.id || req.user?._id;
    const actor = actorId ? await User.findById(actorId).select('role') : null;
    if (!actor || actor.role !== 'admin') return res.status(403).json({ error: 'Administrator access required' });
    const retentionDays = Number(req.body?.retentionDays);
    if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
      return res.status(400).json({ error: 'retentionDays must be an integer between 1 and 3650' });
    }
    const setting = await formTrashService.setRetentionDays(retentionDays, String(actorId));
    res.json(setting);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// 1. Save Working Draft (Canvas edits without publishing)
exports.saveDraft = async (req, res) => {
  try {
    const { name, displayName, config, _id } = req.body;
    const filter = _id ? { _id } : { name };
    let form = await Form.findOne(filter);
    const sanitizedConfig = (config || []).map((f, i) => ({
      ...f,
      fieldId: f.fieldId || (f.name ? `fld_${f.name}` : `fld_${i}`)
    }));
    if (!form) {
      const creatorId = req.user?.user;
      const creatorUser = creatorId ? await User.findById(creatorId).select('email') : null;

      form = new Form({
        name,
        displayName,
        draftConfig: sanitizedConfig,
        config: sanitizedConfig,
        createdBy: creatorId || 'anonymous',
        modifiedBy: creatorId || null,
        hasDraftChanges: true,
        status: 'draft',
        assignments: creatorUser ? [{
          userId: creatorUser._id.toString(),
          userEmail: creatorUser.email,
          role: 'owner'
        }] : []
      });
      await form.save();
      return res.status(201).json(form);
    }
    form.displayName = displayName || form.displayName;
    form.draftConfig = sanitizedConfig;
    form.config = sanitizedConfig;
    form.hasDraftChanges = true;
    form.updatedAt = Date.now();
    form.modifiedBy = req.user?.user;
    await form.save();

    res.status(200).json(form);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};
// 2. Publish New Form Version (Freezes snapshot in FormVersion and promotes draft)
exports.publishVersion = async (req, res) => {
  try {
    const { id } = req.params;
    const { changelog } = req.body;
    const modifierId = req.user?.user;

    const form = await Form.findById(id);
    if (!form) {
      return res.status(404).json({ error: "Form not found" });
    }
    const nextVersion = (form.latestVersion || 0) + 1;
    const currentConfig = form.draftConfig && form.draftConfig.length > 0 ? form.draftConfig : form.config || [];
     // Ensure all fields have deterministic fieldId
    const finalizedConfig = currentConfig.map((f, i) => ({
      ...f,
      fieldId: f.fieldId || (f.name ? `fld_${f.name}` : `fld_${i}`)
    }));
    // Create immutable version snapshot
    const versionSnapshot = new FormVersion({
      formId: form._id,
      formName: form.name,
      displayName: form.displayName,
      version: nextVersion,
      config: finalizedConfig,
      changelog: changelog || `Published version ${nextVersion}`,
      summary: {
        totalFields: finalizedConfig.length,
        fieldIds: finalizedConfig.map(f => f.fieldId),
        fieldNames: finalizedConfig.map(f => f.name),
      },
      publishedBy: modifierId || form.createdBy || 'system'
    });
    await versionSnapshot.save();

    // Promote in master Form document
    form.currentPublishedVersion = nextVersion;
    form.latestVersion = nextVersion;
    form.publishedConfig = finalizedConfig;
    form.draftConfig = finalizedConfig;
    form.config = finalizedConfig;
    form.hasDraftChanges = false;
    form.status = 'published';
    form.publishedAt = Date.now();
    form.updatedAt = Date.now();
    form.modifiedBy = modifierId;
    await form.save();

    res.status(200).json({
      message: 'Version published successfully',
      form,
      version: nextVersion,
      versionSnapshot
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.publishForm = exports.publishVersion;

// Get version history for a form 
exports.getFormVersions = async (req, res) => {
  try {
    const { id } = req.params;
    const form = await Form.findById(id);
    if (!form) {
      return res.status(404).json({ error: "Form not found" });
    }
    const versions = await FormVersion.find({
      formId: id
    })
      .select('version displayName changelog summary publishedBy createdAt')
      .sort({ version: -1 })
      .lean();
    res.json({
      currentPublishedVersion: form.currentPublishedVersion,
      latestVersion: form.latestVersion,
      hasDraftChanges: form.hasDraftChanges,
      versions
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Compare two versions vA - vB
exports.compareVersions = async (req, res) => {
  try {
    const { id } = req.params;
    const { vA, vB } = req.query;

    const form = await Form.findById(id);
    if (!form) {
      return res.status(404).json({ error: "Form not found" });
    }
    let configA = [];
    let configB = [];
    let labelA = `v${vA}`;
    let labelB = `v${vB}`;
    if (vA === 'draft') {
      configA = form.draftConfig || form.config || [];
      labelA = 'Draft';
    } else {
      const snapA = await FormVersion.findOne({ formId: form._id, version: Number(vA) });
      if (!snapA) return res.status(404).json({ error: `Version ${vA} not found` });
      configA = snapA.config;
    }
    if (vB === 'draft') {
      configB = form.draftConfig || form.config || [];
      labelB = 'Draft';
    } else {
      const snapB = await FormVersion.findOne({ formId: form._id, version: Number(vB) });
      if (!snapB) return res.status(404).json({ error: `Version ${vB} not found` });
      configB = snapB.config;
    }
    res.json({
      formId: form._id,
      displayName: form.displayName,
      vA: { version: vA, label: labelA, config: configA },
      vB: { version: vB, label: labelB, config: configB }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// 5. Restore a Historical Version into Draft
exports.restoreVersion = async (req, res) => {
  try {
    const { id, version } = req.params;
    const form = await Form.findById(id);
    if (!form) return res.status(404).json({ error: 'Form not found' });

    const snap = await FormVersion.findOne({ formId: form._id, version: Number(version) });
    if (!snap) return res.status(404).json({ error: `Version ${version} not found` });

    form.draftConfig = snap.config;
    form.config = snap.config;
    form.hasDraftChanges = true;
    form.updatedAt = Date.now();
    form.modifiedBy = req.user?.user;
    await form.save();

    res.json({
      message: `Version ${version} restored to draft successfully`,
      form
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.userAssignment = async (req, res) => {
  try {
  const { email, role, formId } = req.body;
    if (formId==="" || !formId){
        return res.status(404).json({ error: "Kindly save the form before assigning an user." })
    }
    if (!['editor', 'viewer', 'respondent'].includes(role)) {
      return res.status(400).json({ error: 'Invalid collaborator role' });
    }
    const user = await User.findOne({ email: email });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
      const form = await Form.findById(formId);
      if (!form) {
        return res.status(404).json({ error: "Form not found" })
      }
    form.assignments = form.assignments || [];
    const userId = String(req.user.user);
      const actor = await User.findById(userId).select('role');
      if (!actor) {
        return res.status(401).json({ error: 'User not found' });
      }

    const hasAccess = form.assignments.some(
      assignment => String(assignment.userId) === userId
    );

      if (actor.role !== 'admin' && !hasAccess) {
      return res.status(403).json({
        error: "You don't have access to this form."
      });
    }
      const existingAssignment = form.assignments.find(item => item.userEmail === email);
      if(existingAssignment){
        if(existingAssignment.role==='owner'){
          return res.status(400).json({ error: "Owner can't be changed" });
        }
        existingAssignment.role = role;
      }
      else{
        form.assignments.push({
          userId: user._id.toString(),
          userEmail: email,
          role: role    
        });
      }

      // Ensure original owner is present in assignments for older forms
      if (!form.assignments.some(item => item.role === 'owner')) {
        const ownerUser = await User.findById(form.createdBy).select('email');
        if (ownerUser) {
          form.assignments.unshift({
            userId: ownerUser._id.toString(),
            userEmail: ownerUser.email,
            role: 'owner'
          });
        }
      }
      
      form.updatedAt = Date.now();
      form.modifiedBy = req.user?.user;
      await form.save();
      return res.status(200).json({ message: "Assignment added successfully",assignedUserList:form.assignments })
    
  }
  catch (err) {
    res.status(500).json({ error: err.message })
  }
}

exports.unassignUser = async (req, res) => {
  try {
    const { formId, userId, email } = req.body;

    if (!formId) {
      return res.status(400).json({ error: 'Form ID is required' });
    }

    const form = await Form.findById(formId);
    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    if (!form.assignments || form.assignments.length === 0) {
      return res.status(404).json({ error: 'No assignments found for this form' });
    }

    const actorId = String(req.user?.user || '');
    const actor = actorId ? await User.findById(actorId).select('role') : null;
    if (!actor) {
      return res.status(401).json({ error: 'User not found' });
    }

    const hasAccess = form.assignments.some(
      assignment => String(assignment.userId) === actorId
    );
    if (actor.role !== 'admin' && !hasAccess) {
      return res.status(403).json({ error: "You don't have access to this form." });
    }

    const targetIndex = form.assignments.findIndex(item =>
      (userId && item.userId === userId) || (email && item.userEmail === email)
    );

    if (targetIndex === -1) {
      return res.status(404).json({ error: 'Collaborator not found on this form' });
    }

    if (form.assignments[targetIndex].role === 'owner') {
      return res.status(400).json({ error: 'Cannot remove the form owner' });
    }

    form.assignments.splice(targetIndex, 1);
    form.updatedAt = Date.now();
    form.modifiedBy = req.user?.user;
    await form.save();

    return res.status(200).json({
      message: 'Collaborator removed successfully',
      assignedUserList: form.assignments
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.formVisibility = async (req, res) => {
  const { formId, visibility } = req.body;
  try {
    const form = await Form.findById(formId);

    if (!form) {
      return res.status(404).json({
        "error": "Form not found"
      })
    }
    if(form.visibility===visibility){
      return res.status(200).json({ message: "Form visibility already set to "+visibility })
    }
    
    form.visibility = visibility
    form.updatedAt = Date.now();
    form.modifiedBy = req.user?.user;

    await form.save();
    return res.status(200).json({ message: "Form visibility updated" })
  } catch (error) {
    res.status(500).json(error)
  }

};