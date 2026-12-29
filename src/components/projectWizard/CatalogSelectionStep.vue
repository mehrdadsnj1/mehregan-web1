<script setup lang="ts">
import {computed,ref} from 'vue'
import {useQuery} from '@tanstack/vue-query'
import { LockKeyhole, X } from 'lucide-vue-next'
import { catalog } from '../../services/adapters'
import { deselect, newSelection } from '../../engines/catalogWizard'
import { durationLabels, flattenTree } from '../../engines/catalogTree'
import type { CatalogTreeNode, CatalogWorkspace } from '../../types/catalog'
import { fa, searchKey } from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import StatusBadge from '../ui/StatusBadge.vue'
import CatalogTree from '../catalog/CatalogTree.vue'
import CatalogRateDrawer from './CatalogRateDrawer.vue'

const props=defineProps<{draft:CatalogWorkspace;editable:boolean}>()
const version=props.draft.catalogReleaseVersion
const tree=useQuery({queryKey:['catalog','tree',version],queryFn:()=>catalog.tree(version),staleTime:Infinity})
const nodes=computed(()=>new Map(flattenTree(tree.data.value??[]).map(n=>[n.code,n])))
const checked=computed(()=>props.draft.selections.map(s=>s.wbsCode))
const search=ref(''), active=ref(''), editing=ref('')
const rows=computed(()=>props.draft.selections.filter(s=>searchKey(s.wbsCode+s.title).includes(searchKey(search.value))))
const selection=computed(()=>props.draft.selections.find(s=>s.wbsCode===editing.value))
const node=computed(()=>nodes.value.get(editing.value))
const source={base:'نرخ پایه',candidate:'کاندید V17',custom:'نرخ اختصاصی'}

function toggle(codes:string[],add:boolean){
  if(!props.editable)return
  const d=props.draft
  if(add) {
    const current=new Set(checked.value)
    for(const code of codes) {
      const row=nodes.value.get(code)
      if(!current.has(code) && row?.schedulable)d.selections.push(newSelection(row))
    }
    search.value=''
  } else {
    const removed=new Set(codes)
    const hasAmounts=[d,...d.archetypes,...d.archetypes.flatMap(t=>t.spaces)].some(t=>t.boq.some(l=>removed.has(l.wbsCode)))
    if(hasAmounts && !window.confirm('ردیف‌های متره و تیپ‌های مرتبط با این فعالیت‌ها نیز حذف می‌شوند. ادامه می‌دهید؟'))return
    deselect(d,removed)
  }
}
function select(n:CatalogTreeNode){
  active.value=n.code
  if(checked.value.includes(n.code))search.value=n.code
}
</script>
<template>
  <div class="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <CatalogTree v-if="tree.data.value" :nodes="tree.data.value" :active="active" :checked="checked" :disabled="!editable" @toggle="toggle" @select="select"/>
    <div v-else-if="tree.error.value" role="alert">{{tree.error.value.message}} <BaseButton @click="tree.refetch()">تلاش دوباره</BaseButton></div>
    <p v-else role="status">در حال بارگیری فعالیت‌ها…</p>
    <BaseCard class="min-w-0">
      <template #header>
        <span class="flex items-center gap-2"><LockKeyhole :size="17" class="text-primary"/>قفل راندمان پروژه</span>
        <StatusBadge>{{fa(checked.length)}} فعالیت</StatusBadge>
      </template>
      <p v-if="!checked.length" class="text-sm leading-7 text-muted">فعالیت یا گروه را از درخت انتخاب کنید. نرخ پایه برای اقلام نرخ‌محور در پروژه قفل می‌شود و می‌توانید آن را تغییر دهید.</p>
      <template v-else>
        <input v-model="search" type="search" class="mb-2 w-full rounded-md border p-2" aria-label="فیلتر انتخاب‌ها" placeholder="جستجو در انتخاب‌ها"/>
        <div class="max-h-[55dvh] divide-y overflow-auto">
          <div v-for="s in rows" :key="s.wbsCode" class="grid gap-2 py-3">
            <div class="flex items-center gap-2">
              <bdi dir="ltr" class="text-xs text-muted">{{fa(s.wbsCode)}}</bdi>
              <span class="min-w-0 flex-1 font-medium">{{s.title}}</span>
              <button v-if="editable" type="button" class="p-1 text-muted hover:text-danger" :aria-label="'حذف '+s.title" @click="toggle([s.wbsCode],false)"><X :size="16"/></button>
            </div>
            <div v-if="s.durationMode==='rate_based'" class="flex flex-wrap items-center gap-2">
              <StatusBadge :variant="s.rateSource==='base'?'neutral':'gold'">{{source[s.rateSource]}}</StatusBadge>
              <strong class="text-primary">{{fa(s.dailyRate??'—')}} {{s.unit}} در روز</strong>
              <BaseButton v-if="editable" variant="outline" class="ms-auto !py-1 !text-xs" :data-testid="'rate-'+s.wbsCode" :disabled="!nodes.has(s.wbsCode)" @click="editing=s.wbsCode">تغییر نرخ</BaseButton>
              <small v-if="s.selectedEvidenceCode" dir="ltr" class="text-muted">{{s.selectedEvidenceCode}}</small>
            </div>
            <div v-else><StatusBadge variant="gold">{{durationLabels[s.durationMode]}} {{s.durationMode==='milestone'?'· ۰ روز':''}}</StatusBadge></div>
          </div>
        </div>
      </template>
    </BaseCard>
    <CatalogRateDrawer v-if="node && selection" :node="node" :selection="selection" :version="version" @close="editing=''"/>
  </div>
</template>
