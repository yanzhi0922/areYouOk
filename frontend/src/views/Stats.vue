<template>
  <div class="stats-page">
    <section class="hero-section">
      <el-card class="hero-card" shadow="hover">
        <div class="hero-header">
          <div>
            <div class="hero-title">GLM Coding Plan 本地账单概览</div>
            <div class="hero-subtitle">
              统计的是你本地已同步的官方账单，支持多 Key 归属和分人查看。
            </div>
          </div>
          <div class="hero-actions">
            <el-tag :type="autoSyncConfig.enabled ? 'success' : 'danger'" effect="plain">
              {{ autoSyncConfig.enabled ? `自动同步中 · ${autoSyncConfig.frequencySeconds}s` : '自动同步未开启' }}
            </el-tag>
            <el-button class="primary-btn" :loading="manualSyncing" @click="handleManualSync">
              立即同步当前月份
            </el-button>
          </div>
        </div>

        <div class="metric-grid">
          <div class="metric-card">
            <div class="metric-label">当前会员等级</div>
            <div class="metric-value">{{ currentMembershipTier }}</div>
          </div>
          <div class="metric-card">
            <div class="metric-label">近 5 小时调用次数</div>
            <div class="metric-value">{{ apiUsageProgress.used.toLocaleString() }}</div>
            <div class="metric-extra">
              {{ apiUsageProgress.percentage }}% / 限额 {{ apiUsageProgress.limit.toLocaleString() }}
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">近 5 小时 Token</div>
            <div class="metric-value">{{ tokenUsageProgress.used.toLocaleString() }}</div>
            <div class="metric-extra">环比 {{ signedPercent(tokenUsageProgress.growthRate) }}</div>
          </div>
          <div class="metric-card">
            <div class="metric-label">近 5 小时花费</div>
            <div class="metric-value">¥{{ totalCostProgress.used.toFixed(2) }}</div>
            <div class="metric-extra">环比 {{ signedPercent(totalCostProgress.growthRate) }}</div>
          </div>
        </div>

        <div class="progress-wrap">
          <div class="progress-meta">
            <span>5 小时套餐调用次数进度</span>
            <span>{{ apiUsageProgress.used.toLocaleString() }} / {{ apiUsageProgress.limit.toLocaleString() }}</span>
          </div>
          <el-progress :percentage="apiUsageProgress.percentage" :stroke-width="12" :status="progressStatus" />
        </div>
      </el-card>
    </section>

    <section class="token-section">
      <el-card class="panel-card" shadow="hover">
        <template #header>
          <div class="panel-header">
            <span>每个 Key 的用量总览</span>
            <el-button class="secondary-btn" @click="loadTokenOverview">刷新 Key 总览</el-button>
          </div>
        </template>

        <div v-if="tokenOverview.length === 0" class="empty-block">
          还没有可展示的 Key 统计，先到设置页添加 Key 并同步账单。
        </div>

        <div v-else class="token-grid">
          <div v-for="token in tokenOverview" :key="token.id" class="token-card">
            <div class="token-head">
              <div>
                <div class="token-name">{{ token.name }}</div>
                <div class="token-owner">{{ token.owner || '未填写归属人' }}</div>
              </div>
              <el-tag :type="token.enabled ? 'success' : 'info'" effect="plain">
                {{ token.enabled ? '默认启用' : '停用' }}
              </el-tag>
            </div>

            <div class="token-metrics">
              <div class="token-metric">
                <span>24h 调用</span>
                <strong>{{ Number(token.apiUsage24h || 0).toLocaleString() }}</strong>
              </div>
              <div class="token-metric">
                <span>24h Token</span>
                <strong>{{ Number(token.tokenUsage24h || 0).toLocaleString() }}</strong>
              </div>
              <div class="token-metric">
                <span>24h 花费</span>
                <strong>¥{{ Number(token.totalCost24h || 0).toFixed(2) }}</strong>
              </div>
              <div class="token-metric">
                <span>累计账单</span>
                <strong>{{ Number(token.billCount || 0).toLocaleString() }}</strong>
              </div>
            </div>

            <div class="token-foot">
              <span>最近套餐：{{ token.latestTier || '未知' }}</span>
              <span>最近同步：{{ formatDateTime(token.lastSyncAt) }}</span>
            </div>
          </div>
        </div>
      </el-card>
    </section>

    <section class="summary-panels">
      <el-card class="panel-card" shadow="hover">
        <template #header>
          <div class="panel-header">
            <span>近 1 天 / 1 周 / 1 月</span>
          </div>
        </template>

        <div class="period-grid">
          <div class="period-card">
            <div class="period-title">近 1 天</div>
            <div class="period-row"><span>调用次数</span><strong>{{ dayStats.callCount.toLocaleString() }}</strong></div>
            <div class="period-row"><span>Token</span><strong>{{ dayStats.tokenUsage.toLocaleString() }}</strong></div>
            <div class="period-row"><span>花费</span><strong>¥{{ dayStats.totalCost.toFixed(2) }}</strong></div>
          </div>
          <div class="period-card">
            <div class="period-title">近 1 周</div>
            <div class="period-row"><span>调用次数</span><strong>{{ weekStats.callCount.toLocaleString() }}</strong></div>
            <div class="period-row"><span>Token</span><strong>{{ weekStats.tokenUsage.toLocaleString() }}</strong></div>
            <div class="period-row"><span>花费</span><strong>¥{{ weekStats.totalCost.toFixed(2) }}</strong></div>
          </div>
          <div class="period-card">
            <div class="period-title">近 1 月</div>
            <div class="period-row"><span>调用次数</span><strong>{{ monthStats.callCount.toLocaleString() }}</strong></div>
            <div class="period-row"><span>Token</span><strong>{{ monthStats.tokenUsage.toLocaleString() }}</strong></div>
            <div class="period-row"><span>花费</span><strong>¥{{ monthStats.totalCost.toFixed(2) }}</strong></div>
          </div>
        </div>
      </el-card>

      <el-card class="panel-card" shadow="hover">
        <template #header>
          <div class="panel-header">
            <span>走势与产品分布</span>
          </div>
        </template>

        <div class="chart-stack">
          <HourlyEChart :data="hourlyData" />
          <ProductPieEChart :data="productData" />
        </div>
      </el-card>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import api from '@/api'
