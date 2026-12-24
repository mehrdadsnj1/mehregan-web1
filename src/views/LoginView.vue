<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, LogIn, User } from 'lucide-vue-next'
import BaseModal from '../components/ui/BaseModal.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import BaseInput from '../components/ui/BaseInput.vue'
import ArchitecturalBackground from '../components/login/ArchitecturalBackground.vue'
import ForcePasswordChangeCard from '../components/login/ForcePasswordChangeCard.vue'
import { useAuth } from '../stores/auth'
import { requestPasswordReset } from '../services/adapters'

const DevQuickLogin = import.meta.env.VITE_DATA_SOURCE !== 'api' && import.meta.env.DEV
  ? defineAsyncComponent(() => import('../components/login/DevQuickLogin.vue'))
  : null

const auth = useAuth()
const route = useRoute()
const router = useRouter()

const identity = ref('')
const password = ref('')
const remember = ref(true)
const showPassword = ref(false)
const pending = ref(false)
const error = ref(auth.sessionError)
const succeeded = ref(false)
const lastPassword = ref('')

const forgotOpen = ref(false)
const forgotIdentity = ref('')
const forgotMessage = ref('')
const forgotError = ref('')
const forgotPending = ref(false)

function openForgot() {
  forgotIdentity.value = identity.value
  forgotMessage.value = ''
  forgotError.value = ''
  forgotOpen.value = true
}

async function submitForgot() {
  forgotError.value = ''
  forgotMessage.value = ''
  forgotPending.value = true
  try {
    forgotMessage.value = await requestPasswordReset(forgotIdentity.value)
  } catch (err) {
    forgotError.value = err instanceof Error ? err.message : 'خطا در ثبت درخواست بازیابی.'
  } finally {
    forgotPending.value = false
  }
}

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
      class="relative z-10 flex w-full max-w-[420px] flex-col gap-6 rounded-lg border border-border bg-card p-6 shadow-[0_12px_36px_rgba(30,45,32,0.08)] sm:p-8"
    >
      <!-- Brand -->
      <div class="flex items-center gap-3">
        <div
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-surface"
          aria-hidden="true"
        >
          <svg width="26" height="30" viewBox="0 0 36 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M18 3C11.5 7.2 8 13.8 8 22V36H28V22C28 13.8 24.5 7.2 18 3Z"
              stroke="#B89658"
              stroke-width="2"
              fill="none"
            />
            <path d="M18 6L13 21L18 34L23 21L18 6Z" fill="#48684D" />
            <path d="M12 16L6 27L11 35L15 26L12 16Z" fill="#48684D" />
            <path d="M24 16L30 27L25 35L21 26L24 16Z" fill="#48684D" />
          </svg>
        </div>
        <div class="flex flex-col">
          <span class="text-xl font-bold leading-tight text-ink">مهرگان</span>
          <span class="font-mono text-xs uppercase tracking-wider text-muted">MEHREGAN</span>
        </div>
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
          class="flex items-center gap-2 rounded-md border border-success/20 bg-success/10 p-3 text-sm font-medium text-success"
        >
          <CheckCircle2 :size="18" class="shrink-0" aria-hidden="true" />
          <span>ورود با موفقیت انجام شد.</span>
        </div>
        <div
          v-else-if="error"
          role="alert"
          class="flex items-center gap-2 rounded-md border border-danger/20 bg-danger/10 p-3 text-sm font-medium text-danger"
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
                class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="login-identity"
                v-model="identity"
                type="text"
                dir="ltr"
                autocomplete="username"
                placeholder="admin"
                class="w-full rounded-md border border-border bg-canvas py-2.5 pe-10 ps-3 text-end text-sm text-ink tabular-nums placeholder:text-muted focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </div>
          </div>

          <div class="flex flex-col gap-1.5">
            <div class="flex items-center justify-between">
              <label for="login-password" class="text-sm font-medium text-ink">رمز عبور</label>
              <button
                type="button"
                class="rounded text-xs font-medium text-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                @click="openForgot"
              >
                فراموشی رمز عبور؟
              </button>
            </div>
            <div class="relative">
              <Lock
                :size="18"
                class="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                dir="ltr"
                autocomplete="current-password"
                placeholder="••••••••"
                class="w-full rounded-md border border-border bg-canvas py-2.5 pe-10 ps-10 text-end text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <button
                id="toggle-password"
                type="button"
                aria-label="نمایش یا مخفی کردن رمز عبور"
                :aria-pressed="showPassword"
                class="absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              class="h-4 w-4 rounded border-border accent-primary focus:ring-primary"
            />
            <span class="text-sm text-ink">مرا به خاطر بسپار</span>
          </label>

          <button
            id="btn-submit-login"
            type="submit"
            :disabled="pending"
            class="mt-1 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
      class="relative z-10 mt-6 rounded-full border border-border bg-card/90 px-3 py-1 text-xs text-ink tabular-nums"
    >
      سامانه کنترل پروژه مهرگان • ۱۴۰۵
    </p>

    <BaseModal v-model="forgotOpen" title="بازیابی رمز عبور">
      <form class="flex flex-col gap-4" novalidate @submit.prevent="submitForgot">
        <p class="text-sm text-muted">
          نام کاربری یا شماره موبایل ثبت‌شده خود را وارد کنید تا درخواست بازیابی برای مدیر سامانه ارسال شود.
        </p>
        <BaseInput
          v-model="forgotIdentity"
          label="نام کاربری یا شماره موبایل"
          dir="ltr"
          class="text-end tabular-nums"
          placeholder="09123456789"
        />
        <p
          v-if="forgotMessage"
          role="status"
          class="rounded-md border border-success/20 bg-success/10 p-3 text-xs font-medium text-success"
        >
          {{ forgotMessage }}
        </p>
        <p
          v-else-if="forgotError"
          role="alert"
          class="rounded-md border border-danger/20 bg-danger/10 p-3 text-xs font-medium text-danger"
        >
          {{ forgotError }}
        </p>
        <div class="flex justify-end gap-2">
          <BaseButton variant="ghost" @click="forgotOpen = false">بستن</BaseButton>
          <BaseButton type="submit" :disabled="forgotPending">ثبت درخواست</BaseButton>
        </div>
      </form>
    </BaseModal>
  </main>
</template>
