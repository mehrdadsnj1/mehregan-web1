<template>
  <section class="rounded-lg border border-border bg-card">
    <header
      v-if="$slots.header || $slots.actions"
      class="flex items-center justify-between border-b p-4 font-bold"
    >
      <slot name="header" /><slot name="actions" />
    </header>
    <div class="p-5"><slot /></div>
  </section>
</template>
