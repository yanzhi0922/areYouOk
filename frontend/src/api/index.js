import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 30000
})

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response) {
      const message = error.response.data?.message || error.message
      return Promise.reject(new Error(message))
    }

    return Promise.reject(error)
  }
)

export default {
  syncBills(billingMonth, type = 'full', tokenIds = []) {
    return api.post('/bills/sync', { billingMonth, type, tokenIds })
  },

  syncBillsRange(startDate, endDate, type = 'full', tokenIds = []) {
    return api.post('/bills/sync', { startDate, endDate, type, tokenIds })
  },

  getBills(params) {
    return api.get('/bills', { params })
  },

  getProducts() {
    return api.get('/bills/products')
  },

  getBillsCount(params = {}) {
    return api.get('/bills/count', { params })
  },

  getCurrentMembershipTier() {
    return api.get('/bills/current-membership-tier')
  },

  getApiUsageProgress() {
    return api.get('/bills/api-usage-progress')
  },

  getTokenUsageProgress() {
    return api.get('/bills/token-usage-progress')
  },

  getTotalCostProgress() {
    return api.get('/bills/total-cost-progress')
  },

  getStats(period = '5h') {
    return api.get('/bills/stats', { params: { period } })
  },

  getSyncStatus() {
    return api.get('/bills/sync-status')
  },

  saveSyncHistory(historyData) {
    return api.post('/bills/sync-history', historyData)
  },

  getSyncHistory(syncType, limit = 10, page = 1, tokenIds = []) {
    const offset = (page - 1) * limit
    return api.get('/bills/sync-history', {
      params: {
        sync_type: syncType,
        limit,
        offset,
        tokenIds
      }
    })
  },

  getTokenOverview() {
    return api.get('/bills/token-overview')
  },

  verifyToken(token, id = null) {
    return api.post('/tokens/verify', { token, id })
  },

  saveToken(token, meta = {}) {
    return api.post('/tokens/save', { token, ...meta })
  },

  getTokenStatus() {
    return api.get('/tokens/get')
  },

  getTokens() {
    return api.get('/tokens')
  },

  createToken(payload) {
    return api.post('/tokens', payload)
  },

  updateToken(id, payload) {
    return api.put(`/tokens/${id}`, payload)
  },

  deleteTokenById(id) {
    return api.delete(`/tokens/${id}`)
  },

  deleteToken() {
    return api.delete('/tokens/delete')
  },

  getAutoSyncConfig() {
    return api.get('/auto-sync/config')
  },

  saveAutoSyncConfig(config) {
    return api.post('/auto-sync/config', config)
  },

  triggerAutoSync() {
    return api.post('/auto-sync/trigger')
  },

  stopAutoSync() {
    return api.post('/auto-sync/stop')
  },

  getHourlyUsage(hours = 5) {
    return api.get('/bills/hourly-usage', { params: { hours } })
  },

  getDailyUsage(days = 7) {
    return api.get('/bills/daily-usage', { params: { days } })
  },

  getMonthlyUsage() {
    return api.get('/bills/daily-usage', { params: { days: 30 } })
  },

  getProductDistribution(hours = 5) {
    return api.get('/bills/product-distribution', { params: { hours } })
  },

  getDayApiUsage() {
    return api.get('/bills/day-api-usage')
  },

  getDayTokenUsage() {
    return api.get('/bills/day-token-usage')
  },

  getDayTotalCost() {
    return api.get('/bills/day-total-cost')
  },

  getWeekApiUsage() {
    return api.get('/bills/week-api-usage')
  },

  getWeekTokenUsage() {
    return api.get('/bills/week-token-usage')
  },

  getWeekTotalCost() {
    return api.get('/bills/week-total-cost')
  },

  getMonthApiUsage() {
    return api.get('/bills/month-api-usage')
  },

  getMonthTokenUsage() {
    return api.get('/bills/month-token-usage')
  },

  getMonthTotalCost() {
    return api.get('/bills/month-total-cost')
  }
}
