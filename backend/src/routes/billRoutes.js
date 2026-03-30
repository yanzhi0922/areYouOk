const express = require('express');
const billController = require('../controllers/billController');

const router = express.Router();

router.post('/sync', billController.syncBills.bind(billController));
router.get('/', billController.getBills.bind(billController));
router.get('/products', billController.getProducts.bind(billController));
router.get('/count', billController.getTotalCount.bind(billController));
router.get('/stats', billController.getStats.bind(billController));
router.get('/sync-status', billController.getSyncStatus.bind(billController));
router.post('/sync-history', billController.saveSyncHistory.bind(billController));
router.get('/sync-history', billController.getSyncHistory.bind(billController));
router.get('/current-membership-tier', billController.getCurrentMembershipTier.bind(billController));
router.get('/api-usage-progress', billController.getApiUsageProgress.bind(billController));
router.get('/token-usage-progress', billController.getTokenUsageProgress.bind(billController));
router.get('/total-cost-progress', billController.getTotalCostProgress.bind(billController));
router.get('/hourly-usage', billController.getHourlyUsage.bind(billController));
router.get('/daily-usage', billController.getDailyUsage.bind(billController));
router.get('/product-distribution', billController.getProductDistribution.bind(billController));
router.get('/day-api-usage', billController.getDayApiUsage.bind(billController));
router.get('/day-token-usage', billController.getDayTokenUsage.bind(billController));
router.get('/day-total-cost', billController.getDayTotalCost.bind(billController));
router.get('/week-api-usage', billController.getWeekApiUsage.bind(billController));
router.get('/week-token-usage', billController.getWeekTokenUsage.bind(billController));
router.get('/week-total-cost', billController.getWeekTotalCost.bind(billController));
router.get('/month-api-usage', billController.getMonthApiUsage.bind(billController));
router.get('/month-token-usage', billController.getMonthTokenUsage.bind(billController));
router.get('/month-total-cost', billController.getMonthTotalCost.bind(billController));
router.get('/token-overview', billController.getTokenOverview.bind(billController));

module.exports = router;
