<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { ApiException } from '../lib/api';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const email = ref('');
const password = ref('');
const error = ref<string | null>(null);
const loading = ref(false);

function redirectTarget(): string {
  const r = route.query.redirect;
  return typeof r === 'string' ? r : '/';
}

async function submit(): Promise<void> {
  error.value = null;
  loading.value = true;
  try {
    await auth.login({ email: email.value.trim(), password: password.value });
    await router.push(redirectTarget());
  } catch (e) {
    error.value =
      e instanceof ApiException ? e.message : 'Giriş yapılamadı. Bağlantını kontrol et.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-stone-50 px-6 text-stone-800">
    <div class="w-full max-w-sm">
      <div class="mb-8 text-center">
        <h1 class="text-2xl font-semibold tracking-tight">Tekrar hoş geldin</h1>
        <p class="mt-1 text-sm text-stone-500">Bugünün anını yakalamak için giriş yap.</p>
      </div>

      <form class="space-y-4" @submit.prevent="submit">
        <div>
          <label class="mb-1 block text-sm font-medium text-stone-600" for="email">E-posta</label>
          <input
            id="email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            class="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
            placeholder="sen@ornek.com"
          />
        </div>

        <div>
          <label class="mb-1 block text-sm font-medium text-stone-600" for="password">Şifre</label>
          <input
            id="password"
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
            class="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
            placeholder="••••••••"
          />
        </div>

        <p v-if="error" class="text-sm text-rose-600">{{ error }}</p>

        <button
          type="submit"
          :disabled="loading"
          class="w-full rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-rose-600 disabled:opacity-60"
        >
          {{ loading ? 'Giriş yapılıyor…' : 'Giriş yap' }}
        </button>
      </form>

      <p class="mt-6 text-center text-sm text-stone-500">
        Hesabın yok mu?
        <RouterLink class="font-medium text-rose-600 hover:underline" :to="{ name: 'register' }">
          Kayıt ol
        </RouterLink>
      </p>
    </div>
  </main>
</template>
