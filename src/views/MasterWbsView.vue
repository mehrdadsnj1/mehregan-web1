<script setup lang="ts">
import { computed, ref, nextTick } from 'vue'
import { Plus, Sheet, Network } from 'lucide-vue-next'
import BaseCard from '../components/ui/BaseCard.vue'
import BaseModal from '../components/ui/BaseModal.vue'
import BaseButton from '../components/ui/BaseButton.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import StatusBadge from '../components/ui/StatusBadge.vue'
import ActivityInspector from '../components/wbs/ActivityInspector.vue'
import WbsTree from '../components/wbs/WbsTree.vue'
import WbsItemModal from '../components/wbs/WbsItemModal.vue'
import WbsExcelModal from '../components/wbs/WbsExcelModal.vue'
import { useMasterWbs } from '../composables/useMasterWbs'
import { useWbsEditor } from '../composables/useWbsEditor'
import type { WbsActivity, WbsChapter } from '../types/wbs'
import { fa } from '../utils/persian'

const workspace = useMasterWbs()
const { access, activities, chapters, ready, busy, failure } = workspace
const editor = useWbsEditor(workspace)
const { draft, selected, confirming, removing, dirty, guard, remove, discard } = editor
const excel = ref(false),
  adding = ref(false),
  mode = ref<'group' | 'activity'>('group'),
  chapter = ref<WbsChapter>()
const deleting = computed({
  get: () => !!removing.value,
  set: (v) => {
    if (!v) removing.value = undefined
  },
})
const inspector = ref<HTMLElement>()
function showDialog(kind: 'group' | 'activity', target?: WbsChapter) {
  guard(() => {
    failure.value = ''
    chapter.value = target
    mode.value = kind
    adding.value = true
  })
}
function showInspector() {
  if (window.matchMedia('(max-width: 1023px)').matches)
    void nextTick(() => inspector.value?.scrollIntoView({ block: 'start' }))
}
function newActivity(item: WbsActivity) {
  editor.load(item, true)
  workspace.search.value = ''
  workspace.filter.value = 'همه'
  showInspector()
}
function choose(item: WbsActivity) {
  editor.select(item)
  if (!confirming.value) showInspector()
}
</script>
<template>
  <div v-if="access.read && ready" class="mx-auto grid min-w-0 max-w-[1440px] grid-cols-1 gap-5 pb-20">
    <BaseCard class="rounded-xl">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <h2 class="text-base font-bold">بانک ساختار شکست مادر (Master WBS) و راندمان‌ها</h2>
          <StatusBadge variant="gold" class="rounded-full"
            >{{ fa(activities.length) }} فعالیت پایه</StatusBadge
          >
          <StatusBadge v-if="!access.update && !access.create && !access.delete">فقط مشاهده</StatusBadge>
        </div>
        <div class="flex flex-wrap gap-2">
          <BaseButton variant="outline" :disabled="busy" @click="excel = true"
            ><Sheet :size="16" />ورود / خروجی اکسل WBS</BaseButton
          >
          <BaseButton :disabled="!access.create || !chapters.length || busy" @click="showDialog('activity')"
            ><Plus :size="16" />افزودن فعالیت جدید به بانک</BaseButton
          >
        </div>
      </div>
    </BaseCard>
    <div class="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <WbsTree
        class="lg:sticky lg:top-24 lg:col-span-5"
        :workspace="workspace"
        :selected="selected"
        @select="choose"
        @add="(c) => showDialog(c ? 'activity' : 'group', c)"
        @edit="(c) => showDialog('group', c)"
        @remove="(c) => guard(() => (removing = c))"
      />
      <div ref="inspector" class="min-w-0 scroll-mt-24 lg:col-span-7">
        <ActivityInspector v-if="draft" :key="draft.item.id" :workspace="workspace" :editor="editor" />
        <BaseCard v-else
          ><EmptyState title="فعالیتی انتخاب نشده است"
            ><template #icon><Network :size="28" /></template>از فهرست فصل‌ها یک فعالیت اضافه
            کنید.</EmptyState
          ></BaseCard
        >
      </div>
    </div>
    <WbsItemModal
      v-if="adding"
      v-model="adding"
      :workspace="workspace"
      :mode="mode"
      :chapter="chapter"
      @activity="newActivity"
    />
    <WbsExcelModal v-if="excel" v-model="excel" :workspace="workspace" :dirty="dirty" />
    <BaseModal v-model="confirming" title="تغییرات ذخیره نشده">
      <p>تغییرات این فعالیت ذخیره نشده است. از تغییرات صرف‌نظر می‌کنید؟</p>
      <div class="mt-5 flex flex-wrap justify-end gap-2">
        <BaseButton variant="outline" @click="confirming = false">ادامه ویرایش</BaseButton>
        <BaseButton variant="danger" @click="discard">صرف‌نظر از تغییرات</BaseButton>
      </div>
    </BaseModal>
    <BaseModal v-model="deleting" title="تأیید حذف">
      <p>«{{ removing?.name }}» و روابط آن از بانک حذف شود؟</p>
      <p v-if="failure" role="alert" class="mt-3 text-danger">{{ failure }}</p>
      <div class="mt-5 flex justify-end gap-2">
        <BaseButton variant="outline" @click="deleting = false">انصراف</BaseButton>
        <BaseButton variant="danger" :disabled="busy" @click="remove">حذف از بانک</BaseButton>
      </div>
    </BaseModal>
  </div>
</template>
