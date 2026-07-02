<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { api } from '../lib/api';
import type { StreakResponse } from '../lib/apiTypes';
import { todayLocalDate } from '../lib/date';

const auth = useAuthStore();
const router = useRouter();

const MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const today = todayLocalDate();
const now = new Date();
const year = ref(now.getFullYear());
const month = ref(now.getMonth()); // 0-based

const streak = ref<StreakResponse | null>(null);
const entriesByDate = ref<Map<string, string>>(new Map());
const loading = ref(true);

function token(): string {
  return auth.token ?? '';
}
function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

interface Cell {
  key: string;
  date: string | null;
  day: number | null;
  hasEntry: boolean;
  isToday: boolean;
}

const cells = computed<Cell[]>(() => {
  const y = year.value;
  const m = month.value;
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // 0=Pzt
  const out: Cell[] = [];
  for (let i = 0; i < firstWeekday; i += 1) {
    out.push({ key: `b${i}`, date: null, day: null, hasEntry: false, isToday: false });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const date = `${y}-${pad2(m + 1)}-${pad2(d)}`;
    out.push({
      key: date,
      date,
      day: d,
      hasEntry: entriesByDate.value.has(date),
      isToday: date === today,
    });
  }
  return out;
});

const monthLabel = computed(() => `${MONTHS[month.value]} ${year.value}`);
const todayId = computed(() => entriesByDate.value.get(today) ?? null);

function prevMonth(): void {
  if (month.value === 0) {
    month.value = 11;
    year.value -= 1;
  } else {
    month.value -= 1;
  }
}
function nextMonth(): void {
  if (month.value === 11) {
    month.value = 0;
    year.value += 1;
  } else {
    month.value += 1;
  }
}

function openDay(cell: Cell): void {
  const id = cell.date ? entriesByDate.value.get(cell.date) : undefined;
  if (id) void router.push({ name: 'entry', params: { id } });
}

function goToday(): void {
  if (todayId.value) void router.push({ name: 'entry', params: { id: todayId.value } });
  else void router.push({ name: 'record' });
}

function logout(): void {
  auth.logout();
  void router.push({ name: 'login' });
}

onMounted(async () => {
  loading.value = true;
  try {
    const [s, e] = await Promise.all([api.stats(token(), today), api.entries(token())]);
    streak.value = s;
    entriesByDate.value = new Map(e.entries.map((x) => [x.date, x.id]));
  } catch {
    /* sessizce geç; kullanıcı yine de kayıt yapabilir */
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <main class="min-h-screen bg-stone-50 text-stone-800 flex flex-col items-center px-5 py-8">
    <div class="w-full max-w-md">
      <header class="mb-6 flex items-center justify-between">
        <div>
          <p class="text-sm text-stone-400">Merhaba{{ auth.user ? `, ${auth.user.name}` : '' }} 👋</p>
          <h1 class="text-2xl font-semibold tracking-tight">Vidieary</h1>
        </div>
        <button
          type="button"
          class="text-xs text-stone-400 underline underline-offset-2 transition hover:text-stone-600"
          @click="logout"
        >
          Çıkış
        </button>
      </header>

      <!-- Streak -->
      <div class="mb-5 flex items-center gap-4 rounded-2xl border border-stone-200 bg-white p-4">
        <div class="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-2xl">🔥</div>
        <div class="flex-1">
          <p class="text-lg font-semibold leading-tight">
            {{ streak ? streak.currentStreak : 0 }} günlük seri
          </p>
          <p class="text-xs text-stone-400">Toplam {{ streak ? streak.totalEntries : 0 }} günlük</p>
        </div>
      </div>

      <!-- Bugünün CTA'sı -->
      <button
        type="button"
        class="mb-6 w-full rounded-full bg-rose-500 px-6 py-3 text-sm font-medium text-white shadow-md transition hover:bg-rose-600 active:scale-[0.99]"
        @click="goToday"
      >
        {{ todayId ? 'Bugünün günlüğünü gör' : 'Bugünün günlüğünü çek' }}
      </button>

      <!-- Takvim -->
      <div class="rounded-2xl border border-stone-200 bg-white p-4">
        <div class="mb-3 flex items-center justify-between">
          <button type="button" class="rounded-full p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-600" aria-label="Önceki ay" @click="prevMonth">
            <svg viewBox="0 0 24 24" class="h-5 w-5 fill-current"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4-4.6-4.6z" /></svg>
          </button>
          <span class="text-sm font-medium">{{ monthLabel }}</span>
          <button type="button" class="rounded-full p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-600" aria-label="Sonraki ay" @click="nextMonth">
            <svg viewBox="0 0 24 24" class="h-5 w-5 fill-current"><path d="m8.6 7.4 1.4-1.4 6 6-6 6-1.4-1.4 4.6-4.6z" /></svg>
          </button>
        </div>

        <div class="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-stone-400">
          <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
        </div>

        <div class="grid grid-cols-7 gap-1">
          <template v-for="cell in cells" :key="cell.key">
            <div v-if="cell.day === null"></div>
            <button
              v-else
              type="button"
              :disabled="!cell.hasEntry"
              class="flex aspect-square items-center justify-center rounded-lg text-sm transition"
              :class="[
                cell.hasEntry
                  ? 'bg-rose-500 font-medium text-white hover:bg-rose-600 cursor-pointer'
                  : 'text-stone-400',
                cell.isToday && !cell.hasEntry ? 'ring-1 ring-rose-300' : '',
                cell.isToday && cell.hasEntry ? 'ring-2 ring-rose-300 ring-offset-1' : '',
              ]"
              @click="openDay(cell)"
            >
              {{ cell.day }}
            </button>
          </template>
        </div>
      </div>

      <p v-if="loading" class="mt-4 text-center text-xs text-stone-400">Yükleniyor…</p>
    </div>
  </main>
</template>
