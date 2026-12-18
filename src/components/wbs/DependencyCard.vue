<script setup lang="ts">
import { computed, ref } from 'vue'
import { Network, Plus, X } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseButton from '../ui/BaseButton.vue'
import WbsNumber from './WbsNumber.vue'
import type { WbsActivity, MasterWbsDependency } from '../../types/wbs'
import { fa } from '../../utils/persian'
import { validateDependencies, touches } from '../../engines/wbsRules'
const props = defineProps<{
  item: WbsActivity
  activities: WbsActivity[]
  allLinks: MasterWbsDependency[]
  editable: boolean
}>()
const links = defineModel<MasterWbsDependency[]>({ required: true })
const open = ref(false),
  incoming = ref(true),
  other = ref(''),
  type = ref('FS'),
  lag = ref(0),
  error = ref('')
const options = computed(() =>
  props.activities
    .filter((i) => i.id !== props.item.id)
    .map((i) => ({ value: i.id, label: fa(i.code) + ' · ' + i.name })),
)
const sides = computed(() =>
  [true, false].map((before) => ({
    before,
    title: before ? 'پیش‌نیاز' : 'پس‌نیاز',
    rows: links.value.flatMap((link, index) => {
      if ((link.successorId === props.item.id) !== before) return []
      const id = before ? link.predecessorId : link.successorId
      const name = options.value.find((o) => o.value === id)?.label
      const days = link.lagDays
      return [{ index, name, type: link.type, lag: days ? fa((days > 0 ? '+' : '') + days) : '' }]
    }),
  })),
)
function start(before: boolean) {
  incoming.value = before
  other.value = options.value[0]?.value ?? ''
  type.value = 'FS'
  lag.value = 0
  error.value = ''
  open.value = true
}
function add() {
  if (!props.editable) return
  const id = props.item.id
  const edge: MasterWbsDependency = {
    predecessorId: incoming.value ? other.value : id,
    successorId: incoming.value ? id : other.value,
    type: type.value === 'SS' ? 'SS' : 'FS',
    lagDays: lag.value,
  }
  try {
    const activities = [...props.activities.filter((a) => a.id !== id), props.item]
    validateDependencies(activities, [...props.allLinks.filter((l) => !touches(l, id)), ...links.value, edge])
    links.value = [...links.value, edge]
    open.value = false
  } catch (e) {
    error.value = (e as Error).message
  }
}
</script>
<template>
  <BaseCard class="rounded-xl">
    <h3 class="mb-4 flex items-center gap-2 font-bold">
      <Network :size="18" class="text-primary" />روابط پیش‌نیاز و پس‌نیاز در ساختار شکست مادر
    </h3>
    <div class="grid gap-3 sm:grid-cols-2">
      <div
        v-for="side in sides"
        :key="side.title"
        class="flex min-w-0 flex-col gap-2 rounded-xl border bg-canvas p-3"
      >
        <h4 class="mb-1 text-[13px] font-bold">فعالیت‌های {{ side.title }}</h4>
        <p v-if="!side.rows.length" class="py-2 text-xs text-muted">رابطه‌ای ثبت نشده است.</p>
        <div
          v-for="row in side.rows"
          :key="row.index"
          class="flex flex-wrap items-center gap-1.5 rounded-lg border bg-card p-2 text-xs"
        >
          <span class="min-w-14 flex-1 wrap-anywhere">{{ row.name }}</span>
          <span
            class="rounded px-1.5 py-0.5 font-bold"
            :class="row.type === 'FS' ? 'bg-primary/10 text-primary' : 'bg-surface'"
          >
            <bdi dir="ltr">{{ row.type }} {{ row.lag }}</bdi
            >{{ row.lag ? ' روز' : '' }}
          </span>
          <button
            v-if="editable"
            :aria-label="'حذف رابطه ' + row.name"
            class="text-muted hover:text-danger"
            @click="links.splice(row.index, 1)"
          >
            <X :size="15" />
          </button>
        </div>
        <button
          class="mt-auto flex items-center gap-1 pt-1 text-xs font-medium text-primary"
          :disabled="!options.length"
          @click="start(side.before)"
        >
          <Plus :size="14" />افزودن {{ side.title }}
        </button>
      </div>
    </div>
    <BaseModal v-if="editable" v-model="open" :title="incoming ? 'افزودن پیش‌نیاز' : 'افزودن پس‌نیاز'">
      <form class="grid gap-4" @submit.prevent="add">
        <BaseSelect v-model="other" :options="options" label="فعالیت مرتبط" />
        <BaseSelect
          v-model="type"
          :options="[
            { value: 'FS', label: 'FS · پایان به شروع' },
            { value: 'SS', label: 'SS · شروع به شروع' },
          ]"
          label="نوع رابطه"
        />
        <label class="text-xs text-muted"
          >تأخیر (روز)<WbsNumber v-model="lag" label="تأخیر (روز)" integer class="mt-1"
        /></label>
        <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
        <BaseButton type="submit">افزودن رابطه</BaseButton>
      </form>
    </BaseModal>
  </BaseCard>
</template>
