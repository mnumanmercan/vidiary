<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { ApiException } from '../lib/api';

const auth = useAuthStore();
const router = useRouter();

const name = ref('');
const email = ref('');
const password = ref('');
const error = ref<string | null>(null);
const loading = ref(false);

async function submit(): Promise<void> {
  error.value = null;
  if (password.value.length < 8) {
    error.value = 'Şifre en az 8 karakter olmalı.';
    return;
  }
  loading.value = true;
  try {
    await auth.register({
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
    });
    await router.push('/');
  } catch (e) {
    error.value =
      e instanceof ApiException ? e.message : 'Kayıt yapılamadı. Bağlantını kontrol et.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-stone-50 px-6 text-stone-800">
    <div class="w-full max-w-sm">
      <div class="mb-8 text-center">
        <h1 class="text-2xl font-semibold tracking-tight">Vidieary'e başla</h1>
        <p class="mt-1 text-sm text-stone-500">Günde bir an biriktirmeye bugün başla.</p>
      </div>

      <form class="space-y-4" @submit.prevent="submit">
        <div>
          <label class="mb-1 block text-sm font-medium text-stone-600" for="name">İsim</label>
          <input
            id="name"
            v-model="name"
            type="text"
            required
            autocomplete="name"
            class="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
            placeholder="Adın"
          />
        </div>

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
            autocomplete="new-password"
            class="w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
            placeholder="En az 8 karakter"
          />
        </div>

        <p v-if="error" class="text-sm text-rose-600">{{ error }}</p>

        <button
          type="submit"
          :disabled="loading"
          class="w-full rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-rose-600 disabled:opacity-60"
        >
          {{ loading ? 'Hesap oluşturuluyor…' : 'Kayıt ol' }}
        </button>
      </form>

      <p class="mt-6 text-center text-sm text-stone-500">
        Zaten hesabın var mı?
        <RouterLink class="font-medium text-rose-600 hover:underline" :to="{ name: 'login' }">
          Giriş yap
        </RouterLink>
      </p>
    </div>
  </main>
</template>
