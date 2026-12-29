<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import { MapPin, Plus, Trash2 } from 'lucide-vue-next'
import type { CatalogWorkspace,LbsKind,LbsNode,LbsRelation } from '../../types/catalog'
import {expandNodes,kinds,kindsBelow,location,locationTree,reconcileLocations} from '../../engines/catalogLbs'
import {fa} from '../../utils/persian'
import BaseCard from '../ui/BaseCard.vue'
import BaseButton from '../ui/BaseButton.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseSelect from '../ui/BaseSelect.vue'
import CatalogArchetypes from './CatalogArchetypes.vue'

const props=defineProps<{draft:CatalogWorkspace;editable:boolean}>()
const d=computed(()=>props.draft)
const nodes=computed(()=>locationTree(expandNodes(d.value.lbsNodes,d.value.archetypes)))
const options=computed(()=>nodes.value.map(n=>({value:n.id,label:n.name})))
const parents=computed(()=>nodes.value.filter(n=>n.level<6))
const parentId=ref(''), kind=ref<LbsKind>('block'), name=ref('')
const parent=computed(()=>parents.value.find(n=>n.id===parentId.value))
const available=computed(()=>parent.value?kindsBelow(parent.value):[])
watch(parents,items=>{
  if(!items.some(n=>n.id===parentId.value)) parentId.value=items[0]?.id??''
},{immediate:true})
watch(available,items=>{if(items.length&&!items.includes(kind.value))kind.value=items[0]!})
const from=ref(''),to=ref(''),type=ref<LbsRelation['relationType']>('SERVES')
const links=[{value:'SERVES',label:'خدمت‌رسانی · SERVES'},{value:'ENCLOSES',label:'دربرگیری · ENCLOSES'},{value:'PREV_LEVEL',label:'سطح قبل · PREV_LEVEL'}]
const canLink=computed(()=>from.value && to.value && from.value!==to.value &&
  [from.value,to.value].every(id=>nodes.value.some(n=>n.id===id)) &&
  !d.value.lbsRelations.some(r=>r.fromNodeId===from.value&&r.toNodeId===to.value&&r.relationType===type.value))
function label(id:string){return nodes.value.find(n=>n.id===id)?.name}
function add(){
  if(!parent.value||!name.value.trim())return
  const order=Math.max(0,...d.value.lbsNodes.map(n=>n.sortOrder))+1
  d.value.lbsNodes.push(location(kind.value,name.value,parent.value,order))
  name.value=''
}
function remove(n:LbsNode){
  if(!window.confirm('این مکان، زیرمجموعه‌ها، پیوندها و ردیف‌های متره وابسته حذف شوند؟'))return
  d.value.lbsNodes=d.value.lbsNodes.filter(x=>x.id!==n.id)
  reconcileLocations(d.value)
}
function link(){
  if(canLink.value)d.value.lbsRelations.push({fromNodeId:from.value,toNodeId:to.value,relationType:type.value})
}
</script>
<template>
  <fieldset :disabled="!editable" class="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
    <BaseCard class="min-w-0">
      <template #header><span class="flex items-center gap-2"><MapPin :size="17" class="text-primary"/>ساختار مکان‌ها · LBS</span><small>{{fa(nodes.length)}} مکان</small></template>
      <p class="mb-4 text-xs leading-6 text-muted">سایت ← بلوک ← طبقه ← بخش ← فضا ← زون</p>
      <div v-if="editable" class="grid min-w-0 grid-cols-2 items-end gap-3">
        <BaseSelect v-model="parentId" label="مکان والد" data-testid="lbs-parent" :options="parents.map(n=>({value:n.id,label:n.name}))"/>
        <BaseSelect v-model="kind" label="نوع مکان" data-testid="lbs-kind" :options="available.map(k=>({value:k,label:kinds[k]}))"/>
        <BaseInput v-model="name" label="نام مکان" data-testid="lbs-name" maxlength="512" @keydown.enter.prevent="add"/>
        <BaseButton data-testid="lbs-add" :disabled="!name.trim()" @click="add"><Plus :size="16"/>افزودن مکان</BaseButton>
      </div>
      <div class="mt-4 max-h-[50dvh] divide-y overflow-auto">
        <div v-for="n in nodes" :key="n.id" class="flex flex-wrap items-center gap-2 py-2" :style="{paddingInlineStart:(n.level-1)*0.6+'rem'}">
          <span class="rounded bg-canvas p-1 text-xs text-muted">{{kinds[n.nodeKind]}}</span>
          <span v-if="n.generated" class="text-primary">{{n.name}} · از تیپ</span>
          <input v-else v-model="n.name" class="min-w-20 flex-1 rounded border border-transparent p-1 hover:border-border" :aria-label="'نام '+n.code"/>
          <select v-if="n.nodeKind==='section' && draft.archetypes.length" v-model="n.archetypeId" class="max-w-32 rounded border p-1" :aria-label="'تیپ '+n.name">
            <option :value="null">بدون تیپ</option>
            <option v-for="t in draft.archetypes" :key="t.id" :value="t.id">{{t.name}}</option>
          </select>
          <button v-if="editable && n.level>1&&!n.generated" type="button" class="p-1 text-danger" :aria-label="'حذف '+n.name" @click="remove(n)"><Trash2 :size="15"/></button>
        </div>
      </div>
    </BaseCard>
    <div class="grid min-w-0 grid-cols-1 gap-4">
      <CatalogArchetypes :draft="draft" :editable="editable"/>
      <BaseCard class="min-w-0">
        <template #header>پیوندهای مکانی</template>
        <div v-if="editable" class="grid grid-cols-2 items-end gap-3">
          <BaseSelect v-model="from" label="مبدأ" data-testid="link-from" :options="options"/>
          <BaseSelect v-model="to" label="مقصد" data-testid="link-to" :options="options"/>
          <BaseSelect v-model="type" label="نوع پیوند" data-testid="link-type" :options="links"/>
          <BaseButton data-testid="link-add" :disabled="!canLink" @click="link">افزودن پیوند</BaseButton>
        </div>
        <div v-for="(r,i) in draft.lbsRelations" :key="i" class="mt-3 flex flex-wrap items-center gap-2 rounded bg-canvas p-2">
          {{label(r.fromNodeId)}} <bdi dir="ltr" class="text-xs text-primary">{{r.relationType}}</bdi> ← {{label(r.toNodeId)}}
          <button class="ms-auto p-1 text-danger" aria-label="حذف پیوند" @click="draft.lbsRelations.splice(i,1)"><Trash2 :size="15"/></button>
        </div>
      </BaseCard>
    </div>
  </fieldset>
</template>