import HourlyEChart from '@/components/HourlyEChart.vue'
import ProductPieEChart from '@/components/ProductPieEChart.vue'
import {
  createSimpleApiHandler,
  createObjectApiHandler,
  createProductDistributionHandler,
  createTimeSeriesHandler
} from '@/composables/useApiCall'

const apiUsageProgress = ref({
  percentage: 0,
  used: 0,
  limit: 0,
  remaining: 0,
  growthRate: 0
})

const tokenUsageProgress = ref({
  used: 0,
  growthRate: 0
})

const totalCostProgress = ref({
  used: 0,
  growthRate: 0
})

const currentMembershipTier = ref('GLM Coding Pro')
const autoSyncConfig = ref({
  enabled: false,
  frequencySeconds: 0
})
const manualSyncing = ref(false)
const tokenOverview = ref([])

const dayStats = ref({
  callCount: 0,
  tokenUsage: 0,
  totalCost: 0
})

const weekStats = ref({
  callCount: 0,
  tokenUsage: 0,
  totalCost: 0
})

const monthStats = ref({
  callCount: 0,
  tokenUsage: 0,
  totalCost: 0
})

const hourlyData = ref({
  labels: [],
  callCountData: [],
  tokenData: []
})

const productData = ref({
  productNames: [],
  productValues: []
})

const progressStatus = computed(() => {
  if (apiUsageProgress.value.percentage >= 90) return 'exception'
  if (apiUsageProgress.value.percentage >= 70) return 'warning'
  return 'success'
})

const signedPercent = (value) => `${value >= 0 ? '+' : ''}${Number(value || 0).toFixed(1)}%`

