<template>
  <div class="sync-page">
    <el-card class="sync-card" shadow="hover">
      <template #header>
        <div class="card-header">
          <div class="header-left">
            <el-icon><Refresh /></el-icon>
            <span>数据同步</span>
          </div>
          <el-tag type="info" effect="plain">自动同步只跑“默认启用”的 Key</el-tag>
        </div>
      </template>

      <div class="sync-toolbar">
        <div class="toolbar-block">
          <div class="block-label">选择目标 Key</div>
          <el-select
            v-model="selectedTokenIds"
            multiple
            collapse-tags
            collapse-tags-tooltip
            placeholder="为空时默认同步所有启用 Key"
            class="token-select"
          >
            <el-option
              v-for="token in tokens"
              :key="token.id"
              :label="tokenLabel(token)"
              :value="token.id"
            >
              <div class="token-option">
                <span>{{ tokenLabel(token) }}</span>
                <el-tag size="small" :type="token.enabled ? 'success' : 'info'">
                  {{ token.enabled ? '默认启用' : '停用' }}
                </el-tag>
              </div>
            </el-option>
          </el-select>
        </div>

        <div class="toolbar-block auto-sync-block">
          <div class="block-label">自动同步</div>
          <div class="auto-sync-row">
            <el-switch
              v-model="autoSyncConfig.enabled"
              :loading="autoSyncLoading"
              @change="handleAutoSyncToggle"
            />
            <el-select
              v-model="autoSyncConfig.frequency_seconds"
              class="frequency-select"
              :disabled="!autoSyncConfig.enabled"
              :loading="autoSyncLoading"
              @change="handleFrequencyChange"
            >
              <el-option :value="5" label="5秒" />
              <el-option :value="10" label="10秒" />
              <el-option :value="60" label="1分钟" />
              <el-option :value="300" label="5分钟" />
            </el-select>
            <div class="auto-sync-text">
              {{ autoSyncConfig.enabled ? `下次同步约 ${autoSyncConfig.countdown ?? '-'} 秒后` : '当前已关闭' }}
            </div>
          </div>
        </div>
      </div>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="增量同步" name="incremental">
          <div class="tab-panel">
            <el-alert
              type="info"
              :closable="false"
              show-icon
              title="增量同步会按所选 Key 逐个拉取当前月份新增账单，不会重刷其他 Key 的历史数据。"
            />

            <div class="form-row">
              <div class="current-month">{{ currentMonth }}</div>
              <el-button class="primary-btn" :loading="incrementalSyncing" @click="handleIncrementalSync">
                开始增量同步
              </el-button>
            </div>

            <div class="history-section">
              <div class="history-title">增量同步记录</div>
              <el-table :data="incrementalHistory" size="small" empty-text="暂无记录">
                <el-table-column prop="sync_time" label="同步时间" min-width="170" />
                <el-table-column prop="token_name" label="Key" min-width="160" />
                <el-table-column prop="billing_month" label="账单月份" min-width="130" />
                <el-table-column prop="status" label="状态" width="100">
                  <template #default="{ row }">
                    <el-tag :type="row.status === '成功' ? 'success' : row.status === '部分成功' ? 'warning' : 'danger'">
                      {{ row.status }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column prop="synced_count" label="成功" width="90" />
                <el-table-column prop="failed_count" label="失败" width="90" />
                <el-table-column prop="message" label="消息" min-width="220" show-overflow-tooltip />
              </el-table>
              <div class="pagination-wrap">
                <el-pagination
                  v-model:current-page="incrementalPagination.currentPage"
                  v-model:page-size="incrementalPagination.pageSize"
                  layout="total, prev, pager, next"
                  :total="incrementalPagination.total"
                  @current-change="loadIncrementalHistory"
                />
              </div>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="全量同步" name="full">
          <div class="tab-panel">
            <el-alert
              type="warning"
              :closable="false"
              show-icon
              title="全量同步现在按 Key 独立重刷，只会替换你本次选择的 Key 数据，不会清空其他 Key 的账单。"
            />

            <el-form label-position="top" class="full-form">
              <el-form-item label="同步方式">
                <el-radio-group v-model="fullForm.syncMode">
                  <el-radio value="single">单月</el-radio>
                  <el-radio value="range">区间</el-radio>
                </el-radio-group>
              </el-form-item>

              <el-form-item v-if="fullForm.syncMode === 'single'" label="账单月份">
                <el-date-picker
                  v-model="fullForm.billingMonth"
                  type="month"
                  format="YYYY-MM"
                  value-format="YYYY-MM"
                  placeholder="选择月份"
                />
              </el-form-item>

              <el-form-item v-else label="账单区间">
                <el-date-picker
                  v-model="fullForm.dateRange"
                  type="monthrange"
                  format="YYYY-MM"
                  value-format="YYYY-MM"
                  range-separator="至"
                  start-placeholder="开始月份"
                  end-placeholder="结束月份"
                />
              </el-form-item>

              <el-form-item>
                <el-button class="danger-btn" :loading="fullSyncing" @click="handleFullSync">
                  开始全量同步
                </el-button>
              </el-form-item>
            </el-form>

            <div v-if="fullSyncing || progress.stage !== 'idle'" class="progress-panel">
              <div class="progress-header">
                <span>{{ stageLabel(progress.stage) }}</span>
                <span>{{ progress.percentage }}%</span>
              </div>
              <el-progress :percentage="progress.percentage" :stroke-width="12" />
              <div class="progress-meta">
                <span>{{ progress.currentTokenName || '等待中' }}</span>
                <span>{{ progress.currentMonth || '-' }}</span>
                <span>{{ progress.message || '' }}</span>
              </div>
            </div>

            <div class="history-section">
              <div class="history-title">全量同步记录</div>
              <el-table :data="fullHistory" size="small" empty-text="暂无记录">
                <el-table-column prop="sync_time" label="同步时间" min-width="170" />
                <el-table-column prop="token_name" label="Key" min-width="160" />
                <el-table-column prop="billing_month" label="账单月份" min-width="130" />
                <el-table-column prop="status" label="状态" width="100">
                  <template #default="{ row }">
                    <el-tag :type="row.status === '成功' ? 'success' : row.status === '部分成功' ? 'warning' : 'danger'">
                      {{ row.status }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column prop="synced_count" label="成功" width="90" />
                <el-table-column prop="failed_count" label="失败" width="90" />
                <el-table-column prop="message" label="消息" min-width="220" show-overflow-tooltip />
              </el-table>
              <div class="pagination-wrap">
                <el-pagination
                  v-model:current-page="fullPagination.currentPage"
                  v-model:page-size="fullPagination.pageSize"
                  layout="total, prev, pager, next"
                  :total="fullPagination.total"
                  @current-change="loadFullHistory"
                />
              </div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import api from '@/api'

const activeTab = ref('incremental')
const tokens = ref([])
const selectedTokenIds = ref([])
const incrementalSyncing = ref(false)
const fullSyncing = ref(false)
const autoSyncLoading = ref(false)
const progress = ref({
  percentage: 0,
  current: 0,
  total: 0,
  stage: 'idle',
  currentTokenName: '',
  currentMonth: '',
  message: ''
})

const autoSyncConfig = ref({
  enabled: false,
  frequency_seconds: 10,
  countdown: null
})

const fullForm = ref({
  syncMode: 'single',
  billingMonth: '',
  dateRange: []
})

const incrementalHistory = ref([])
const fullHistory = ref([])
const historyTokenIds = () => (selectedTokenIds.value.length > 0 ? selectedTokenIds.value : [])

const incrementalPagination = ref({
  currentPage: 1,
  pageSize: 10,
  total: 0
})

const fullPagination = ref({
  currentPage: 1,
  pageSize: 10,
  total: 0
})

let progressTimer = null
let countdownTimer = null

const currentMonth = (() => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
})()

fullForm.value.billingMonth = currentMonth

const tokenLabel = (token) => {
  if (token.owner) {
    return `${token.name} / ${token.owner}`
  }
  return token.name
}

const stageLabel = (stage) => {
  const map = {
    idle: '等待同步',
    fetching: '正在拉取官方账单',
    saving: '正在写入本地数据库',
    completed: '同步完成',
    failed: '同步失败'
  }
  return map[stage] || stage
}

const loadTokens = async () => {
  try {
    const result = await api.getTokens()
    tokens.value = result.data || []
    if (selectedTokenIds.value.length === 0) {
      selectedTokenIds.value = tokens.value.filter((token) => token.enabled).map((token) => token.id)
    }
  } catch (error) {
    ElMessage.error(`读取 Key 列表失败：${error.message}`)
  }
}

const loadAutoSyncConfig = async () => {
  try {
    const result = await api.getAutoSyncConfig()
    autoSyncConfig.value = {
      enabled: Boolean(result.data?.enabled),
      frequency_seconds: result.data?.frequency_seconds || 10,
      countdown: result.data?.countdown ?? null
    }
  } catch (error) {
    ElMessage.error(`读取自动同步配置失败：${error.message}`)
  }
}

const startCountdown = () => {
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = setInterval(() => {
    if (!autoSyncConfig.value.enabled || autoSyncConfig.value.countdown == null) return
    autoSyncConfig.value.countdown = Math.max(0, autoSyncConfig.value.countdown - 1)
  }, 1000)
}

const loadIncrementalHistory = async () => {
  try {
    const result = await api.getSyncHistory(
      'incremental',
      incrementalPagination.value.pageSize,
      incrementalPagination.value.currentPage,
      historyTokenIds()
    )
    incrementalHistory.value = result.data || []
    incrementalPagination.value.total = result.total || 0
  } catch (error) {
    ElMessage.error(`读取增量同步记录失败：${error.message}`)
  }
}

const loadFullHistory = async () => {
  try {
    const result = await api.getSyncHistory(
      'full',
      fullPagination.value.pageSize,
      fullPagination.value.currentPage,
      historyTokenIds()
    )
    fullHistory.value = result.data || []
    fullPagination.value.total = result.total || 0
  } catch (error) {
    ElMessage.error(`读取全量同步记录失败：${error.message}`)
  }
}

const refreshHistory = async () => {
  await Promise.all([loadIncrementalHistory(), loadFullHistory()])
}

const checkConfigured = async () => {
  const result = await api.getTokenStatus()
  if (!result.data?.configured) {
    throw new Error('请先在设置页面配置至少一个 Key')
  }
}

const pollSyncStatus = async () => {
  try {
    const result = await api.getSyncStatus()
    if (!result.success) return

    progress.value = result.data?.progress || progress.value

    if (!result.data?.syncing) {
      fullSyncing.value = false
      if (progressTimer) {
        clearInterval(progressTimer)
        progressTimer = null
      }
      await refreshHistory()
    }
  } catch (error) {
    console.error('读取同步进度失败', error)
  }
}

const ensureProgressPolling = () => {
  if (progressTimer) return
  progressTimer = setInterval(pollSyncStatus, 1500)
}

const handleIncrementalSync = async () => {
  incrementalSyncing.value = true
  try {
    await checkConfigured()

    const result = await api.syncBills(currentMonth, 'incremental', selectedTokenIds.value)
    if (result.success) {
      ElMessage.success(result.message || '增量同步完成')
    } else {
      ElMessage.warning(result.message || '增量同步部分失败')
    }

    await refreshHistory()
  } catch (error) {
    ElMessage.error(`增量同步失败：${error.message}`)
  } finally {
    incrementalSyncing.value = false
  }
}

const handleFullSync = async () => {
  try {
    await checkConfigured()

    if (fullForm.value.syncMode === 'single' && !fullForm.value.billingMonth) {
      ElMessage.warning('请选择账单月份')
      return
    }

    if (fullForm.value.syncMode === 'range' && (!fullForm.value.dateRange || fullForm.value.dateRange.length !== 2)) {
      ElMessage.warning('请选择账单区间')
      return
    }

    await ElMessageBox.confirm(
      '本次全量同步只会替换所选 Key 的本地账单数据，不影响未选中的 Key。确认继续？',
      '确认全量同步',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    fullSyncing.value = true

    if (fullForm.value.syncMode === 'single') {
      await api.syncBills(fullForm.value.billingMonth, 'full', selectedTokenIds.value)
    } else {
      await api.syncBillsRange(
        fullForm.value.dateRange[0],
        fullForm.value.dateRange[1],
        'full',
        selectedTokenIds.value
      )
    }

    ElMessage.success('全量同步已启动')
    ensureProgressPolling()
    await pollSyncStatus()
  } catch (error) {
    if (error === 'cancel') return
    fullSyncing.value = false
    ElMessage.error(`全量同步失败：${error.message}`)
  }
}

const handleAutoSyncToggle = async (enabled) => {
  autoSyncLoading.value = true
  try {
    await api.saveAutoSyncConfig({
      enabled,
      frequency_seconds: autoSyncConfig.value.frequency_seconds
    })
    await loadAutoSyncConfig()
    ElMessage.success(enabled ? '自动同步已启用' : '自动同步已关闭')
  } catch (error) {
    autoSyncConfig.value.enabled = !enabled
    ElMessage.error(`更新自动同步失败：${error.message}`)
  } finally {
    autoSyncLoading.value = false
  }
}

const handleFrequencyChange = async (frequency) => {
  autoSyncLoading.value = true
  try {
    await api.saveAutoSyncConfig({
      enabled: autoSyncConfig.value.enabled,
      frequency_seconds: frequency
    })
    await loadAutoSyncConfig()
    ElMessage.success('自动同步频率已更新')
  } catch (error) {
    ElMessage.error(`更新频率失败：${error.message}`)
  } finally {
    autoSyncLoading.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadTokens(), loadAutoSyncConfig(), refreshHistory(), pollSyncStatus()])
  startCountdown()
})

