<script setup lang="ts">
import BaseModal from './BaseModal.vue'
defineProps<{ title: string }>()
const open = defineModel<boolean>({ required: true })
</script>
<template>
  <BaseModal v-model="open" drawer :title="title"><slot /></BaseModal>
</template>
