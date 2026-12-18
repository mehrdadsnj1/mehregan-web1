<script setup lang="ts">
import { reactive, watch } from 'vue'
import { ChevronDown, ChevronLeft, Folder, FolderOpen, Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import BaseCard from '../ui/BaseCard.vue'
import EmptyState from '../ui/EmptyState.vue'
import BaseButton from '../ui/BaseButton.vue'
import { disciplines, type WbsChapter, type WbsActivity } from '../../types/wbs'
import type { MasterWbs } from '../../composables/useMasterWbs'
import { fa } from '../../utils/persian'
const props = defineProps<{ workspace: MasterWbs; selected: string | undefined }>()
const { search, filter, tree, access, busy } = props.workspace
const emit = defineEmits<{
  select: [activity: WbsActivity]
  add: [chapter?: WbsChapter]
  edit: [chapter: WbsChapter]
  remove: [chapter: WbsChapter]
}>()
const collapsed = reactive(new Set<string>())
const filters = ['همه', ...disciplines] as const
function toggle(id: string) {
  if (collapsed.has(id)) collapsed.delete(id)
  else collapsed.add(id)
}
watch([search, filter], () => collapsed.clear())
watch(
  () => props.selected,
  (id) => {
    const selected = props.workspace.activities.value.find((item) => item.id === id)
    if (selected?.parentId) collapsed.delete(selected.parentId)
  },
)
</script>
<template>
  <BaseCard class="min-w-0 overflow-hidden rounded-xl">
    <div class="-m-5">
      <div class="space-y-3 border-b p-4">
        <label class="flex items-center gap-2 rounded-lg border bg-canvas px-3 py-2 text-muted">
          <Search :size="17" />
          <input
            v-model="search"
            type="search"
            aria-label="جستجوی فعالیت"
            placeholder="جستجوی فعالیت، کد WBS یا تخصص…"
            class="min-w-0 flex-1 text-[13px] text-ink"
          />
        </label>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="d in filters"
            :key="d"
            :aria-pressed="filter === d"
            class="rounded-md px-2 py-1 text-xs"
            :class="filter === d ? 'bg-primary text-white' : 'bg-canvas text-muted hover:bg-surface'"
            @click="filter = d"
          >
            {{ d }}
          </button>
        </div>
      </div>
      <div class="max-h-[50dvh] space-y-2 overflow-auto px-3 py-4 lg:max-h-[65dvh]">
        <EmptyState v-if="!tree.length" title="فصلی با این مشخصات پیدا نشد" />
        <div v-for="{ chapter, children } in tree" :key="chapter.id">
          <div class="flex items-center gap-1">
            <button
              class="flex min-w-0 flex-1 items-center gap-2 py-2 text-start font-bold"
              :aria-expanded="!collapsed.has(chapter.id)"
              @click="toggle(chapter.id)"
            >
              <component
                :is="collapsed.has(chapter.id) ? ChevronLeft : ChevronDown"
                :size="15"
                class="text-muted"
              />
              <component
                :is="collapsed.has(chapter.id) ? Folder : FolderOpen"
                :size="17"
                class="text-accent"
              />
              <bdi dir="ltr" class="text-xs font-normal text-muted">{{ fa(chapter.code) }}</bdi>
              <span class="wrap-anywhere">{{ chapter.name }}</span>
            </button>
            <span v-if="collapsed.has(chapter.id)" class="rounded bg-canvas px-1.5 text-xs text-muted"
              >{{ fa(children.length) }} فعالیت</span
            >
            <button
              v-if="access.update"
              :disabled="busy"
              class="p-1 text-muted hover:text-primary"
              :aria-label="'ویرایش فصل ' + chapter.name"
              @click="emit('edit', chapter)"
            >
              <Pencil :size="14" />
            </button>
            <button
              v-if="access.delete"
              :disabled="busy"
              class="p-1 text-muted hover:text-danger"
              :aria-label="'حذف فصل ' + chapter.name"
              @click="emit('remove', chapter)"
            >
              <Trash2 :size="14" />
            </button>
            <button
              v-if="access.create"
              :disabled="busy"
              class="rounded p-1 text-primary hover:bg-surface"
              :aria-label="'افزودن فعالیت به ' + chapter.name"
              @click="emit('add', chapter)"
            >
              <Plus :size="17" />
            </button>
          </div>
          <div v-if="!collapsed.has(chapter.id)" class="ms-2 space-y-1 border-s ps-2">
            <button
              v-for="item in children"
              :key="item.id"
              class="flex w-full flex-wrap items-center gap-2 rounded-lg border-s-2 px-2 py-2 text-start text-[13px]"
              :class="
                selected === item.id
                  ? 'border-primary bg-surface font-bold'
                  : 'border-transparent hover:bg-canvas'
              "
              :aria-pressed="selected === item.id"
              @click="emit('select', item)"
            >
              <bdi dir="ltr" class="text-xs text-muted">{{ fa(item.code) }}</bdi>
              <span class="min-w-16 flex-1 wrap-anywhere">{{ item.name }}</span>
              <span
                class="rounded-md px-2 py-1 text-xs tabular-nums"
                :class="selected === item.id ? 'bg-card text-primary' : 'bg-canvas text-muted'"
                >{{ fa(item.productivity.averageDailyRate) }} {{ item.unit }}/روز</span
              >
            </button>
            <p v-if="!children.length" class="p-2 text-xs text-muted">این فصل هنوز فعالیتی ندارد.</p>
          </div>
        </div>
      </div>
      <div class="border-t bg-canvas/60 p-2">
        <BaseButton
          variant="ghost"
          class="text-primary"
          :disabled="!access.create || busy"
          @click="emit('add')"
          ><Plus :size="16" />افزودن فصل جدید</BaseButton
        >
      </div>
    </div>
  </BaseCard>
</template>
