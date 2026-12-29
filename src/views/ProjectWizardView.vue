<script setup lang="ts">
import { ref, watch } from 'vue'
import { useProject } from '../stores/project'
import { useAuth } from '../stores/auth'
import CatalogWizard from '../components/projectWizard/CatalogWizard.vue'
import LegacyWizard from '../components/projectWizard/LegacyWizard.vue'

const project = useProject()
const auth = useAuth()
const creating = ref(false)
const created = ref('')
watch(() => project.active?.id, id => { creating.value = false; if(created.value!==id) created.value='' })

function changeMode(fresh:boolean) {
  if (!project.canSwitch()) return
  creating.value = fresh
  created.value = ''
}

function activate(id:string) {
  created.value=id
  project.selected=id
  creating.value=false
}
</script>

<template>
  <template v-if="auth.can('projects.read')">
    <CatalogWizard
      v-if="creating || !project.active || project.active.setupMode === 'catalog_v2'"
      :key="creating ? 'create' : 'active-'+project.active?.id"
      :project-id="creating ? '' : project.active?.id ?? ''"
      :initial-step="created && created === project.active?.id ? 2 : 1"
      @switch="changeMode" @created="activate"
    />
    <LegacyWizard v-else @create="changeMode(true)" />
  </template>
</template>
