<script setup lang="ts">
import { computed } from 'vue'
import { Check, Undo2 } from 'lucide-vue-next'
import type { DailyReport } from '../../types/dailyReport'
import type { ReviewWorkspace } from '../../services/approvals'
import { fa, jalaliTime } from '../../utils/persian'
import { roleLabels } from '../../types/rbac'
const props = defineProps<{ report: DailyReport; people: ReviewWorkspace['people']; expanded?: boolean }>()
const name = (id: string) => props.people.find((p) => p.value === id)?.label ?? id
const steps = computed(() => {
  const { review, returns } = props.report
  const returned = review.status === 'returned' ? returns?.[returns.length - 1] : undefined
  const approvals = returned?.approvals ?? review.approvals
  return ['سرپرست کارگاه', 'مدیر اجرایی', 'کنترل پروژه'].map((role, i) => {
    const signed = approvals[i]
    const rejected = i === approvals.length && review.status === 'returned'
    const actor = signed ?? (rejected && returned?.returnedBy)
    return {
      role,
      signed,
      rejected,
      active: !rejected && i === approvals.length,
      label: actor ? name(actor.userId) : i === approvals.length ? 'در انتظار بررسی' : 'در انتظار',
      stamp: actor && jalaliTime(actor.signedAt),
      remark: signed && 'remark' in signed ? signed.remark : '',
    }
  })
})
</script>
<template>
  <ol class="grid gap-3 rounded-lg border bg-canvas p-3" :class="!expanded && 'sm:grid-cols-3'">
    <li v-for="(step, i) in steps" :key="step.role" class="flex items-start gap-2 text-xs">
      <span
        class="grid size-6 shrink-0 place-items-center rounded-full font-bold"
        :class="
          step.signed
            ? 'bg-success text-white'
            : step.rejected
              ? 'bg-danger text-white'
              : step.active
                ? 'bg-primary text-white'
                : 'bg-surface text-muted'
        "
      >
        <Check v-if="step.signed" :size="14" /><Undo2 v-else-if="step.rejected" :size="14" /><template
          v-else
          >{{ fa(i + 1) }}</template
        >
      </span>
      <div class="grid gap-1">
        <b>{{ step.role }}</b>
        <span :class="step.signed ? 'text-success' : step.rejected ? 'text-danger' : 'text-muted'">{{
          step.label
        }}</span>
        <time v-if="step.stamp" class="text-muted">{{ step.stamp }}</time>
        <span v-if="step.remark">{{ step.remark }}</span>
      </div>
    </li>
  </ol>
  <p v-if="report.review.status === 'returned'" class="rounded bg-danger/5 p-3 text-danger">
    علت برگشت · {{ report.review.remarks }}
  </p>
  <details v-if="report.returns?.length" class="text-xs leading-6" :open="expanded">
    <summary class="cursor-pointer font-bold text-primary">
      سوابق برگشت و اصلاح · {{ fa(report.returns.length) }}
    </summary>
    <div v-for="entry in report.returns" :key="entry.revision" class="mt-2 rounded border p-3">
      <p v-for="a in entry.approvals" :key="a.role">
        {{ roleLabels[a.role] }} · {{ name(a.userId) }} · {{ jalaliTime(a.signedAt) }}
        <span v-if="'remark' in a">{{ a.remark }}</span>
      </p>
      <p class="text-danger">
        برگشت توسط {{ name(entry.returnedBy.userId) }} · {{ jalaliTime(entry.returnedBy.signedAt) }}
      </p>
      <p>{{ entry.remarks }}</p>
    </div>
  </details>
</template>
