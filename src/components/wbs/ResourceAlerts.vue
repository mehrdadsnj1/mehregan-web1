<script setup lang="ts">
import { computed, ref } from 'vue'
import { Bell } from 'lucide-vue-next'
import { useAuth } from '../../stores/auth'
import { useWarehouseAlerts } from '../../services'
import { fa } from '../../utils/persian'
import BaseModal from '../ui/BaseModal.vue'
const auth = useAuth()
const { data } = useWarehouseAlerts()
const open = ref(false)
const alerts = computed(() => {
  const role = auth.role
  if (!data.value || (role !== 'projectManager' && role !== 'warehouseKeeper')) return []
  if (!auth.can(role === 'projectManager' ? 'wbs.read' : 'warehouse.read')) return []
  return data.value[role].filter((a) => a.projectId === auth.actor.projectId)
})
</script>
<template>
  <button aria-label="اعلان‌ها" class="relative p-1" @click="open = true">
    <Bell :size="19" />
    <span
      v-if="alerts.length"
      class="absolute -end-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] text-white"
      >{{ fa(alerts.length) }}</span
    >
  </button>
  <BaseModal v-model="open" title="هشدارهای تأمین منابع">
    <p v-if="!alerts.length" class="text-muted">هشدار فعالی ندارید.</p>
    <ul class="divide-y">
      <li v-for="(alert, index) in alerts" :key="index" class="space-y-1 py-3">
        <p class="font-medium">
          {{
            alert.kind === 'labor' ? 'پیگیری قرارداد' : alert.kind === 'tool' ? 'بررسی ابزار' : 'تأمین مصالح'
          }}
          — {{ alert.resource }}
        </p>
        <p class="text-xs text-muted">
          {{ alert.activity }} · واحد <bdi>{{ fa(alert.unitId) }}</bdi> · شروع در
          <bdi dir="ltr">{{ fa(alert.neededBy) }}</bdi>
        </p>
      </li>
    </ul>
  </BaseModal>
</template>
