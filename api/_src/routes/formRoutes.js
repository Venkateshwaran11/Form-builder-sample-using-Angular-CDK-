const express = require('express');
const router = express.Router();
const formController = require('../controllers/formController');
const auth = require('../middlewares/auth.middleware');
const {userAssignmentValidation,formVisibilityApiValidation} = require("../middlewares/formAccessControl.middleware")
router.post('/', auth, formController.saveOrUpdateForm);
router.post('/draft', auth, formController.saveDraft);

router.get('/',auth,  formController.getAllForms);
router.get('/dashboard', auth, formController.getFormsDashboard);
router.get('/trash', auth, formController.getTrashForms);
router.get('/admin/trash-retention', auth, formController.getTrashRetention);
router.put('/admin/trash-retention', auth, formController.setTrashRetention);
router.get('/admin/overview', auth, formController.getAdminForms);
router.get('/:id', auth, formController.getFormById);
router.get('/publicForms/:id', formController.getFormById);
router.delete('/:name', auth, formController.deleteForm);
router.post('/:name/restore', auth, formController.restoreForm);
router.delete('/trash/:name', auth, formController.permanentlyDeleteForm);

// Versioning Endpoints
router.post('/:id/publish', auth, formController.publishVersion);
router.get('/:id/versions', auth, formController.getFormVersions);
router.get('/:id/versions/compare', auth, formController.compareVersions);
router.post('/:id/versions/:version/restore', auth, formController.restoreVersion);


// User Role assignment
router.post('/assign-user', auth, userAssignmentValidation, formController.userAssignment);
router.post('/formVisibility', auth,formVisibilityApiValidation,formController.formVisibility )
router.post('/unassign-user', auth, formController.unassignUser);
module.exports = router;
