<template>
  <div class="onboarding-page">
    <div class="onboarding-container">
      <el-card class="onboarding-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <el-icon><Guide /></el-icon>
            <span>初始化第一个 Key</span>
          </div>
        </template>

        <el-steps :active="currentStep" align-center finish-status="success" class="steps">
          <el-step title="填写信息" description="名称、归属人、Token" />
          <el-step title="验证接口" description="确认官方 Key 可用" />
          <el-step title="开始使用" description="进入统计页" />
        </el-steps>

        <div class="content">
          <div v-if="currentStep === 0">
            <p class="description">先创建一个本地 Key 条目，后续可以在设置页继续添加更多人和更多 Key。</p>

            <el-alert
              type="info"
              :closable="false"
              show-icon
              class="guide-alert"
              title="系统只保存在本地数据库，不会把官方 token 发到第三方中转。"
            />

            <el-form label-position="top">
              <el-form-item label="Key 名称">
                <el-input v-model="form.name" placeholder="例如：我的主力 Key" />
              </el-form-item>
              <el-form-item label="归属人">
                <el-input v-model="form.owner" placeholder="例如：我自己 / 张三" />
              </el-form-item>
              <el-form-item label="API Token">
                <el-input
                  v-model="form.token"
                  type="textarea"
                  :rows="6"
                  placeholder="请输入智谱官方 Authorization 中的 Bearer token"
                  class="token-input"
                />
              </el-form-item>
              <el-form-item>
                <el-button class="primary-btn" @click="goVerifyStep">下一步</el-button>
              </el-form-item>
            </el-form>
          </div>

          <div v-else-if="currentStep === 1">
            <p class="description">先验证官方接口，再保存到本地数据库。</p>
            <div class="actions">
              <el-button class="secondary-btn" @click="currentStep = 0">上一步</el-button>
              <el-button class="primary-btn" :loading="verifying" @click="verifyAndCreate">
                验证并保存
              </el-button>
            </div>
            <el-alert
              v-if="verificationResult"
              :type="verificationResult.success ? 'success' : 'error'"
              :title="verificationResult.message"
              :closable="false"
              show-icon
              class="result-alert"
            />
          </div>

          <div v-else>
            <el-result
              icon="success"
              title="第一个 Key 已就绪"
              sub-title="你之后可以在设置页继续添加其他人的 Key。"
            >
              <template #extra>
                <el-button class="primary-btn" @click="router.push('/stats')">进入统计页</el-button>
              </template>
            </el-result>
          </div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Guide } from '@element-plus/icons-vue'
import api from '@/api'

const router = useRouter()
const currentStep = ref(0)
const verifying = ref(false)
const verificationResult = ref(null)

const form = ref({
  name: '我的主力 Key',
  owner: '',
  token: ''
})

const goVerifyStep = () => {
  if (!form.value.name.trim()) {
    ElMessage.warning('请填写 Key 名称')
    return
  }
  if (!form.value.token.trim()) {
    ElMessage.warning('请填写官方 Token')
    return
  }
  verificationResult.value = null
  currentStep.value = 1
}

const verifyAndCreate = async () => {
  verifying.value = true
  verificationResult.value = null
  try {
    await api.verifyToken(form.value.token.trim())
    await api.createToken({
      name: form.value.name.trim(),
      owner: form.value.owner.trim(),
      token: form.value.token.trim(),
      enabled: true
    })
    verificationResult.value = {
      success: true,
      message: '验证通过，Key 已保存到本地数据库'
    }
    ElMessage.success('初始化完成')
    setTimeout(() => {
      currentStep.value = 2
    }, 800)
  } catch (error) {
    verificationResult.value = {
      success: false,
      message: error.message
    }
    ElMessage.error(`初始化失败：${error.message}`)
  } finally {
    verifying.value = false
  }
}
</script>

<style scoped>
.onboarding-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.onboarding-container {
  width: 100%;
  max-width: 720px;
}

.onboarding-card {
  border-radius: 16px;
  border: 1px solid rgba(77, 103, 130, 0.12);
}

.card-header {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #4d6782;
  font-size: 18px;
  font-weight: 600;
}

.steps {
  margin-bottom: 24px;
}

.content {
  padding: 4px 8px 12px;
}

.description {
  color: #5a5a5a;
  line-height: 1.7;
  margin-bottom: 16px;
}

.guide-alert,
.result-alert {
  margin-bottom: 16px;
}

.token-input :deep(.el-textarea__inner) {
  font-family: 'Courier New', monospace;
}

.actions {
  display: flex;
  justify-content: space-between;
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
</style>
