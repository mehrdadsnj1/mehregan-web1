<script setup lang="ts">
import { ref } from 'vue'
import { ArrowLeft, ArrowRight, Building2, Check, Layers3, Plus, Save, Trash2 } from 'lucide-vue-next'
import { demoSwitcherEnabled } from '../../demoSwitcher'
import { useCatalogWizard } from '../../composables/useCatalogWizard'
import { fa } from '../../utils/persian'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import WizardStepper from './WizardStepper.vue'
import CatalogIdentityStep from './CatalogIdentityStep.vue'
import CatalogSelectionStep from './CatalogSelectionStep.vue'
import CatalogBoqStep from './CatalogBoqStep.vue'
import CatalogExecutionStep from './CatalogExecutionStep.vue'
import CatalogPreviewStep from './CatalogPreviewStep.vue'
import DeleteProjectModal from './DeleteProjectModal.vue'

const props = defineProps<{ projectId: string; initialStep: number }>()
const emit = defineEmits<{ switch: [fresh: boolean]; created: [id: string] }>()
const wizard = useCatalogWizard(props.projectId, props.initialStep, (id) => emit('created', id))
const {
  auth,
  project,
  step,
  busy,
  ready,
  failure,
  stale,
  editable,
  dirty,
  workspace,
  preview,
  summary,
  load,
  go,
  save,
  run,
  publish,
} = wizard

const confirmDelete = ref(false)
const steps = [
  'مشخصات پروژه، طبقات و تیپ واحدها',
  'فعالیت‌ها و قفل راندمان',
  'متره و برآورد هوشمند',
  'الگوی اجرا و تداوم اکیپ‌ها',
  'پیش‌نمایش و ثبت پروژه',
]
</script>

<template>
  <div
    class="mx-auto grid min-w-0 max-w-[1440px] grid-cols-1 gap-5 tabular-nums"
    :class="{ 'pb-16': demoSwitcherEnabled }"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-lg font-bold">{{ workspace?.name || 'تعریف پروژه جدید' }}</h2>
        <StatusBadge v-if="workspace">{{ workspace.catalogReleaseVersion }}</StatusBadge>
        <StatusBadge v-if="!editable">فقط مشاهده</StatusBadge>
        <StatusBadge v-else-if="dirty" variant="gold">پیش‌نویس ذخیره‌نشده</StatusBadge>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <BaseButton
          v-if="projectId && auth.role === 'systemAdmin'"
          variant="danger"
          :disabled="busy || (project.projects?.length ?? 0) <= 1"
          data-testid="delete-project-button"
          @click="confirmDelete = true"
        >
          <Trash2 :size="16" />حذف پروژه
        </BaseButton>
        <BaseButton
          v-if="projectId && auth.can('projects.create')"
          :disabled="busy"
          @click="emit('switch', true)"
        >
          <Plus :size="16" />تعریف پروژه جدید
        </BaseButton>
        <BaseButton
          v-if="!projectId && project.active"
          variant="outline"
          :disabled="busy"
          @click="emit('switch', false)"
        >
          <Building2 :size="16" />پروژه فعال
        </BaseButton>
      </div>
    </div>

    <div v-if="!ready" role="status" class="p-6 text-center text-muted">
      {{ failure || 'در حال بارگیری بانک…' }}
      <BaseButton v-if="failure" @click="load">تلاش دوباره</BaseButton>
    </div>

    <template v-else>
      <WizardStepper :steps="steps" :step="step" :busy="busy" @go="go" />

      <fieldset v-if="workspace" class="grid min-w-0 grid-cols-1 gap-4" :disabled="busy">
        <CatalogIdentityStep v-if="step === 1" :wizard="wizard" :is-existing="!!projectId" />
        <CatalogSelectionStep v-else-if="step === 2" :draft="workspace" :editable="editable" />
        <CatalogBoqStep v-else-if="step === 3" :wizard="wizard" />
        <CatalogExecutionStep v-else-if="step === 4" :wizard="wizard" />
        <CatalogPreviewStep v-else-if="step === 5 && preview" :preview="preview" :draft="workspace" />
      </fieldset>

      <footer
        class="sticky z-10 rounded-lg border bg-card p-3 shadow-md md:p-4"
        :class="demoSwitcherEnabled ? 'bottom-16' : 'bottom-3'"
      >
        <div v-if="failure" role="alert" class="mb-3 text-sm text-danger">
          {{ failure }}
          <BaseButton v-if="stale" variant="outline" @click="load">بارگیری آخرین نسخه</BaseButton>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div v-if="workspace" class="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Layers3 :size="15" class="text-primary" />
            <span>{{ fa(summary.floors) }} طبقه</span> •
            <span>{{ fa(summary.units) }} واحد</span> •
            <span>{{ fa(summary.common) }} مشاعات</span> •
            <span>{{ fa(summary.activities) }} فعالیت</span>
            <strong v-if="step === 5 && preview" class="text-primary">
              • {{ fa(preview.summary.totalDays) }} روز کاری
            </strong>
            <BaseButton
              v-if="projectId && editable && dirty"
              variant="ghost"
              :disabled="busy || stale"
              @click="run(() => save())"
            >
              <Save :size="15" />ذخیره پیش‌نویس
            </BaseButton>
          </div>
          <div class="ms-auto flex items-center gap-2">
            <BaseButton v-if="step > 1" variant="ghost" :disabled="busy" @click="go(step - 1)">
              <ArrowRight :size="16" />قبلی
            </BaseButton>
            <BaseButton
              v-if="step < 5"
              data-testid="catalog-next"
              :disabled="busy || stale"
              @click="go(step + 1)"
            >
              {{ step === 4 ? 'پیش‌نمایش برنامه' : 'مرحله بعد' }}<ArrowLeft :size="16" />
            </BaseButton>
            <BaseButton
              v-else-if="editable"
              data-testid="catalog-publish"
              :disabled="busy || stale || !preview?.tasks.length"
              @click="publish"
            >
              <Check :size="16" />ثبت و انتشار زمان‌بندی
            </BaseButton>
          </div>
        </div>
      </footer>
    </template>
    <DeleteProjectModal
      v-if="projectId && auth.role === 'systemAdmin'"
      v-model="confirmDelete"
      :project-id="projectId"
      :project-name="workspace?.name || ''"
    />
  </div>
</template>
