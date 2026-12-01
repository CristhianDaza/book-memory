<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { LibraryBook } from '../../../types/books'
import type { ReadingSessionRecord } from '../../../types/reading'
import type { BookMemory } from '../../../types/memories'
import { toDate } from '../../../utils/memories'

const props = defineProps<{ book: LibraryBook; sessions: ReadingSessionRecord[]; memories: BookMemory[] }>()
const { t } = useI18n()
const summary = computed(() => {
  const dates = new Set<string>()
  let seconds = 0
  for (const session of props.sessions) {
    const date = toDate(session.startedAt)
    if (date) dates.add(`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`)
    seconds += Number.isFinite(session.durationSeconds) ? Math.max(0, session.durationSeconds ?? 0) : 0
  }
  const minutes = Math.floor(seconds / 60)
  return { days: dates.size, hours: Math.floor(minutes / 60), minutes: minutes % 60 }
})
</script>

<template>
  <section class="bm-subtle-panel">
    <h2 class="bm-section-title">{{ t('extras.recapTitle') }}</h2>
    <p class="bm-muted mt-2 text-sm">{{ t('extras.recapStats', { sessions: sessions.length, days: summary.days, hours: summary.hours, minutes: summary.minutes }) }}</p>
    <p class="bm-muted mt-1 text-sm">{{ t('extras.recapRating', { rating: book.rating ?? '—' }) }}</p>
    <p class="bm-muted mt-1 text-sm">{{ t('extras.recapMemories', { count: memories.length }) }}</p>
    <ul v-if="memories.length" class="bm-muted mt-2 space-y-1 text-xs">
      <li v-for="memory in memories.slice(0, 3)" :key="memory.id" class="line-clamp-2">{{ memory.content }}</li>
    </ul>
    <p v-if="book.note" class="mt-2 whitespace-pre-line text-sm">{{ book.note }}</p>
    <p v-else class="bm-muted mt-2 text-xs">{{ t('extras.recapReflectionHint') }}</p>
  </section>
</template>
