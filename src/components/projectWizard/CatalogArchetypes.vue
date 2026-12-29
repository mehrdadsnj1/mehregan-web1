<script setup lang="ts">
import {computed,ref} from 'vue'
import { Plus, X } from 'lucide-vue-next'
import type { CatalogWorkspace } from '../../types/catalog'
import { uuid } from '../../utils/crypto'
import { fa, latinDigits } from '../../utils/persian'
import { reconcileLocations } from '../../engines/catalogLbs'
import BaseButton from '../ui/BaseButton.vue'
import BaseCard from '../ui/BaseCard.vue'
import BaseInput from '../ui/BaseInput.vue'
import BaseNumber from '../ui/BaseNumber.vue'
import BaseSelect from '../ui/BaseSelect.vue'

const props=defineProps<{draft:CatalogWorkspace;editable:boolean}>()
const selectedId=ref(props.draft.archetypes[0]?.id??'')
const current=computed(()=>props.draft.archetypes.find(t=>t.id===selectedId.value))
const space=ref(''),target=ref(''),code=ref('')
const group=computed(()=>current.value?.spaces.find(s=>s.id===target.value)??current.value)
const targets=computed(()=>[{value:'',label:'کل تیپ'},...(current.value?.spaces??[]).map(s=>({value:s.id,label:s.name}))])
const choices=computed(()=>props.draft.selections.filter(s=>!group.value?.boq.some(l=>l.wbsCode===s.wbsCode)).map(s=>({value:s.wbsCode,label:fa(s.wbsCode)+' · '+s.title})))
const selections=computed(()=>new Map(props.draft.selections.map(s=>[s.wbsCode,s])))
function create(){
  selectedId.value=uuid()
  target.value=''
  props.draft.archetypes.push({id:selectedId.value,name:'تیپ '+fa(props.draft.archetypes.length+1),spaces:[],boq:[]})
}
function addRoom(){
  const t=current.value
  if(!t||!space.value.trim())return
  const id=uuid()
  t.spaces.push({id,code:'room-'+(t.spaces.length+1),name:space.value.trim(),boq:[]})
  target.value=id
  space.value=''
}
function addAmount(){
  if(!choices.value.some(o=>o.value===code.value))return
  group.value?.boq.push({wbsCode:code.value,lotIndex:1,quantity:null,manualDurationDays:null,crews:1})
  code.value=''
}
function remove(){
  const t=current.value
  if(!t || !window.confirm('این مورد و فضاهای ساخته‌شده از آن حذف شوند؟'))return
  if(target.value)t.spaces=t.spaces.filter(s=>s.id!==target.value)
  else {
    props.draft.archetypes=props.draft.archetypes.filter(a=>a.id!==t.id)
    for(const n of props.draft.lbsNodes)if(n.archetypeId===t.id)n.archetypeId=null
    selectedId.value=props.draft.archetypes[0]?.id??''
  }
  target.value=''
  reconcileLocations(props.draft)
}
</script>
<template>
  <BaseCard class="min-w-0">
    <template #header>تیپ‌های تکراری</template>
    <template v-if="editable" #actions><BaseButton variant="outline" @click="create"><Plus :size="15"/>افزودن تیپ</BaseButton></template>
    <p class="text-xs leading-6 text-muted">تیپ را کنار نام هر بخش انتخاب کنید تا فضاها و متره آن در بخش تکرار شوند.</p>
    <div v-if="current" class="mt-3 grid min-w-0 grid-cols-1 gap-3">
      <div class="flex flex-wrap gap-2"><BaseButton v-for="t in draft.archetypes" :key="t.id" :variant="current.id===t.id?'primary':'ghost'" @click="selectedId=t.id;target=''">{{t.name||'بدون نام'}}</BaseButton></div>
      <BaseInput v-model="current.name" label="نام تیپ"/>
      <div class="grid grid-cols-2 items-end gap-2">
        <BaseInput v-model="space" label="نام فضای تکراری" @keydown.enter.prevent="addRoom"/>
        <BaseButton :disabled="!space.trim()" variant="outline" @click="addRoom">افزودن فضا</BaseButton>
        <BaseSelect v-model="target" label="محل متره تیپ" :options="targets"/>
        <BaseButton class="!text-danger" variant="ghost" @click="remove">{{target?'حذف فضا':'حذف تیپ'}}</BaseButton>
      </div>
      <div v-if="choices.length" class="flex items-end gap-2">
        <BaseSelect v-model="code" label="فعالیت تیپ" :options="choices" class="min-w-0"/>
        <BaseButton variant="outline" class="shrink-0" :disabled="!code" @click="addAmount">افزودن</BaseButton>
      </div>
      <div v-for="(line,i) in group?.boq" :key="line.wbsCode" class="grid grid-cols-[1fr_6rem_auto] items-center gap-2">
        <span>{{selections.get(line.wbsCode)?.title}}</span>
        <BaseInput v-if="selections.get(line.wbsCode)?.durationMode==='rate_based'" :model-value="line.quantity??''" label="متره تیپ" inputmode="decimal" @update:model-value="line.quantity=latinDigits(String($event))||null"/>
        <BaseNumber v-else-if="selections.get(line.wbsCode)?.durationMode==='manual_duration'" :model-value="line.manualDurationDays??undefined" integer label="مدت تیپ به روز" @update:model-value="line.manualDurationDays=$event"/>
        <span v-else>۰ روز</span>
        <button type="button" aria-label="حذف متره تیپ" @click="group?.boq.splice(i,1)"><X :size="16"/></button>
      </div>
    </div>
  </BaseCard>
</template>
