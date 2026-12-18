<script setup lang="ts">
import { Building2 } from 'lucide-vue-next'
import ProfileEditor from '../components/profile/ProfileEditor.vue'
import AccountPreferences from '../components/profile/AccountPreferences.vue'
import ColleaguesDirectory from '../components/profile/ColleaguesDirectory.vue'
import BaseCard from '../components/ui/BaseCard.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import StatusBadge from '../components/ui/StatusBadge.vue'
import { useAuth } from '../stores/auth'
import { useProject } from '../stores/project'
const auth = useAuth(),
  project = useProject()
</script>
<template>
  <div
    v-if="auth.user"
    :key="auth.userId + project.active?.id"
    class="mx-auto grid max-w-[1440px] grid-cols-1 gap-5 pb-24"
  >
    <BaseCard>
      <div class="flex flex-wrap items-center gap-3">
        <h2 class="text-lg font-bold">پروفایل کاربری و همکاران پروژه</h2>
        <StatusBadge><Building2 :size="14" />{{ project.active?.name }}</StatusBadge>
        <div class="ms-auto flex gap-2">
          <BaseButton type="reset" form="profile-editor" variant="ghost">انصراف</BaseButton>
          <BaseButton type="submit" form="profile-editor">ذخیره تغییرات پروفایل</BaseButton>
        </div>
      </div>
    </BaseCard>
    <div class="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-12">
      <div class="grid min-w-0 gap-5 xl:col-span-7"><ProfileEditor /><AccountPreferences /></div>
      <ColleaguesDirectory class="xl:col-span-5" />
    </div>
  </div>
</template>
