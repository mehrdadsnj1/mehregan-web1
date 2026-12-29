<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ClipboardCheck } from 'lucide-vue-next'
import type { CatalogWorkspace, GateCheck, GateStatus } from '../../types/catalog'
import { useAuth } from '../../stores/auth'
import { useDomain } from '../../services'
import { catalog } from '../../services/adapters'
import { useAction } from '../../composables/useAction'
import { fa, jalaliTime } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'

const props = defineProps<{ taskId: string; locked: boolean }>()
const auth = useAuth()
const cache = useQueryClient()
const { pending, run, error } = useAction()
const { data: users } = useDomain('users')
const editable = computed(() => auth.can('projects.update') && !props.locked)
const statuses: Record<GateStatus, string> = {
  pending: 'در انتظار',
  approved: 'تأییدشده',
  waived: 'صرف‌نظر',
  not_applicable: 'غیرموضوعی',
}

const key = computed(() => ['mehregan', 'catalogSetup', auth.actor])
const { data: setup, error: loadError, refetch } = useQuery({
  queryKey: key,
  queryFn: () => catalog.setup(auth.actor.projectId),
  retry: false,
})
const version = computed(() => setup.value?.catalogReleaseVersion)
const { data: definitions } = useQuery({
  queryKey: computed(() => ['mehregan', 'catalogGates', version.value]),
  queryFn: () => catalog.gates(version.value!),
  enabled: computed(() => !!version.value && auth.can('wbs.read')),
  staleTime: Infinity,
  retry: false,
})
const labels = computed(() => new Map(definitions.value?.map(d => [d.code, d])))
const gates = computed(() => setup.value?.gates.filter(g => g.taskId === props.taskId) ?? [])
const remaining = computed(() => gates.value.filter(g => g.status === 'pending').length)
const rows = ref<GateCheck[]>([])
watch(gates, (next) => {
  // Preserve other unsaved notes when a single check advances the setup revision.
  rows.value = next.map(g => rows.value.find(r =>
    r.taskId === g.taskId && r.gateCode === g.gateCode && r.checkedAt === g.checkedAt,
  ) ?? { ...g })
}, { immediate: true })

function actor(id: string) {
  return users.value?.find(u => u.id === id)?.fullName ?? id
}
function changed(row: GateCheck) {
  const saved = gates.value.find(g => g.gateCode === row.gateCode)
  return saved && (row.status !== saved.status || (row.note?.trim() || null) !== saved.note)
}
function save(row: GateCheck) {
  if (!editable.value || !setup.value || !changed(row)) return
  const { setupRevision } = setup.value
  const queryKey = key.value
  void run(async () => {
    try {
      const result = await catalog.updateGate(auth.actor, row.taskId, row.gateCode, setupRevision, {
        status: row.status, note: row.note?.trim() || null,
      })
      cache.setQueryData<CatalogWorkspace>(queryKey, current => {
        if (!current || current.setupRevision >= result.setupRevision) return current
        const { setupRevision, ...updated } = result
        const gates = current.gates.map(g =>
          g.taskId === updated.taskId && g.gateCode === updated.gateCode ? updated : g,
        )
        return { ...current, gates, setupRevision }
      })
    } catch (e) {
      if ((e as { code?: string }).code === 'STALE_SETUP') await refetch()
      throw e
    }
  }, 'وضعیت کنترل ثبت شد.')
}
</script>

<template>
  <section class="grid min-w-0 gap-3 border-y py-4">
    <h4 class="flex flex-wrap items-center gap-2 text-sm font-bold">
      <ClipboardCheck :size="18" class="text-primary" />
      کنترل‌های آمادگی و کیفیت <bdi dir="ltr" class="text-xs text-muted">G01–G25</bdi>
      <StatusBadge v-if="rows.length" :variant="remaining ? 'gold' : 'success'">
        {{ fa(rows.length - remaining) }} از {{ fa(rows.length) }}
      </StatusBadge>
    </h4>
    <div v-if="loadError" role="alert" class="text-xs text-danger">
      {{ loadError.message }}
      <BaseButton variant="ghost" @click="refetch()">تلاش دوباره</BaseButton>
    </div>
    <p v-else-if="!setup" class="text-xs text-muted">دریافت کنترل‌ها…</p>
    <p v-else-if="!rows.length" class="text-xs text-muted">کنترلی برای این فعالیت تعریف نشده است.</p>
    <article
      v-for="row in rows"
      :key="row.gateCode"
      :data-gate-code="row.gateCode"
      class="grid min-w-0 gap-2 rounded-lg border bg-canvas p-3 text-xs leading-5"
    >
      <h5 class="flex items-start gap-2 font-bold">
        <StatusBadge dir="ltr">{{ row.gateCode }}</StatusBadge>
        {{ labels.get(row.gateCode)?.title }}
      </h5>
      <p v-if="labels.has(row.gateCode)" class="text-muted">{{ labels.get(row.gateCode)?.criteria }}</p>
      <label class="grid gap-1">
        وضعیت
        <select v-model="row.status" class="rounded border bg-card px-2 py-2 text-sm" :disabled="!editable || pending">
          <option v-for="(label, value) in statuses" :key="value" :value="value">{{ label }}</option>
        </select>
      </label>
      <label class="grid gap-1">
        یادداشت
        <textarea
          v-model="row.note"
          rows="2"
          maxlength="4096"
          class="w-full rounded border bg-card p-2 text-sm"
          :readonly="!editable || pending"
        />
      </label>
      <div class="flex flex-wrap items-center gap-2">
        <span v-if="row.checkedBy && row.checkedAt" data-gate-actor class="break-words text-muted">
          {{ actor(row.checkedBy) }} · {{ jalaliTime(row.checkedAt) }}
        </span>
        <BaseButton
          v-if="editable"
          class="ms-auto scroll-mb-28"
          variant="outline"
          :disabled="pending || !changed(row)"
          @click="save(row)"
        >ثبت کنترل</BaseButton>
      </div>
    </article>
    <p v-if="error" role="alert" class="text-xs text-danger">{{ error }}</p>
  </section>
</template>