watch(selectedTokenIds, () => {
  incrementalPagination.value.currentPage = 1
  fullPagination.value.currentPage = 1
  refreshHistory()
})

onBeforeUnmount(() => {
  if (progressTimer) clearInterval(progressTimer)
  if (countdownTimer) clearInterval(countdownTimer)
})
</script>

<style scoped>
.sync-page {
  display: flex;
  flex-direction: column;
}

.sync-card {
  border-radius: 12px;
  border: 1px solid rgba(77, 103, 130, 0.12);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #4d6782;
  font-size: 18px;
  font-weight: 600;
}

.sync-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 16px;
  margin-bottom: 20px;
}

.toolbar-block {
  border: 1px solid rgba(77, 103, 130, 0.12);
  border-radius: 12px;
  padding: 16px;
  background: rgba(77, 103, 130, 0.03);
}

.block-label {
  margin-bottom: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #4d6782;
}

.token-select {
  width: 100%;
}

.token-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.auto-sync-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.frequency-select {
  width: 120px;
}

.auto-sync-text {
  color: #8e8e8e;
  font-size: 13px;
}

.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.current-month {
  display: inline-flex;
  align-items: center;
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(77, 103, 130, 0.08);
  color: #4d6782;
  font-weight: 600;
}

.full-form {
  max-width: 420px;
}

.progress-panel {
  padding: 16px;
  border-radius: 12px;
  background: #f7f8fa;
  border: 1px solid rgba(77, 103, 130, 0.1);
}

.progress-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-weight: 600;
  color: #4d6782;
}

.progress-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 10px;
  font-size: 13px;
  color: #6b7280;
}

.history-section {
  border: 1px solid rgba(77, 103, 130, 0.12);
  border-radius: 12px;
  padding: 16px;
}

.history-title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
  color: #4d6782;
}

.pagination-wrap {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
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

.danger-btn {
  background: #c57272;
  border-color: #c57272;
  color: #fff;
}

.danger-btn:hover {
  background: #b55a5a;
  border-color: #b55a5a;
}

@media (max-width: 960px) {
  .sync-toolbar {
    grid-template-columns: 1fr;
  }

  .form-row,
  .auto-sync-row,
  .card-header {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
