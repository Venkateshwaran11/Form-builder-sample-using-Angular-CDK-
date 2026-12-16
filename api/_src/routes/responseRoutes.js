const express = require('express');
const router = express.Router();
const responseController = require('../controllers/responseController');
const auth = require('../middlewares/auth.middleware');

router.post('/', responseController.saveResponse);
router.get('/:formId', auth, responseController.getResponsesByFormId);
router.delete('/:id', responseController.deleteResponseById);
router.delete('/form/:formId', responseController.deleteAllResponsesForForm);

module.exports = router;