const formatDateTime = (value) => {
  if (!value) return '未记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

const fetchCurrentMembershipTier = async () => {
  try {
    const result = await api.getCurrentMembershipTier()
    if (result.success && result.data?.membershipTier) {
      currentMembershipTier.value = result.data.membershipTier
    }
  } catch (error) {
    console.error(error)
  }
}

const fetchAutoSyncStatus = async () => {
  try {
    const result = await api.getAutoSyncConfig()
    if (result.success && result.data) {
      autoSyncConfig.value = {
        enabled: Boolean(result.data.enabled),
        frequencySeconds: result.data.frequency_seconds || 0
      }
    }
  } catch (error) {
    console.error(error)
  }
}

const fetchApiUsageProgress = async () => {
  try {
    const result = await api.getApiUsageProgress()
    if (result.success && result.data) {
      apiUsageProgress.value = result.data
    }
  } catch (error) {
    console.error(error)
  }
}

const fetchTokenUsageProgress = async () => {
  tokenUsageProgress.value = await createObjectApiHandler(api.getTokenUsageProgress, {
    defaultValue: {
      used: 0,
      growthRate: 0
    }
  })()
}

const fetchTotalCostProgress = async () => {
  totalCostProgress.value = await createObjectApiHandler(api.getTotalCostProgress, {
    defaultValue: {
      used: 0,
      growthRate: 0
    }
  })()
}

const fetchHourlyUsage = async () => {
  hourlyData.value = await createTimeSeriesHandler(api.getHourlyUsage, '获取每小时趋势')()
}

const fetchProductDistribution = async () => {
  productData.value = await createProductDistributionHandler(api.getProductDistribution, '获取产品分布')()
}

const fetchDayApiUsage = async () => {
  dayStats.value.callCount = await createSimpleApiHandler(api.getDayApiUsage, { errorMessage: '获取近1天调用次数' })()
}

const fetchDayTokenUsage = async () => {
  dayStats.value.tokenUsage = await createSimpleApiHandler(api.getDayTokenUsage, { errorMessage: '获取近1天Token使用量' })()
}

const fetchDayTotalCost = async () => {
  dayStats.value.totalCost = await createSimpleApiHandler(api.getDayTotalCost, { errorMessage: '获取近1天花费' })()
}

const fetchWeekApiUsage = async () => {
  weekStats.value.callCount = await createSimpleApiHandler(api.getWeekApiUsage, { errorMessage: '获取近1周调用次数' })()
}

const fetchWeekTokenUsage = async () => {
  weekStats.value.tokenUsage = await createSimpleApiHandler(api.getWeekTokenUsage, { errorMessage: '获取近1周Token使用量' })()
}

const fetchWeekTotalCost = async () => {
  weekStats.value.totalCost = await createSimpleApiHandler(api.getWeekTotalCost, { errorMessage: '获取近1周花费' })()
}

const fetchMonthApiUsage = async () => {
  monthStats.value.callCount = await createSimpleApiHandler(api.getMonthApiUsage, { errorMessage: '获取近1月调用次数' })()
}

const fetchMonthTokenUsage = async () => {
  monthStats.value.tokenUsage = await createSimpleApiHandler(api.getMonthTokenUsage, { errorMessage: '获取近1月Token使用量' })()
}

const fetchMonthTotalCost = async () => {
  monthStats.value.totalCost = await createSimpleApiHandler(api.getMonthTotalCost, { errorMessage: '获取近1月花费' })()
}

const loadTokenOverview = async () => {
  try {
    const result = await api.getTokenOverview()
    tokenOverview.value = result.data || []
  } catch (error) {
    ElMessage.error(`读取 Key 总览失败：${error.message}`)
  }
}

const getCurrentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

const handleManualSync = async () => {
  manualSyncing.value = true
  try {
    const status = await api.getTokenStatus()
    if (!status.data?.configured) {
      throw new Error('请先在设置页面配置至少一个 Key')
    }

    const result = await api.syncBills(getCurrentMonth(), 'incremental', [])
    if (result.success) {
      ElMessage.success(result.message || '手动同步完成')
    } else {
      ElMessage.warning(result.message || '同步完成，但存在失败 Key')
    }

    await refreshAllData()
  } catch (error) {
    ElMessage.error(`同步失败：${error.message}`)
  } finally {
    manualSyncing.value = false
  }
}

const refreshAllData = async () => {
  await Promise.all([
    fetchCurrentMembershipTier(),
    fetchAutoSyncStatus(),
    fetchApiUsageProgress(),
    fetchTokenUsageProgress(),
    fetchTotalCostProgress(),
    fetchHourlyUsage(),
    fetchProductDistribution(),
    fetchDayApiUsage(),
    fetchDayTokenUsage(),
    fetchDayTotalCost(),
    fetchWeekApiUsage(),
    fetchWeekTokenUsage(),
    fetchWeekTotalCost(),
    fetchMonthApiUsage(),
    fetchMonthTokenUsage(),
    fetchMonthTotalCost(),
    loadTokenOverview()
  ])
}

onMounted(() => {
  refreshAllData()
})
</script>

<style scoped>
.stats-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.hero-card,
.panel-card {
  border-radius: 16px;
  border: 1px solid rgba(77, 103, 130, 0.12);
}

.hero-card {
  background: linear-gradient(135deg, rgba(77, 103, 130, 0.05), rgba(157, 180, 192, 0.08));
}

.hero-header,
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.hero-title {
  font-size: 28px;
  font-weight: 700;
  color: #4d6782;
}

.hero-subtitle {
  margin-top: 8px;
  color: #5a5a5a;
  line-height: 1.7;
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-top: 20px;
}

.metric-card,
.period-card,
.token-card {
  background: rgba(255, 255, 255, 0.78);
  border: 1px solid rgba(77, 103, 130, 0.1);
  border-radius: 14px;
  padding: 18px;
}

.metric-label,
.token-owner {
  font-size: 13px;
  color: #8e8e8e;
}

.metric-value {
  margin-top: 10px;
  font-size: 24px;
  font-weight: 700;
  color: #4d6782;
}

.metric-extra {
  margin-top: 8px;
  color: #6b7280;
  font-size: 13px;
}

.progress-wrap {
  margin-top: 20px;
}

.progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  color: #4d6782;
  font-weight: 600;
}

