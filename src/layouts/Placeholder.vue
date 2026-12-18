<script setup lang="ts">
import { useRoute } from 'vue-router'
import { pages } from '../router/pages'
import BaseCard from '../components/ui/BaseCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
const route = useRoute()
</script>
<template>
  <BaseCard
    ><EmptyState :title="String(route.meta.title)"
      ><template #icon
        ><component
          :is="pages.find((p) => p.path === route.name)?.icon"
          class="rounded-xl bg-surface p-3 text-primary"
          :size="52"
          :stroke-width="1.5" /></template
      >این بخش در مرحله بعدی توسعه تکمیل می‌شود.</EmptyState
    ></BaseCard
  >
</template>
