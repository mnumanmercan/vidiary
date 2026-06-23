<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
const router = useRouter();

function logout(): void {
  auth.logout();
  void router.push({ name: 'login' });
}
</script>

<template>
  <main
    class="min-h-screen flex flex-col items-center justify-center bg-stone-50 text-stone-800 px-6"
  >
    <div class="max-w-md text-center space-y-6">
      <div class="space-y-2">
        <p class="text-sm text-stone-400">Merhaba{{ auth.user ? `, ${auth.user.name}` : '' }} 👋</p>
        <h1 class="text-3xl font-semibold tracking-tight">Vidieary</h1>
        <p class="text-stone-500">Günde bir an. Olduğun gibi.</p>
      </div>
      <RouterLink
        to="/record"
        class="inline-flex items-center justify-center rounded-full bg-rose-500 px-7 py-3 text-sm font-medium text-white shadow-md transition hover:bg-rose-600 active:scale-95"
      >
        Bugünün günlüğünü çek
      </RouterLink>
      <div>
        <button
          type="button"
          class="text-xs text-stone-400 underline underline-offset-2 transition hover:text-stone-600"
          @click="logout"
        >
          Çıkış yap
        </button>
      </div>
    </div>
  </main>
</template>
