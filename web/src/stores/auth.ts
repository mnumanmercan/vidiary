import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { api } from '../lib/api';
import type { LoginInput, RegisterInput, User } from '../lib/apiTypes';

/**
 * Auth durumu. Karar gereği token YALNIZCA bellekte tutulur (Pinia), localStorage'a
 * yazılmaz — XSS yüzeyini küçültür. Sayfa yenilenince yeniden giriş gerekir
 * (kısa ömürlü access + refresh akışı ileride eklenebilir).
 */
export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null);
  const user = ref<User | null>(null);
  const isAuthenticated = computed(() => token.value !== null);

  async function register(input: RegisterInput): Promise<void> {
    const res = await api.register(input);
    token.value = res.token;
    user.value = res.user;
  }

  async function login(input: LoginInput): Promise<void> {
    const res = await api.login(input);
    token.value = res.token;
    user.value = res.user;
  }

  async function fetchMe(): Promise<void> {
    if (!token.value) return;
    user.value = await api.me(token.value);
  }

  function logout(): void {
    token.value = null;
    user.value = null;
  }

  return { token, user, isAuthenticated, register, login, fetchMe, logout };
});
