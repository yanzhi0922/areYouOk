<template>
  <div class="bills-page">
    <el-card class="bills-card" shadow="hover">
      <template #header>
        <div class="card-header">
          <div class="header-left">
            <el-icon><Document /></el-icon>
            <span>账单记录</span>
          </div>
        </div>
      </template>

      <div class="query-section">
        <el-form :inline="true" class="query-form">
          <el-form-item label="入账日期">
            <el-date-picker
              v-model="queryParams.dateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              format="YYYY-MM-DD"
              value-format="YYYY-MM-DD"
            />
          </el-form-item>

          <el-form-item label="Key">
            <el-select
              v-model="queryParams.tokenIds"
              multiple
              collapse-tags
              collapse-tags-tooltip
              clearable
              placeholder="全部 Key"
              class="filter-select"
            >
              <el-option
                v-for="token in tokenOptions"
                :key="token.id"
                :label="tokenLabel(token)"
                :value="token.id"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="产品">
            <el-select
              v-model="queryParams.productNames"
              multiple
              collapse-tags
              collapse-tags-tooltip
              clearable
              filterable
              placeholder="全部产品"
              class="filter-select"
            >
              <el-option v-for="product in productList" :key="product" :label="product" :value="product" />
            </el-select>
          </el-form-item>

          <el-form-item>
            <el-button class="primary-btn" @click="handleSearch" :loading="loading">查询</el-button>
            <el-button class="secondary-btn" @click="handleReset">重置</el-button>
          </el-form-item>
        </el-form>
      </div>

      <el-table :data="tableData" v-loading="loading" class="bills-table">
        <el-table-column prop="transaction_time" label="入账日期" min-width="170">
          <template #default="{ row }">
            {{ formatDateTime(row.transaction_time) }}
          </template>
        </el-table-column>
        <el-table-column prop="source_token_name" label="Key" min-width="170" />
        <el-table-column prop="source_token_owner" label="归属人" min-width="120">
          <template #default="{ row }">
            {{ row.source_token_owner || '未填写' }}
          </template>
        </el-table-column>
        <el-table-column prop="billing_no" label="账单编号" min-width="200" show-overflow-tooltip />
        <el-table-column prop="model_product_name" label="产品名称" min-width="220" show-overflow-tooltip />
        <el-table-column prop="token_resource_name" label="会员类型" min-width="130">
          <template #default="{ row }">
            <el-tag :type="getResourceType(row.token_resource_name)">
              {{ row.token_resource_name || '未知' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="api_usage" label="调用次数" width="100" align="right" />
        <el-table-column prop="deduct_usage" label="抵扣量" width="100" align="right" />
        <el-table-column prop="settlement_amount" label="结算金额" width="120" align="right">
          <template #default="{ row }">
            {{ Number(row.settlement_amount || 0).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="openDetail(row)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-section">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          :total="total"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <el-dialog v-model="detailDialogVisible" title="账单详情" width="900px">
      <el-descriptions v-if="selectedBill" :column="2" border class="detail-panel">
        <el-descriptions-item label="Key">{{ selectedBill.source_token_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="归属人">{{ selectedBill.source_token_owner || '-' }}</el-descriptions-item>
        <el-descriptions-item label="账单编号" :span="2">{{ selectedBill.billing_no || '-' }}</el-descriptions-item>
        <el-descriptions-item label="订单号" :span="2">{{ selectedBill.order_no || '-' }}</el-descriptions-item>
        <el-descriptions-item label="入账日期">{{ formatDateTime(selectedBill.transaction_time) }}</el-descriptions-item>
        <el-descriptions-item label="账单日期">{{ selectedBill.billing_date || '-' }}</el-descriptions-item>
        <el-descriptions-item label="产品名称" :span="2">{{ selectedBill.model_product_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="会员类型">{{ selectedBill.token_resource_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="Token 类型">{{ selectedBill.token_type || '-' }}</el-descriptions-item>
        <el-descriptions-item label="API 使用次数">{{ selectedBill.api_usage || 0 }}</el-descriptions-item>
        <el-descriptions-item label="Token 使用量">{{ selectedBill.usage_count || 0 }}</el-descriptions-item>
        <el-descriptions-item label="抵扣量">{{ selectedBill.deduct_usage || 0 }}</el-descriptions-item>
        <el-descriptions-item label="免费用量">{{ selectedBill.usage_exempt || 0 }}</el-descriptions-item>
        <el-descriptions-item label="结算金额">{{ Number(selectedBill.settlement_amount || 0).toFixed(2) }} {{ selectedBill.currency || '' }}</el-descriptions-item>
        <el-descriptions-item label="应付金额">{{ Number(selectedBill.due_amount || 0).toFixed(2) }} {{ selectedBill.currency || '' }}</el-descriptions-item>
        <el-descriptions-item label="支付状态">{{ selectedBill.billing_status || '-' }}</el-descriptions-item>
        <el-descriptions-item label="支付方式">{{ selectedBill.payment_type || '-' }}</el-descriptions-item>
        <el-descriptions-item label="开始时间">{{ selectedBill.start_time || '-' }}</el-descriptions-item>
        <el-descriptions-item label="结束时间">{{ selectedBill.end_time || '-' }}</el-descriptions-item>
        <el-descriptions-item label="模型代码">{{ selectedBill.model_code || '-' }}</el-descriptions-item>
        <el-descriptions-item label="模型子类型">{{ selectedBill.model_product_subtype || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注信息" :span="2">{{ selectedBill.time_window || '-' }}</el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Document } from '@element-plus/icons-vue'
import api from '@/api'

const loading = ref(false)
const tableData = ref([])
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(10)
const productList = ref([])
const tokenOptions = ref([])
const detailDialogVisible = ref(false)
const selectedBill = ref(null)

const queryParams = ref({
  dateRange: [],
  productNames: [],
  tokenIds: []
})

const tokenLabel = (token) => (token.owner ? `${token.name} / ${token.owner}` : token.name)

const formatDateTime = (datetime) => {
  if (!datetime) return '-'
  const date = new Date(datetime)
  if (Number.isNaN(date.getTime())) return datetime
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

const getResourceType = (resource) => {
  if (!resource) return 'info'
  if (resource.includes('Lite')) return 'info'
  if (resource.includes('Max')) return 'danger'
  if (resource.includes('Pro')) return 'success'
  return 'warning'
}

const fetchBills = async () => {
  loading.value = true
  try {
    const params = {
      page: currentPage.value,
      pageSize: pageSize.value,
      productNames: queryParams.value.productNames,
      tokenIds: queryParams.value.tokenIds
    }

    if (queryParams.value.dateRange?.length === 2) {
      params.startDate = queryParams.value.dateRange[0]
      params.endDate = queryParams.value.dateRange[1]
    }

    const result = await api.getBills(params)
    tableData.value = result.data?.rows || []
    total.value = result.data?.total || 0
  } catch (error) {
    ElMessage.error(`获取账单列表失败：${error.message}`)
  } finally {
    loading.value = false
  }
}

const loadProducts = async () => {
  try {
    const result = await api.getProducts()
    productList.value = result.data || []
  } catch (error) {
    ElMessage.error(`获取产品列表失败：${error.message}`)
  }
}

const loadTokens = async () => {
  try {
    const result = await api.getTokens()
    tokenOptions.value = result.data || []
  } catch (error) {
    ElMessage.error(`获取 Key 列表失败：${error.message}`)
  }
}

const handleSearch = () => {
  currentPage.value = 1
  fetchBills()
}

const handleReset = () => {
  queryParams.value = {
    dateRange: [],
    productNames: [],
    tokenIds: []
  }
  currentPage.value = 1
  fetchBills()
}

const handleSizeChange = (value) => {
  pageSize.value = value
  currentPage.value = 1
  fetchBills()
}

const handleCurrentChange = (value) => {
  currentPage.value = value
  fetchBills()
}

const openDetail = (row) => {
  selectedBill.value = row
  detailDialogVisible.value = true
}

onMounted(async () => {
  await Promise.all([fetchBills(), loadProducts(), loadTokens()])
})
</script>

<style scoped>
.bills-page {
  display: flex;
  flex-direction: column;
}

.bills-card {
  border-radius: 12px;
  border: 1px solid rgba(77, 103, 130, 0.12);
}

.card-header,
.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.header-left {
  color: #4d6782;
  font-size: 18px;
  font-weight: 600;
}

.query-section {
  margin-bottom: 16px;
}

.query-form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

.filter-select {
  min-width: 220px;
}

.bills-table {
  width: 100%;
}

.pagination-section {
  margin-top: 16px;
  display: flex;
  justify-content: flex-end;
}

.detail-panel {
  max-height: 70vh;
  overflow-y: auto;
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
</style>
