<script setup lang="ts">
import { useMediaSrc } from '../../composables/useMediaSrc'

const props = defineProps<{ src: string; alt: string }>()
const image = useMediaSrc(() => props.src)
</script>

<template>
  <img :src="image" :alt="alt" />
</template>
