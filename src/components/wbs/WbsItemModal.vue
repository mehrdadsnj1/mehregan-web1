<script setup lang="ts">
import { uuid } from '../../utils/crypto'
import { ref, computed } from 'vue'
import BaseModal from '../ui/BaseModal.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import BaseInput from '../ui/BaseInput.vue'
import type { MasterWbs } from '../../composables/useMasterWbs'
import { disciplines, type WbsActivity, type WbsChapter } from '../../types/wbs'
import { saveWbsItem } from '../../services/adapters'
import { searchKey, latinDigits } from '../../utils/persian'
const props = defineProps<{
  workspace: MasterWbs
  mode: 'group' | 'activity'
  chapter?: WbsChapter | undefined
}>()
const emit = defineEmits<{ activity: [item: WbsActivity] }>()
const open = defineModel<boolean>({ required: true })
const { chapters, auth, library, persist, failure, busy } = props.workspace
const isGroup = props.mode === 'group'
const parent = ref(props.chapter?.id ?? chapters.value[0]?.id ?? '')
const name = ref(isGroup ? (props.chapter?.name ?? '') : '')
const discipline = ref(props.chapter?.discipline ?? disciplines[0])
const code = ref(isGroup ? (props.chapter?.code ?? '') : '')
const title = isGroup ? (props.chapter ? 'ویرایش فصل' : 'افزودن فصل جدید') : 'افزودن فعالیت جدید به بانک'
const parents = computed(() => chapters.value.map((c) => ({ value: c.id, label: c.name })))
const options = disciplines.map((value) => ({ value, label: value }))
async function submit() {
  const shared = { code: latinDigits(code.value.trim()), name: name.value.trim() }
  if (
    !shared.name ||
    !shared.code ||
    library.value.wbs.some(
      (i) => searchKey(i.code) === searchKey(shared.code) && (!isGroup || props.chapter?.id !== i.id),
    )
  ) {
    failure.value = 'عنوان و کد یکتا وارد کنید.'
    return
  }
  if (isGroup) {
    const item: WbsChapter = {
      ...shared,
      id: props.chapter?.id ?? uuid(),
      kind: 'group',
      parentId: null,
      discipline: discipline.value,
    }
    if (!(await persist(() => saveWbsItem(auth.actor, item), 'فصل ذخیره شد.'))) return
    props.workspace.search.value = ''
    props.workspace.filter.value = 'همه'
  } else {
    emit('activity', {
      ...shared,
      id: uuid(),
      kind: 'activity',
      parentId: parent.value,
      unit: 'مترمربع',
      specialty: '',
      spaceTypes: ['کل واحد'],
      prerequisites: [],
      productivity: { averageDailyRate: 1, minimumDailyRate: 1, baseCrew: [{ trade: '', count: 1 }] },
    })
  }
  open.value = false
}
</script>
<template>
  <BaseModal v-model="open" :title="title">
    <form class="grid gap-4" @submit.prevent="submit">
      <BaseSelect v-if="isGroup" v-model="discipline" label="رشته" :options="options" />
      <BaseSelect v-else v-model="parent" label="فصل" :options="parents" required />
      <BaseInput v-model="code" label="کد ساختار شکست" dir="ltr" required />
      <BaseInput v-model="name" label="عنوان" required />
      <p v-if="failure" role="alert" class="text-danger">{{ failure }}</p>
      <BaseButton type="submit" :disabled="busy">{{
        isGroup ? 'ذخیره فصل' : 'ادامه و تکمیل فعالیت'
      }}</BaseButton>
    </form>
  </BaseModal>
</template>
