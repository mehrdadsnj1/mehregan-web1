<script setup lang="ts">
import { ref } from 'vue'
import { demoSwitcherEnabled } from '../../demoSwitcher'
import { ArrowLeft, ArrowRight, Building2, Check, Layers3, Plus, Trash2 } from 'lucide-vue-next'
import { useProjectWizard } from '../../composables/useProjectWizard'
import { useProject } from '../../stores/project'
import { fa } from '../../utils/persian'
import BaseButton from '../../components/ui/BaseButton.vue'
import StatusBadge from '../../components/ui/StatusBadge.vue'
import WizardStepper from './WizardStepper.vue'
import ProjectIdentityStep from './ProjectIdentityStep.vue'
import BoqStep from './BoqStep.vue'
import ExecutionStep from './ExecutionStep.vue'
import SchedulePreviewStep from './SchedulePreviewStep.vue'
import DeleteProjectModal from './DeleteProjectModal.vue'

const confirmDelete = ref(false)
const project = useProject()
defineEmits<{ create: [] }>()
const wizard = useProjectWizard()
const {
  auth,
  ready,
  retry,
  draft,
  step,
  create,
  editable,
  dirty,
  failure,
  preview,
  summary,
  busy,
  published,
  go,
  mode,
  publish,
} = wizard
</script>
<template>
  <div v-if="!ready" role="status" class="p-6 text-center text-sm text-muted">
    {{ failure || 'در حال بارگذاری پروژه…' }}
    <BaseButton v-if="failure" variant="outline" @click="retry">تلاش دوباره</BaseButton>
  </div>
  <div
    v-else-if="auth.can('projects.read')"
    class="mx-auto grid min-w-0 max-w-[1440px] grid-cols-1 gap-5 tabular-nums"
    :class="{ 'pb-16': demoSwitcherEnabled }"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex min-w-0 flex-wrap items-center gap-3">
        <h2 class="truncate text-lg font-bold">{{ create ? 'تعریف پروژه جدید' : draft.name }}</h2>
        <StatusBadge v-if="!editable && !busy" variant="neutral">فقط مشاهده</StatusBadge>
        <StatusBadge v-else-if="dirty" variant="gold">پیش‌نویس ذخیره‌نشده</StatusBadge>
      </div>
      <div class="flex flex-wrap items-center gap-1 rounded-lg border bg-card p-1">
        <BaseButton
          v-if="!create && draft.id && auth.role === 'systemAdmin'"
          variant="danger"
          :disabled="busy || (project.projects?.length ?? 0) <= 1"
          data-testid="delete-project-button"
          @click="confirmDelete = true"
        >
          <Trash2 :size="16" />حذف پروژه</BaseButton
        >
        <BaseButton
          :variant="create ? 'ghost' : 'primary'"
          :aria-pressed="!create"
          :disabled="busy"
          @click="mode(false)"
        >
          <Building2 :size="16" />{{
            auth.can('projects.update') ? 'ویرایش پروژه فعال' : 'پروژه فعال'
          }}</BaseButton
        >
        <BaseButton
          v-if="auth.can('projects.create')"
          :variant="create ? 'primary' : 'ghost'"
          :aria-pressed="create"
          :disabled="busy"
          @click="mode(true)"
        >
          پروژه با الگوی قدیمی</BaseButton
        >
        <BaseButton v-if="auth.can('projects.create')" :disabled="busy" @click="$emit('create')">
          <Plus :size="16" />تعریف پروژه جدید</BaseButton
        >
      </div>
    </div>
    <WizardStepper :step="step" :busy="busy" @go="go" />
    <ProjectIdentityStep v-if="step === 1" :key="draft.id" :wizard="wizard" />
    <BoqStep v-else-if="step === 2" :wizard="wizard" />
    <ExecutionStep v-else-if="step === 3" :wizard="wizard" />
    <SchedulePreviewStep v-else :wizard="wizard" />
    <footer
      class="sticky z-10 rounded-lg border bg-card p-3 shadow-[0_4px_16px_rgba(30,45,32,0.08)] md:p-4"
      :class="demoSwitcherEnabled ? 'bottom-16' : 'bottom-3'"
    >
      <p v-if="failure" role="alert" class="mb-3 text-sm text-danger">{{ failure }}</p>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
          <Layers3 :size="16" class="text-primary" />
          <span>{{ fa(summary.floors) }} طبقه</span> • <span>{{ fa(summary.units) }} واحد</span> •
          <span>{{ fa(summary.common) }} مشاعات</span>
          <strong v-if="step >= 3 && preview.plan" class="text-primary"
            >• {{ fa(preview.plan.durationDays) }} روز کاری</strong
          >
        </div>
        <div class="ms-auto flex items-center gap-2">
          <BaseButton v-if="step > 1" variant="ghost" :disabled="busy" @click="go(step - 1)"
            ><ArrowRight :size="16" />قبلی</BaseButton
          >
          <BaseButton v-if="step < 4" :disabled="busy" @click="go(step + 1)"
            >{{ step === 3 ? 'پیش‌نمایش برنامه' : 'مرحله بعد' }}<ArrowLeft :size="16"
          /></BaseButton>
          <BaseButton
            v-else-if="!published && (editable || busy)"
            :disabled="busy || !preview.plan"
            @click="publish"
          >
            <Check :size="16" />{{ create ? 'ثبت پروژه و زمان‌بندی' : 'ثبت تغییرات و زمان‌بندی' }}</BaseButton
          >
        </div>
      </div>
    </footer>
    <DeleteProjectModal
      v-if="!create && draft.id && auth.role === 'systemAdmin'"
      v-model="confirmDelete"
      :project-id="draft.id"
      :project-name="draft.name"
    />
  </div>
</template>
