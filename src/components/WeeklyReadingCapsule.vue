<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBooksStore } from '../stores/books'
import { useMemoriesStore } from '../stores/memories'
import { useSessionsStore } from '../stores/sessions'
import { toDate } from '../utils/memories'

const { t } = useI18n()
const books = useBooksStore()
const memories = useMemoriesStore()
const sessions = useSessionsStore()
const weekly = computed(() => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  const now = new Date()
  const entries = sessions.allSessions.filter((session) => {
    const date = toDate(session.startedAt)
    return date && date >= start && date <= now
  })
  const ids = new Set(entries.map((session) => session.bookId))
  return {
    count: entries.length,
    pages: entries.reduce((sum, entry) => sum + Math.max(0, entry.pagesRead ?? 0), 0),
    minutes: Math.floor(entries.reduce((sum, entry) => sum + Math.max(0, entry.durationSeconds ?? 0), 0) / 60),
    books: books.library.filter((book) => ids.has(book.id)).map((book) => book.title),
  }
})
onMounted(() => { void memories.ensureMemoriesLoaded() })
</script>

<template>
  <section class="bm-card">
    <h2 class="bm-section-title">{{ t('extras.weeklyCapsule') }}</h2>
    <p v-if="!weekly.count" class="bm-muted mt-2 text-sm">{{ t('extras.weeklyEmpty') }}</p>
    <template v-else>
      <p class="bm-muted mt-2 text-sm">{{ t('extras.weeklyNumbers', { pages: weekly.pages, minutes: weekly.minutes, sessions: weekly.count }) }}</p>
      <p class="bm-muted mt-1 text-sm">{{ t('extras.weeklyBooks', { books: weekly.books.join(', ') }) }}</p>
    </template>
    <RouterLink v-if="memories.dueMemories.length" class="bm-button mt-3 text-sm" :to="{ name: 'memories' }">{{ t('extras.weeklyReview', { count: memories.dueMemories.length }) }}</RouterLink>
    <p v-if="memories.dueMemories.length" class="bm-muted mt-2 text-xs">{{ t('extras.weeklyMemoryBook', { book: books.getLibraryBookById(memories.dueMemories[0]!.bookId)?.title ?? t('memories.unknownBook') }) }}</p>
  </section>
</template>
