<script setup lang="ts">
import { ChartColumn, CheckCircle2, Clock3, LockKeyhole, Route } from 'lucide-vue-next'
import type { DashboardData } from '../../services/dashboard'
import { fa } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import { percent } from './format'

defineProps<{ data: DashboardData }>()
</script>
<template>
  <BaseCard>
    <template #header>
      <h2 class="flex items-center gap-2">
        <ChartColumn :size="18" class="text-primary" />
        <template v-if="data.schedule?.count && data.financial?.total"
          >وضعیت فعالیت‌ها و صورت‌وضعیت‌ها</template
        >
        <template v-else-if="data.schedule?.count">وضعیت فعالیت‌ها</template>
        <template v-else>تطابق صورت‌وضعیت‌ها</template>
      </h2>
    </template>
    <template v-if="data.schedule?.count">
      <div class="mb-3 flex items-center justify-between text-xs text-muted">
        <span>{{ fa(data.schedule.count) }} فعالیت</span>
        <span>هر فعالیت می‌تواند چند وضعیت داشته باشد</span>
      </div>
      <dl class="grid grid-cols-2 gap-2">
        <div>
          <dt><CheckCircle2 class="text-success" />تکمیل‌شده</dt>
          <dd>{{ fa(data.schedule.completed) }}</dd>
        </div>
        <div>
          <dt><Clock3 class="text-primary" />در حال اجرا</dt>
          <dd>{{ fa(data.schedule.inProgress) }}</dd>
        </div>
        <div v-if="data.schedule.locked !== null">
          <dt><LockKeyhole class="text-warning" />قفل انبار</dt>
          <dd>{{ fa(data.schedule.locked) }}</dd>
        </div>
        <div>
          <dt><Route class="text-danger" />مسیر بحرانی</dt>
          <dd>{{ fa(data.schedule.critical) }}</dd>
        </div>
      </dl>
    </template>
    <div
      v-if="data.financial?.total"
      class="grid gap-3 text-xs"
      :class="!!data.schedule?.count && 'mt-5 border-t pt-4'"
    >
      <div class="flex items-center justify-between">
        <strong>تطابق صورت‌وضعیت‌ها</strong>
        <span class="text-muted">{{ fa(data.financial.total) }} مجازی</span>
      </div>
      <div class="flex justify-between">
        <span>برداشت واقعی · {{ fa(data.financial.measured) }}</span
        ><b>{{ percent(data.financial.measuredPercent) }}</b>
      </div>
      <div class="track">
        <span class="bg-accent" :style="{ width: data.financial.measuredPercent + '%' }" />
      </div>
      <div class="flex justify-between">
        <span>تأیید نهایی · {{ fa(data.financial.finalizedCount) }}</span
        ><b>{{ percent(data.financial.finalPercent) }}</b>
      </div>
      <div class="track">
        <span class="bg-primary" :style="{ width: data.financial.finalPercent + '%' }" />
      </div>
    </div>
  </BaseCard>
</template>
<style scoped>
@reference "../../style.css";
dl > div {
  @apply flex flex-wrap items-center justify-between gap-1 rounded-md bg-canvas px-3 py-2.5;
}
dt {
  @apply flex items-center gap-1.5 text-xs;
}
dt svg {
  @apply size-4;
}
dd {
  @apply text-lg font-bold;
}
.track {
  @apply -mt-1 h-2 rounded-sm bg-canvas;
}
.track > span {
  @apply block h-full rounded-sm;
}
</style>
