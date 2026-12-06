<template>
  <img class="lvwan-logo" :src="logoUrl" alt="LvWan" draggable="false" />
</template>

<script setup lang="ts">
import logoUrl from './lvwan-logo.png'
</script>

<style scoped>
.lvwan-logo {
  width: 1em;
  height: 1em;
  object-fit: contain;
  user-select: none;
}
</style>
