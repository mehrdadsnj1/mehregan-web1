<script setup lang="ts">
import { ref } from 'vue'
import { Sheet } from 'lucide-vue-next'
import { useMasterWbs } from '../../composables/useMasterWbs'
import BaseButton from '../ui/BaseButton.vue'
import WbsExcelModal from '../wbs/WbsExcelModal.vue'

const workspace = useMasterWbs()
const open = ref(false)
</script>
<template>
  <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
    بانک پروژه‌های قدیمی
    <BaseButton variant="outline" :disabled="!workspace.ready.value" @click="open = true">
      <Sheet :size="16" />ورود / خروجی اکسل WBS
    </BaseButton>
    <WbsExcelModal v-if="open" v-model="open" :workspace="workspace" :dirty="false" />
  </div>
</template>
