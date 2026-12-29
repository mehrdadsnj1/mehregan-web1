<script setup lang="ts">
import { computed,ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { catalog } from '../../services/adapters'
import { switchRate, candidateRate } from '../../engines/catalogWizard'
import type { CandidateRate, CatalogSelection, CatalogTreeNode } from '../../types/catalog'
import { fa } from '../../utils/persian'
import BaseDrawer from '../ui/BaseDrawer.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'

const props=defineProps<{selection:CatalogSelection; node:CatalogTreeNode; version:string}>()
const emit=defineEmits<{close:[]}>()
const {selection,node,version}=props
const custom=ref(selection.rateSource==='custom'?selection.dailyRate??'':'')
const failure=ref(''), open=ref(true)
const {data,error,isLoading,refetch}=useQuery({
  queryKey:['catalog','node',version,node.code],
  queryFn:()=>catalog.node(version,node.code),
  enabled:!selection.candidates.length && node.candidateCount>0, staleTime:Infinity,
})
const options=computed<CandidateRate[]>(()=>selection.candidates.length?selection.candidates:
  (data.value?.candidates??[]).flatMap(c=>c.wbsCode===node.code && c.output8h ? [{...c,output8h:c.output8h,dailyRate:candidateRate(c.output8h)}] : []))

function choose(value:CandidateRate|string|null){
  try{
    switchRate(selection,node,value)
    emit('close')
  }catch(e){failure.value=(e as Error).message}
}
</script>
<template>
  <BaseDrawer :model-value="open" title="انتخاب نرخ پروژه" @update:model-value="emit('close')">
    <div class="grid gap-4">
      <p class="font-bold"><bdi dir="ltr">{{fa(node.code)}}</bdi> · {{node.title}}</p>
      <p class="text-xs text-muted">نرخ قفل‌شده {{fa(selection.dailyRate??'—')}} {{selection.unit}} در روز</p>
      <BaseButton variant="outline" :aria-pressed="selection.rateSource==='base'" @click="choose(null)">نرخ پایه · {{fa(node.baseDailyRate??'—')}}</BaseButton>
      <h3 v-if="node.candidateCount" class="font-bold">نرخ‌های کاندید V17</h3>
      <p v-if="isLoading">در حال دریافت کاندیدها…</p>
      <p v-if="error" role="alert">{{error.message}} <BaseButton @click="refetch()">تلاش دوباره</BaseButton></p>
      <button v-for="c in options" :key="c.evidenceCode" type="button" class="grid gap-2 rounded-lg border p-3 text-start hover:bg-canvas aria-pressed:border-primary aria-pressed:bg-primary/5"
        :aria-pressed="selection.selectedEvidenceCode===c.evidenceCode" :data-testid="'candidate-'+c.evidenceCode" @click="choose(c)">
        <span dir="auto">{{c.methodTitle}}</span>
        <span class="flex flex-wrap justify-between gap-2 text-xs text-muted"><bdi dir="ltr">{{c.evidenceCode}}</bdi>خروجی ۸ ساعته {{fa(c.output8h)}}</span>
        <strong class="text-primary">اعمال نرخ {{fa(c.dailyRate)}} {{selection.unit}} در روز</strong>
      </button>
      <div class="grid gap-3 border-t pt-4">
        <BaseInput v-model="custom" label="نرخ اختصاصی پروژه" dir="ltr" inputmode="decimal"/>
        <p v-if="failure" role="alert" class="text-danger">{{failure}}</p>
        <BaseButton @click="choose(custom)">اعمال نرخ اختصاصی</BaseButton>
      </div>
    </div>
  </BaseDrawer>
</template>
