const express = require('express');
const router = express.Router();

const userController = require('../controllers/userController')
const auth = require('../middlewares/auth.middleware')

router.get('/getAllUsers', auth, userController.getAllUsers)
router.put('/:id', auth, userController.updateUser)

module.exports = router;