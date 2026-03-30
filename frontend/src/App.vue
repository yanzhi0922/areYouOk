<template>
  <div class="app-container">
    <header class="app-header" v-show="!isOnboardingPage">
      <div class="header-content">
        <div class="logo">
          <div class="logo-icon">
            <el-icon><Monitor /></el-icon>
          </div>
          <div class="logo-text">
            <h1>GLM Key Usage Board</h1>
            <p>本地多 Key 账单统计</p>
          </div>
        </div>

        <el-menu
          mode="horizontal"
          :default-active="activeMenu"
          class="top-menu"
          router
          background-color="transparent"
        >
          <el-menu-item index="/stats">
            <el-icon><DataAnalysis /></el-icon>
            <span>概览</span>
          </el-menu-item>
          <el-menu-item index="/bills">
            <el-icon><Document /></el-icon>
            <span>账单</span>
          </el-menu-item>
          <el-menu-item index="/sync">
            <el-icon><Refresh /></el-icon>
            <span>同步</span>
          </el-menu-item>
          <el-menu-item index="/settings">
            <el-icon><Setting /></el-icon>
            <span>设置</span>
          </el-menu-item>
        </el-menu>

        <div class="github-link" @click="openGithubRepo" title="打开 GitHub 仓库">
          GitHub
        </div>
      </div>
    </header>

    <main class="app-main" :class="{ 'onboarding-mode': isOnboardingPage }">
      <div class="main-content">
        <router-view />
      </div>
    </main>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Monitor, Setting, Document, DataAnalysis, Refresh } from '@element-plus/icons-vue'

const route = useRoute()
const activeMenu = ref(route.path)

watch(() => route.path, (newPath) => {
  activeMenu.value = newPath
})

const isOnboardingPage = computed(() => route.path === '/onboarding')

const openGithubRepo = () => {
  window.open('https://github.com/yanzhi0922/areYouOk', '_blank')
}
</script>

<style scoped>
.app-container {
  min-height: 100vh;
  background: linear-gradient(180deg, #f3f0ea 0%, #f8f7f4 100%);
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 1000;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(77, 103, 130, 0.12);
}

.header-content {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 24px;
  padding: 0 24px;
  min-height: 74px;
}

.logo {
  display: flex;
  align-items: center;
  gap: 14px;
}

.logo-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #4d6782, #7d90a1);
  color: #fff;
}

.logo-text h1 {
  margin: 0;
  font-size: 20px;
  color: #24384f;
}

.logo-text p {
  margin: 4px 0 0;
  color: #8e8e8e;
  font-size: 13px;
}

.top-menu {
  border-bottom: none;
  justify-self: center;
}

.top-menu :deep(.el-menu-item) {
  height: 74px;
  color: #6b7280;
}

.top-menu :deep(.el-menu-item.is-active) {
  color: #4d6782;
  background: rgba(77, 103, 130, 0.06);
}

.github-link {
  padding: 10px 14px;
  border-radius: 999px;
  border: 1px solid rgba(77, 103, 130, 0.16);
  color: #4d6782;
  cursor: pointer;
  user-select: none;
}

.github-link:hover {
  background: rgba(77, 103, 130, 0.06);
}

.app-main {
  padding: 20px 24px 32px;
}

.app-main.onboarding-mode {
  padding: 0;
}

.main-content {
  max-width: 1680px;
  margin: 0 auto;
}

@media (max-width: 1024px) {
  .header-content {
    grid-template-columns: 1fr;
    justify-items: stretch;
    padding: 12px 16px;
  }

  .top-menu {
    justify-self: stretch;
  }

  .app-main {
    padding: 16px;
  }
}
</style>
