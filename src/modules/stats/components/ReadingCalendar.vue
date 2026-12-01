<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSessionsStore } from '../../../stores/sessions'
import { useBooksStore } from '../../../stores/books'
import { toDate } from '../../../utils/memories'

const { t, locale } = useI18n()
const sessions = useSessionsStore()
const books = useBooksStore()
const month = ref(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
const selectedDay = ref<number | null>(null)
const label = computed(() => new Intl.DateTimeFormat(locale.value, { month: 'long', year: 'numeric' }).format(month.value))
const days = computed(() => {
  const year = month.value.getFullYear()
  const monthIndex = month.value.getMonth()
  const count = new Date(year, monthIndex + 1, 0).getDate()
  const padding = (new Date(year, monthIndex, 1).getDay() + 6) % 7
  return [...Array.from({ length: padding }, () => null), ...Array.from({ length: count }, (_, index) => index + 1)]
})
const sessionsByDay = computed(() => {
  const grouped = new Map<number, typeof sessions.allSessions>()
  sessions.allSessions.forEach((session) => {
    const date = toDate(session.startedAt)
    if (!date || date.getFullYear() !== month.value.getFullYear() || date.getMonth() !== month.value.getMonth()) return
    const day = date.getDate()
    grouped.set(day, [...(grouped.get(day) ?? []), session])
  })
  return grouped
})
const selectedSessions = computed(() => selectedDay.value === null ? [] : sessionsByDay.value.get(selectedDay.value) ?? [])
function changeMonth(offset: number) {
  month.value = new Date(month.value.getFullYear(), month.value.getMonth() + offset, 1)
  selectedDay.value = null
}
</script>

<template>
  <section class="bm-subtle-panel mt-4">
    <h2 class="bm-section-title">{{ t('extras.calendar') }}</h2>
    <div class="mt-3 flex items-center justify-between gap-2">
      <button type="button" class="bm-button" :aria-label="t('extras.previousMonth')" @click="changeMonth(-1)">‹</button>
      <p class="font-bold capitalize">{{ label }}</p>
      <button type="button" class="bm-button" :aria-label="t('extras.nextMonth')" @click="changeMonth(1)">›</button>
    </div>
    <div class="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
      <span v-for="day in 7" :key="`weekday-${day}`" class="bm-muted">{{ new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2026, 10, 29 + day)) }}</span>
      <template v-for="(day, index) in days" :key="index">
        <span v-if="day === null" />
        <button v-else type="button" class="rounded-lg border border-(--app-border) p-2" :class="sessionsByDay.has(day) ? 'bg-(--app-primary-soft) font-bold' : ''" :aria-pressed="selectedDay === day" @click="selectedDay = day">{{ day }}</button>
      </template>
    </div>
    <div v-if="selectedDay !== null" class="mt-3 text-sm">
      <p class="font-bold">{{ selectedDay }} · {{ label }}</p>
      <p v-if="!selectedSessions.length" class="bm-muted mt-1">{{ t('extras.noSessionsDay') }}</p>
      <ul v-else class="mt-2 space-y-1">
        <li v-for="session in selectedSessions" :key="session.id" class="bm-muted">{{ books.getLibraryBookById(session.bookId)?.title ?? t('memories.unknownBook') }} · {{ session.pagesRead ?? 0 }} {{ t('books.readingPagesUnit') }} · {{ Math.round((session.durationSeconds ?? 0) / 60) }} min</li>
      </ul>
    </div>
  </section>
</template>
