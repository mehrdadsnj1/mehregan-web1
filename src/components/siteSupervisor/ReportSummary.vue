<script setup lang="ts">
import { mediaSrc } from '../../services/mediaUrl'
import { computed } from 'vue'
import { ClipboardCheck, Image, Users, Check } from 'lucide-vue-next'
import type { DailyReport } from '../../types/dailyReport'
import { taskStatusLabels } from '../../types/dailyReport'
import { activityPlace, reportDocuments, editable, stages } from '../../engines/dailyReportRules'
import type { TaskLocation } from '../../types/project'
import type { DailyWorkspace } from '../../services/dailyReports'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
const props = defineProps<{ data: DailyWorkspace; report: DailyReport; canEdit?: boolean; full?: boolean }>()
defineEmits<{ edit: []; inspect: [] }>()
const moves = computed(() =>
  editable(props.report.review)
    ? reportDocuments(props.data.transactions, props.report)
    : props.data.transactions.filter((t) => props.report.warehouseTransactionIds.includes(t.id)),
)
const engineers = computed(() =>
  props.report.engineerIds.map((id) => props.data.people.find((p) => p.value === id)?.label || id),
)
function place(location: TaskLocation, taskId?: string) {
  const task = taskId ? props.data.tasks.find((r) => r.task.id === taskId)?.task : undefined
  return activityPlace(props.data.places, location, task?.spaceName)
}
const item = (id: string) => props.data.items.find((i) => i.id === id)?.name ?? id
const roles = ['سرپرست کارگاه', 'مدیر اجرایی', 'مدیر کنترل پروژه']
</script>
<template>
  <aside class="grid min-w-0 grid-cols-1 gap-4">
    <slot name="timeline">
    <BaseCard>
      <template #header
        ><span class="flex items-center gap-2"
          ><ClipboardCheck :size="18" class="text-primary" />زنجیره تأیید گزارش</span
        ></template
      >
      <div class="grid gap-3">
        <StatusBadge
          v-if="report.id"
          class="justify-self-start"
          :variant="stages[report.review.status].tone"
          >{{ stages[report.review.status].label }}</StatusBadge
        >
        <div v-for="(role, i) in roles" :key="role" class="flex items-center gap-3">
          <span
            class="grid size-7 place-items-center rounded-full"
            :class="report.review.approvals[i] ? 'bg-primary text-white' : 'bg-surface'"
          >
            <Check v-if="report.review.approvals[i]" :size="14" /><template v-else>{{ fa(i + 1) }}</template>
          </span>
          {{ role
          }}<small class="ms-auto text-muted">{{
            report.review.approvals[i]
              ? 'تأیید شد'
              : i === report.review.approvals.length
                ? 'مرحله جاری'
                : 'در انتظار'
          }}</small>
        </div>
        <BaseButton v-if="!full && report.id" variant="outline" @click="$emit('inspect')"
          >مشاهده گزارش · {{ fa(report.taskLogs.length) }} فعالیت</BaseButton
        >
      </div>
    </BaseCard>
    </slot>
    <BaseCard v-if="full">
      <template #header>فعالیت‌های ثبت‌شده</template>
      <div
        v-for="log in report.taskLogs"
        :key="log.id"
        class="grid gap-2 border-b py-3 text-xs last:border-0"
      >
        <strong class="text-sm"
          >{{ log.source === 'extra' ? 'مازاد · ' : ''
          }}{{
            log.title ?? data.tasks.find((r) => r.task.id === log.taskId)?.task.name ?? log.description
          }}</strong
        >
        <span>{{ place(log.location, log.taskId) }}</span>
        <b>{{ fa(log.quantity.value) }} {{ log.quantity.unit }} · {{ taskStatusLabels[log.status] }}</b>
        <span
          >{{ log.trade }} · {{ log.contractorName }} · {{ fa(log.workerCount) }} نفر ·
          {{ fa(log.hoursWorked) }} ساعت</span
        >
        <span v-for="m in log.materialsConsumed" :key="m.itemId"
          >{{ item(m.itemId) }} · {{ fa(m.quantity.value) }} {{ m.quantity.unit }}</span
        >
        <p v-if="log.justification">{{ log.justification }}</p>
        <p>{{ log.description }}</p>
        <p v-if="log.notes">{{ log.notes }}</p>
      </div>
    </BaseCard>
    <BaseCard>
      <template #header
        ><span class="flex items-center gap-2"
          ><Users :size="18" class="text-primary" />حضور و جزئیات روز</span
        ></template
      >
      <div class="grid gap-3 text-xs leading-5">
        <p>مهندسین حاضر · {{ engineers.join('، ') || '—' }}</p>
        <b>نیروهای کارگاه · {{ fa(report.attendance.length) }} نفر</b>
        <p v-for="w in report.attendance" :key="w.workerId">
          {{ w.name }} · {{ fa(w.arrivalTime) }} تا {{ fa(w.departureTime) }}
          {{ w.leftEarly ? '· ' + w.reason : '' }}
        </p>
        <p v-for="(a, i) in report.workerActivities" :key="i">
          {{ report.attendance.find((w) => w.workerId === a.workerId)?.name }} · {{ a.description }} ·
          {{ place(a.location) }} · {{ fa(a.quantity.value) }} {{ a.quantity.unit }}
        </p>
        <details class="border-t pt-3">
          <summary class="cursor-pointer font-bold">اسناد ورود و خروج انبار · {{ fa(moves.length) }}</summary>
          <p v-for="t in moves" :key="t.id" class="mt-2">
            {{ t.type === 'IN' ? 'ورود' : 'خروج' }} · {{ item(t.itemId) }} · {{ fa(t.quantity.value) }}
            {{ t.quantity.unit }} · <bdi>{{ fa(t.documentNumber ?? t.id) }}</bdi>
          </p>
        </details>
        <p>بازدیدها و جلسات · {{ [...report.visits, ...report.meetings].join('، ') || 'موردی ندارد' }}</p>
        <p>موانع اجرایی · {{ report.issues.none ? 'موردی ندارد' : report.issues.items.join('، ') }}</p>
        <BaseButton v-if="canEdit" variant="outline" @click="$emit('edit')">ثبت حضور و جزئیات روز</BaseButton>
      </div>
    </BaseCard>
    <BaseCard>
      <template #header
        ><span class="flex items-center gap-2"><Image :size="18" class="text-primary" />تصاویر فعالیت‌ها</span
        ><StatusBadge>{{ fa(report.media.length) }} از ۴</StatusBadge></template
      >
      <p v-if="!report.media.length" class="text-xs text-muted">
        {{ canEdit ? 'تصویر هر فعالیت را در فرم پیشرفت آن اضافه کنید.' : 'تصویری ثبت نشده است.' }}
      </p>
      <div class="grid gap-3" :class="!full && 'grid-cols-2'">
        <figure v-for="m in report.media" :key="m.id">
          <img
            :src="mediaSrc(m.imageUrl)"
            :alt="m.caption"
            class="w-full rounded-md object-cover"
            :class="!full && 'aspect-video'"
          />
          <figcaption class="mt-1 text-xs">{{ m.caption }} · {{ place(m.location, m.taskId) }}</figcaption>
        </figure>
      </div>
    </BaseCard>
  </aside>
</template>
