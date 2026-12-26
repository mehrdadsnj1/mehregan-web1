<script setup lang="ts">
import { mediaSrc } from '../../services/mediaUrl'
import { BadgeCheck, Upload, PenLine, Trash2 } from 'lucide-vue-next'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import UserAvatar from '../ui/UserAvatar.vue'
import { useProfile } from '../../composables/useProfile'
const { auth, self, form, options, save, cancel, changeStatus, pending, upload, remove, processing } =
  useProfile()
</script>
<template>
  <BaseCard>
    <template #header
      ><span class="flex items-center gap-2"
        ><BadgeCheck :size="19" class="text-primary" />اطلاعات فردی و تصویر پروفایل</span
      ></template
    >
    <div class="flex flex-wrap items-center gap-5 border-b pb-5">
      <UserAvatar :user="auth.user" :status="self?.status" :size="88" />
      <div class="grid gap-2">
        <strong class="text-base">{{ auth.user?.fullName }}</strong>
        <span class="text-xs text-muted">{{ auth.label }}</span>
        <div class="flex flex-wrap items-center gap-2">
          <label
            class="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs text-primary focus-within:ring"
            ><Upload :size="15" />تغییر تصویر پروفایل
            <input
              type="file"
              class="sr-only"
              accept="image/png,image/jpeg,image/webp"
              :disabled="processing"
              @change="upload($event, 'avatarUrl')"
          /></label>
          <BaseButton
            v-if="auth.user?.avatarUrl"
            variant="ghost"
            class="text-xs text-danger"
            :disabled="processing"
            @click="remove('avatarUrl')"
            ><Trash2 :size="14" />حذف عکس</BaseButton
          >
        </div>
      </div>
      <BaseSelect
        class="min-w-40"
        label="وضعیت حضور"
        :options="options"
        :model-value="self?.status ?? 'offline'"
        :disabled="!self || pending"
        @update:model-value="changeStatus"
      />
    </div>
    <form
      id="profile-editor"
      class="my-5 grid gap-4 sm:grid-cols-2"
      @submit.prevent="save"
      @reset.prevent="cancel"
    >
      <BaseInput v-model="form.fullName" label="نام و نام خانوادگی" required maxlength="80" />
      <BaseInput label="سمت سازمانی" :model-value="auth.label" disabled class="bg-canvas text-muted" />
      <BaseInput v-model="form.phone" label="شماره موبایل" type="tel" dir="ltr" maxlength="24" />
      <BaseInput v-model="form.email" label="ایمیل کاری" type="email" dir="ltr" maxlength="120" />
    </form>
    <div class="flex flex-wrap items-center gap-3 rounded-lg border border-dashed bg-canvas p-4">
      <div class="me-auto">
        <strong class="flex items-center gap-2"
          ><PenLine :size="16" class="text-accent" />امضای دیجیتال</strong
        >
        <p class="mt-1 text-xs text-muted">برای گزارش‌ها و صورت‌وضعیت‌های پیمانکاران</p>
      </div>
      <img
        v-if="auth.user?.signatureUrl"
        :src="mediaSrc(auth.user.signatureUrl)"
        class="h-14 max-w-32 rounded bg-white object-contain"
        alt="پیش‌نمایش امضا"
      />
      <label class="cursor-pointer rounded border bg-white px-3 py-2 text-xs text-primary focus-within:ring"
        >بارگذاری امضا<input
          type="file"
          class="sr-only"
          accept="image/png,image/jpeg,image/webp"
          :disabled="processing"
          @change="upload($event, 'signatureUrl')"
      /></label>
      <BaseButton
        v-if="auth.user?.signatureUrl"
        variant="ghost"
        aria-label="حذف امضا"
        :disabled="processing"
        @click="remove('signatureUrl')"
        ><Trash2 :size="16"
      /></BaseButton>
    </div>
    <p class="mt-3 text-xs text-muted">عکس، امضا و وضعیت حضور بلافاصله ذخیره می‌شوند.</p>
  </BaseCard>
</template>
