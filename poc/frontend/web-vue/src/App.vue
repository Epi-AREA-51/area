<script setup lang="ts">
import { ref } from 'vue'

const email = ref('')
const user = ref('')
</script>

<template>
  <main>
    <h1>AREA</h1>
    <p v-if="user">Signed in as {{ user }}</p>
    <form v-else @submit.prevent="user = email">
      <label>
        Email <input v-model="email" name="email" type="email" />
      </label>
      <label>
        Password <input name="password" type="password" />
      </label>
      <button>Sign in</button>
    </form>
  </main>
</template>