.token-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.token-head,
.token-foot,
.period-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.token-name,
.period-title {
  font-size: 18px;
  font-weight: 700;
  color: #4d6782;
}

.token-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 16px 0;
}

.token-metric {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px;
  border-radius: 10px;
  background: rgba(77, 103, 130, 0.05);
  color: #6b7280;
}

.token-metric strong {
  color: #24384f;
  font-size: 18px;
}

.token-foot {
  color: #6b7280;
  font-size: 13px;
}

.summary-panels {
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 20px;
}

.period-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.period-title {
  margin-bottom: 12px;
}

.period-row {
  padding: 8px 0;
  color: #5a5a5a;
}

.chart-stack {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

.empty-block {
  padding: 24px;
  border-radius: 12px;
  background: rgba(77, 103, 130, 0.04);
  color: #8e8e8e;
  text-align: center;
}

.primary-btn {
  background: #4d6782;
  border-color: #4d6782;
  color: #fff;
}

.primary-btn:hover {
  background: #3d5568;
  border-color: #3d5568;
}

.secondary-btn {
  border-color: rgba(184, 169, 154, 0.6);
  color: #8b7b6f;
}

.secondary-btn:hover {
  border-color: #a89988;
  color: #7a6b5f;
}

@media (max-width: 1200px) {
  .metric-grid,
  .token-grid,
  .summary-panels,
  .period-grid {
    grid-template-columns: 1fr;
  }

  .hero-header,
  .panel-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .hero-actions {
    width: 100%;
    flex-wrap: wrap;
  }
}
</style>
