<script setup lang="ts">
import { LockKeyhole, ShieldCheck } from 'lucide-vue-next'
import type { ActivityState } from '../../engines/dailyReportRules'
import { fa } from '../../utils/persian'
defineProps<{ state: ActivityState; compact?: boolean }>()
</script>
<template>
  <div
    v-if="state.materials.length || state.check.blocked"
    class="grid gap-2 rounded-md p-3 text-xs"
    :class="state.check.blocked ? 'bg-danger/5' : 'bg-primary/5'"
  >
    <strong v-if="state.check.blocked" role="alert" class="flex items-center gap-2 text-danger"
      ><LockKeyhole :size="15" />{{ state.check.reason }}</strong
    >
    <strong v-else class="flex items-center gap-2 text-success"
      ><ShieldCheck :size="16" />خروج مصالح از انبار تأیید شد</strong
    >
    <div
      v-for="m in state.materials"
      :key="m.id"
      class="flex flex-wrap items-center gap-x-4 gap-y-2"
      :class="state.check.blocked && state.check.itemIds?.includes(m.id) && 'text-danger'"
    >
      <b>{{ fa(m.name) }} ({{ m.unit }})</b>
      <span
        >نیاز <b>{{ fa(m.required) }}</b></span
      >
      <span
        >خروج انبار <b>{{ fa(m.issued) }}</b></span
      >
      <span v-if="!compact || m.prior"
        >مصرف قبلی <b>{{ fa(m.prior) }}</b></span
      >
      <span v-if="m.current && (!compact || state.check.blocked)"
        >مصرف امروز <b>{{ fa(m.current) }}</b></span
      >
      <span v-if="!compact || m.prior"
        >مانده <b>{{ fa(m.remaining) }}</b></span
      >
    </div>
    <p v-if="state.check.blocked && !compact" class="leading-5 text-muted">
      انباردار باید سند خروج را برای همین طبقه، واحد و فعالیت تا تاریخ گزارش ثبت کند. تا آن زمان فقط ذخیره
      پیش‌نویس ممکن است.
    </p>
  </div>
</template>
