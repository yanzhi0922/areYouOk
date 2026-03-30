const express = require('express');
const TokenController = require('../controllers/tokenController');

const router = express.Router();

router.post('/verify', TokenController.verifyToken);
router.post('/save', TokenController.saveToken);
router.get('/get', TokenController.getToken);
router.delete('/delete', TokenController.deleteAllTokens);

router.get('/', TokenController.listTokens);
router.post('/', TokenController.createToken);
router.put('/:id', TokenController.updateToken);
router.delete('/:id', TokenController.deleteToken);

module.exports = router;
