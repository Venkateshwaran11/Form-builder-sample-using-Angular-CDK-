const express = require('express');
const router = express.Router();
const auth = require('../middlewares/auth.middleware');
const registerAndLoginController = require('../controllers/registerAndLoginController');
const loginRateLimit = require('../middlewares/loginRateLimit.middleware');

router.post('/register', registerAndLoginController.registerUser);
router.post('/login', loginRateLimit, registerAndLoginController.loginUser);
// router.post('/login', registerAndLoginController.loginUser);
router.post('/forgot-password', registerAndLoginController.requestPasswordReset);
router.post('/reset-password/:token', registerAndLoginController.resetPassword);

router.get('/profile', auth, registerAndLoginController.getProfile);
router.put('/profile', auth, registerAndLoginController.updateProfile);

module.exports = router;
