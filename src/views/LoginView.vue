<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, LogIn, User } from 'lucide-vue-next'
import PasswordResetModal from '../components/login/PasswordResetModal.vue'
import ArchitecturalBackground from '../components/login/ArchitecturalBackground.vue'
import ForcePasswordChangeCard from '../components/login/ForcePasswordChangeCard.vue'
import { useAuth } from '../stores/auth'

const DevQuickLogin = import.meta.env.VITE_DATA_SOURCE !== 'api' && import.meta.env.DEV
  ? defineAsyncComponent(() => import('../components/login/DevQuickLogin.vue'))
  : null

const auth = useAuth()
const route = useRoute()
const router = useRouter()
const logoSrc = `${import.meta.env.BASE_URL}brand/logo.png`

const identity = ref('')
const password = ref('')
const remember = ref(true)
const showPassword = ref(false)
const pending = ref(false)
const error = ref(auth.sessionError)
const succeeded = ref(false)
const lastPassword = ref('')

const forgotOpen = ref(false)
async function navigateAfterAuth() {
  const target = auth.resolveSafeRedirect(route.query.redirect)
  await router.replace(target)
}

watch(
  () => auth.authenticated && !auth.mustChangePassword,
  (ready) => {
    if (ready) void navigateAfterAuth()
  },
)

async function submit() {
  error.value = ''
  succeeded.value = false
  pending.value = true
  lastPassword.value = password.value
  try {
    const result = await auth.login(identity.value, password.value, remember.value)
    if (result.user.mustChangePassword) return
    succeeded.value = true
    await navigateAfterAuth()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'خطا در ورود به سامانه.'
  } finally {
    pending.value = false
  }
}

function handleDevFill(payload: { username: string; password: string }) {
  identity.value = payload.username
  password.value = payload.password
}

async function handleDevQuickLogin(payload: { username: string; password: string }) {
  handleDevFill(payload)
  await submit()
}
</script>

<template>
  <main
    dir="rtl"
    class="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden bg-canvas p-4 text-ink sm:p-6"
  >
    <ArchitecturalBackground />

    <div
      class="relative z-10 flex w-full max-w-[432px] flex-col gap-5 overflow-hidden rounded-3xl border border-border bg-card/95 p-6 shadow-[0_24px_60px_-14px_rgba(30,45,32,0.16),0_10px_28px_-8px_rgba(184,150,88,0.14)] ring-1 ring-border/60 sm:p-8"
    >
      <div
        aria-hidden="true"
        class="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-primary via-accent to-primary/60"
      />

      <!-- Brand -->
      <div class="flex flex-col items-center gap-1.5">
        <img :src="logoSrc" alt="مهرگان پارس" class="h-24 w-auto object-contain" />
        <span class="font-mono text-[11px] uppercase tracking-[0.22em] text-muted">MEHREGAN PARS</span>
      </div>

      <ForcePasswordChangeCard
        v-if="auth.mustChangePassword"
        :initial-current-password="lastPassword"
        @completed="navigateAfterAuth"
        @cancelled="password = ''"
      />

      <template v-else>
        <!-- Heading -->
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-bold text-ink">ورود به سامانه</h1>
          <p class="text-sm text-muted">نام کاربری و رمز عبور خود را وارد کنید.</p>
        </div>

        <!-- Feedback -->
        <div
          v-if="succeeded"
          role="status"
          class="flex items-center gap-2 rounded-2xl border border-success/20 bg-success/10 p-3 text-sm font-medium text-success shadow-sm"
        >
          <CheckCircle2 :size="18" class="shrink-0" aria-hidden="true" />
          <span>ورود با موفقیت انجام شد.</span>
        </div>
        <div
          v-else-if="error"
          role="alert"
          class="flex items-center gap-2 rounded-2xl border border-danger/20 bg-danger/10 p-3 text-sm font-medium text-danger shadow-sm"
        >
          <AlertCircle :size="18" class="shrink-0" aria-hidden="true" />
          <span>{{ error }}</span>
        </div>

        <!-- Login Form -->
        <form id="login-form" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
          <div class="flex flex-col gap-1.5">
            <label for="login-identity" class="text-sm font-medium text-ink">نام کاربری یا شماره موبایل</label>
            <div class="relative">
              <User
                :size="18"
                class="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="login-identity"
                v-model="identity"
                type="text"
                dir="ltr"
                autocomplete="username"
                placeholder="admin"
                class="w-full rounded-2xl border border-border bg-canvas/90 py-2.5 pe-10 ps-3.5 text-end text-sm text-ink tabular-nums shadow-[0_2px_8px_rgba(30,45,32,0.04)] transition-all duration-200 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:shadow-[0_6px_18px_rgba(72,104,77,0.12)] focus-visible:ring-2 focus-visible:ring-primary/30"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <div class="flex items-center justify-between">
              <label for="login-password" class="text-sm font-medium text-ink">رمز عبور</label>
              <button
                type="button"
                class="rounded-lg px-1 text-xs font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                @click="forgotOpen = true"
              >
                فراموشی رمز عبور؟
              </button>
            </div>
            <div class="relative">
              <Lock
                :size="18"
                class="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                dir="ltr"
                autocomplete="current-password"
                placeholder="••••••••"
                class="w-full rounded-2xl border border-border bg-canvas/90 py-2.5 pe-10 ps-11 text-end text-sm text-ink shadow-[0_2px_8px_rgba(30,45,32,0.04)] transition-all duration-200 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:shadow-[0_6px_18px_rgba(72,104,77,0.12)] focus-visible:ring-2 focus-visible:ring-primary/30"
              />
              <button
                id="toggle-password"
                type="button"
                aria-label="نمایش یا مخفی کردن رمز عبور"
                :aria-pressed="showPassword"
                class="absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface/60 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" :size="18" aria-hidden="true" />
                <Eye v-else :size="18" aria-hidden="true" />
              </button>
            </div>
          </div>

          <label class="inline-flex cursor-pointer select-none items-center gap-2">
            <input
              v-model="remember"
              type="checkbox"
              class="h-4 w-4 rounded-md border-border accent-primary focus:ring-primary"
            />
            <span class="text-sm text-ink">مرا به خاطر بسپار</span>
          </label>

          <button
            id="btn-submit-login"
            type="submit"
            :disabled="pending"
            class="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-2.5 text-sm font-medium text-white shadow-[0_12px_24px_-6px_rgba(72,104,77,0.45)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_28px_-6px_rgba(72,104,77,0.55)] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary active:translate-y-0"
          >
            <LogIn :size="19" aria-hidden="true" />
            <span>{{ pending ? 'در حال بررسی...' : 'ورود به سامانه' }}</span>
          </button>
        </form>

        <component
          :is="DevQuickLogin"
          v-if="DevQuickLogin"
          @fill="handleDevFill"
          @quick-login="handleDevQuickLogin"
        />
      </template>
    </div>

    <p
      class="relative z-10 mt-6 rounded-full border border-border bg-card/90 px-4 py-1.5 text-xs text-ink shadow-[0_8px_20px_rgba(30,45,32,0.08)] tabular-nums"
    >
      سامانه کنترل پروژه مهرگان پارس • ۱۴۰۵
    </p>

    <PasswordResetModal v-model="forgotOpen" :identity="identity" />
  </main>
</template>
