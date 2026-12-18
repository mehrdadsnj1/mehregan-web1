import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useDomain } from '../services'
export const useProject = defineStore('project', () => {
  const { data: projects } = useDomain('projects')
  const selected = ref('')
  const active = computed(() => projects.value?.find((p) => p.id === selected.value) ?? projects.value?.[0])
  const activity = ref(new Map<string, string>())
  return { projects, selected, active, activity }
})
