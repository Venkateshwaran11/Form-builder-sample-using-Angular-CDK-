const Response = require('../models/Response');
const Form = require('../models/Form');
const User = require('../models/User');

// Save a Dynamic Form Submission
exports.saveResponse = async (req, res) => {
  try {
    const { formId, data } = req.body;
    const form = await Form.findOne({
      name: formId,
      deletedAt: null,
      $or: [{ trashStatus: 'active' }, { trashStatus: { $exists: false } }]
    }).select('_id');
    if (!form) {
      return res.status(404).json({ error: 'Active form not found' });
    }
    const submission = new Response({ formId, data });
    await submission.save();
    res.status(201).json(submission);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Get All Responses for a specific form
exports.getResponsesByFormId = async (req, res) => {
  try {
    const userId = req.user?.user || req.user?.id || req.user?._id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const formId = req.params.formId;
    let form = /^[a-f\d]{24}$/i.test(formId)
      ? await Form.findOne({ _id: formId, deletedAt: null, $or: [{ trashStatus: 'active' }, { trashStatus: { $exists: false } }] }).select('name createdBy assignments')
      : await Form.findOne({ name: formId, deletedAt: null, $or: [{ trashStatus: 'active' }, { trashStatus: { $exists: false } }] }).select('name createdBy assignments');
    if (!form && /^[a-f\d]{24}$/i.test(formId)) {
      form = await Form.findOne({ name: formId, deletedAt: null, $or: [{ trashStatus: 'active' }, { trashStatus: { $exists: false } }] }).select('name createdBy assignments');
    }
    if (!form) {
      return res.status(404).json({ error: 'Form not found' });
    }

    const actor = await User.findById(userId).select('role');
    if (!actor) {
      return res.status(401).json({ error: 'User not found' });
    }

    const userIdString = String(userId);
    const hasViewPermission = form.assignments?.some(
      assignment =>
        String(assignment.userId) === userIdString &&
        ['owner', 'editor', 'viewer'].includes(assignment.role)
    );
    if (actor.role !== 'admin' && String(form.createdBy) !== userIdString && !hasViewPermission) {
      return res.status(403).json({ error: 'You do not have permission to view these responses' });
    }

    const responses = await Response.find({ formId: form.name }).sort({ submittedAt: -1 });
    res.json(responses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Delete a specific response by ID
exports.deleteResponseById = async (req, res) => {
  try {
    const result = await Response.findByIdAndDelete(req.params.id);
    if (!result) return res.status(404).json({ error: 'Response not found' });
    res.json({ message: 'Response deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Delete all responses for a form
exports.deleteAllResponsesForForm = async (req, res) => {
  try {
    const result = await Response.deleteMany({ formId: req.params.formId });
    res.json({ message: `Deleted ${result.deletedCount} response(s)` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
