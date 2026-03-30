<template>
  <div class="settings-page">
    <div class="settings-summary">
      <el-card class="summary-card" shadow="hover">
        <div class="summary-item">
          <div class="summary-label">已配置 Key</div>
          <div class="summary-value">{{ summary.totalCount }}</div>
        </div>
      </el-card>
      <el-card class="summary-card" shadow="hover">
        <div class="summary-item">
          <div class="summary-label">默认启用</div>
          <div class="summary-value">{{ summary.enabledCount }}</div>
        </div>
      </el-card>
      <el-card class="summary-card summary-card--hint" shadow="hover">
        <div class="summary-item">
          <div class="summary-label">安全策略</div>
          <div class="summary-text">前端不回显明文 token，只显示掩码</div>
        </div>
      </el-card>
    </div>

    <el-card class="settings-card" shadow="hover">
      <template #header>
        <div class="card-header">
          <div class="header-left">
            <el-icon><Setting /></el-icon>
            <span>多 Key 管理</span>
          </div>
          <div class="header-actions">
            <el-button class="secondary-btn" @click="loadTokens" :loading="loading">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
            <el-button class="primary-btn" @click="openCreateDialog">
              <el-icon><Plus /></el-icon>
              新增 Key
            </el-button>
          </div>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="page-alert"
        title="关闭“默认启用”后，该 Key 不会参与默认同步和自动同步，但仍可在同步页手动点选。"
      />

      <el-table
        :data="tokens"
        v-loading="loading"
        class="token-table"
        empty-text="还没有配置任何 Key"
      >
        <el-table-column prop="name" label="Key 名称" min-width="170" />
        <el-table-column prop="owner" label="归属人" min-width="120">
          <template #default="{ row }">
            {{ row.owner || '未填写' }}
          </template>
        </el-table-column>
        <el-table-column prop="maskedToken" label="Token 掩码" min-width="180" />
        <el-table-column label="默认启用" width="120" align="center">
          <template #default="{ row }">
            <el-switch
              :model-value="row.enabled"
              @change="toggleEnabled(row, $event)"
              :loading="row.switching"
            />
          </template>
        </el-table-column>
        <el-table-column label="最近验证" min-width="170">
          <template #default="{ row }">
            {{ formatDateTime(row.lastValidatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="最近同步" min-width="170">
          <template #default="{ row }">
            {{ formatDateTime(row.lastSyncAt) }}
          </template>
        </el-table-column>
        <el-table-column prop="notes" label="备注" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.notes || '无' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <el-button link type="primary" @click="verifyExistingToken(row)">
                验证
              </el-button>
              <el-button link type="primary" @click="openEditDialog(row)">
                编辑
              </el-button>
              <el-button link type="danger" @click="handleDelete(row)">
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card class="settings-card info-card" shadow="never">
      <template #header>
        <div class="card-header">
          <el-icon><InfoFilled /></el-icon>
          <span>使用建议</span>
        </div>
      </template>

      <div class="tips">
        <div class="tip-item">给每个 Key 起一个固定别名，例如“张三-主力”“测试账号-备用”。</div>
        <div class="tip-item">把常用 Key 设为默认启用，自动同步就会只跑这些 Key。</div>
        <div class="tip-item">备注里写用途或共享人，后续查账单和同步记录会更轻松。</div>
      </div>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'create' ? '新增 Key' : '编辑 Key'"
      width="680px"
      destroy-on-close
    >
      <el-form label-position="top" :model="form">
        <el-form-item label="Key 名称">
          <el-input v-model="form.name" placeholder="例如：张三-主力" maxlength="40" />
        </el-form-item>
        <div class="dialog-grid">
          <el-form-item label="归属人">
            <el-input v-model="form.owner" placeholder="例如：张三 / 团队A" maxlength="40" />
          </el-form-item>
          <el-form-item label="默认启用">
            <el-switch v-model="form.enabled" />
          </el-form-item>
        </div>
        <el-form-item :label="dialogMode === 'create' ? 'API Token' : '替换 API Token（留空表示不修改）'">
          <el-input
            v-model="form.token"
            type="textarea"
            :rows="6"
            placeholder="请输入智谱官方 Authorization 中的 Bearer token"
            class="token-input"
          />
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="form.notes"
            type="textarea"
            :rows="3"
            placeholder="可写用途、共享对象、套餐类型等"
          />
        </el-form-item>
      </el-form>

      <el-alert
        v-if="verificationResult"
        :type="verificationResult.success ? 'success' : 'error'"
        :title="verificationResult.message"
        :closable="false"
        show-icon
        class="verification-alert"
      />

      <template #footer>
        <div class="dialog-actions">
          <el-button class="secondary-btn" @click="dialogVisible = false">取消</el-button>
          <el-button class="secondary-btn" @click="verifyDraftToken" :loading="verifying">
            验证
          </el-button>
          <el-button class="primary-btn" @click="submitForm" :loading="saving">
            {{ dialogMode === 'create' ? '保存 Key' : '保存修改' }}
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Setting, Refresh, InfoFilled, Plus } from '@element-plus/icons-vue'
import api from '@/api'

const loading = ref(false)
const saving = ref(false)
const verifying = ref(false)
const dialogVisible = ref(false)
const dialogMode = ref('create')
const editingId = ref(null)
const verificationResult = ref(null)

const tokens = ref([])
const summary = ref({
  totalCount: 0,
  enabledCount: 0
})

const defaultForm = () => ({
  name: '',
  owner: '',
  token: '',
  notes: '',
  enabled: true
})

const form = ref(defaultForm())

const formatDateTime = (value) => {
  if (!value) return '未记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

const loadTokens = async () => {
  loading.value = true
  try {
    const result = await api.getTokens()
    tokens.value = (result.data || []).map((item) => ({
      ...item,
      switching: false
    }))
    summary.value = result.summary || {
      totalCount: tokens.value.length,
      enabledCount: tokens.value.filter((item) => item.enabled).length
    }
  } catch (error) {
    ElMessage.error(`读取 Key 列表失败：${error.message}`)
  } finally {
    loading.value = false
  }
}

const openCreateDialog = () => {
  dialogMode.value = 'create'
  editingId.value = null
  verificationResult.value = null
  form.value = defaultForm()
  dialogVisible.value = true
}

const openEditDialog = (row) => {
  dialogMode.value = 'edit'
  editingId.value = row.id
  verificationResult.value = null
  form.value = {
    name: row.name,
    owner: row.owner || '',
    token: '',
    notes: row.notes || '',
    enabled: row.enabled
  }
  dialogVisible.value = true
}

const verifyDraftToken = async () => {
  if (!form.value.token.trim()) {
    ElMessage.warning('请先输入待验证的 Token')
    return
  }

  verifying.value = true
  verificationResult.value = null
  try {
    const result = await api.verifyToken(form.value.token.trim(), editingId.value)
    verificationResult.value = {
      success: result.success,
      message: result.message || 'Token 验证成功'
    }
    ElMessage.success('验证通过')
  } catch (error) {
    verificationResult.value = {
      success: false,
      message: error.message
    }
    ElMessage.error(`验证失败：${error.message}`)
  } finally {
    verifying.value = false
  }
}

const verifyExistingToken = async (row) => {
  ElMessage.warning('出于安全原因，系统不会回显历史明文 token。若要重新验证，请在编辑弹窗中重新粘贴 token。')
  openEditDialog(row)
}

const submitForm = async () => {
  if (!form.value.name.trim()) {
    ElMessage.warning('请填写 Key 名称')
    return
  }

  if (dialogMode.value === 'create' && !form.value.token.trim()) {
    ElMessage.warning('创建 Key 时必须填写 Token')
    return
  }

  saving.value = true
  try {
    const payload = {
      name: form.value.name.trim(),
      owner: form.value.owner.trim(),
      notes: form.value.notes.trim(),
      enabled: form.value.enabled
    }

    if (form.value.token.trim()) {
      payload.token = form.value.token.trim()
    }

    if (dialogMode.value === 'create') {
      await api.createToken(payload)
      ElMessage.success('Key 已创建')
    } else {
      await api.updateToken(editingId.value, payload)
      ElMessage.success('Key 已更新')
    }

    dialogVisible.value = false
    await loadTokens()
  } catch (error) {
    ElMessage.error(`保存失败：${error.message}`)
  } finally {
    saving.value = false
  }
}

const toggleEnabled = async (row, enabled) => {
  row.switching = true
  try {
    await api.updateToken(row.id, { enabled })
    ElMessage.success(enabled ? '已启用该 Key' : '已停用该 Key')
    await loadTokens()
  } catch (error) {
    ElMessage.error(`更新失败：${error.message}`)
  } finally {
    row.switching = false
  }
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `将删除 Key「${row.name}」。系统不会自动删除该 Key 已同步的账单记录，你仍可在账单中查看历史归属。`,
      '确认删除',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )

    await api.deleteTokenById(row.id)
    ElMessage.success('Key 已删除')
    await loadTokens()
  } catch (error) {
    if (error === 'cancel') return
    ElMessage.error(`删除失败：${error.message}`)
  }
}

onMounted(() => {
  loadTokens()
})
</script>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.settings-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.summary-card {
  border-radius: 12px;
  border: 1px solid rgba(77, 103, 130, 0.12);
}

.summary-card--hint {
  background: linear-gradient(135deg, rgba(184, 169, 154, 0.12), rgba(157, 180, 192, 0.12));
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.summary-label {
  font-size: 13px;
  color: #8e8e8e;
}

.summary-value {
  font-size: 28px;
  font-weight: 700;
  color: #4d6782;
}

.summary-text {
  color: #5a5a5a;
  line-height: 1.6;
}

.settings-card {
  border-radius: 12px;
  border: 1px solid rgba(77, 103, 130, 0.12);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.header-left,
.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-left {
  font-size: 18px;
  font-weight: 600;
  color: #4d6782;
}

.page-alert {
  margin-bottom: 16px;
}

.token-table {
  width: 100%;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dialog-grid {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 16px;
}

.token-input :deep(.el-textarea__inner) {
  font-family: 'Courier New', monospace;
}

.verification-alert {
  margin-top: 8px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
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

.info-card {
  background: rgba(184, 169, 154, 0.08);
  border: 1px solid rgba(184, 169, 154, 0.2);
}

.tips {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: #5a5a5a;
  line-height: 1.7;
}

@media (max-width: 900px) {
  .settings-summary {
    grid-template-columns: 1fr;
  }

  .card-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .dialog-grid {
    grid-template-columns: 1fr;
  }
}
</style>
