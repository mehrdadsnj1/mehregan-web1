import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useDomain } from '../services'
export const useProject = defineStore('project', () => {
  const { data: projects } = useDomain('projects')
  const key = 'mehregan.activeProject'
  const selected = ref(globalThis.sessionStorage?.getItem(key) ?? '')
  watch(selected, (id) => globalThis.sessionStorage?.setItem(key, id), { flush: 'sync' })
  let beforeSwitch: (() => boolean) | undefined
  function guardSwitch(guard?: () => boolean) {
    beforeSwitch = guard
  }
  function canSwitch() {
    return beforeSwitch?.() ?? true
  }
  function select(id: string) {
    if (!canSwitch()) return false
    selected.value = id
    return true
  }
  const active = computed(() => projects.value?.find((p) => p.id === selected.value) ?? projects.value?.[0])
  const activity = ref(new Map<string, string>())
  return { projects, selected, active, activity, guardSwitch, canSwitch, select }
})
