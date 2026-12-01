<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBooksStore } from '../../../stores/books'
import { useSessionsStore } from '../../../stores/sessions'
import { useReadingPlanHistoryStore } from '../../../stores/readingPlanHistory'
import type { LibraryBook } from '../../../types/books'
import { toDate } from '../../../utils/memories'
import { isUnusualSession } from '../../../utils/readingInsights'

const props = defineProps<{ book: LibraryBook }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const books = useBooksStore()
const sessions = useSessionsStore()
const history = useReadingPlanHistoryStore()
const open = ref(false)
const date = ref('')
const start = ref('')
const end = ref('')
const minutes = ref('')
const saving = ref(false)
const feedback = ref('')
const unusualConfirmed = ref(false)
watch([date, start, end, minutes], () => { unusualConfirmed.value = false })

async function save() {
  feedback.value = ''
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    feedback.value = t('extras.manualOnlineRequired')
    return
  }
  const startedAt = new Date(`${date.value}T00:00:00`)
  const startPage = Number(start.value)
  const endPage = Number(end.value)
  const durationMinutes = Number(minutes.value)
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  if (!date.value || Number.isNaN(startedAt.getTime()) || startedAt > today ||
    !String(start.value).trim() || !String(end.value).trim() || !String(minutes.value).trim() ||
    !Number.isInteger(startPage) || !Number.isInteger(endPage) || !Number.isInteger(durationMinutes) ||
    startPage < 0 || endPage < startPage || durationMinutes < 0 ||
    (props.book.totalPages !== null && endPage > props.book.totalPages)) {
    feedback.value = t('extras.manualInvalid')
    return
  }
  if (!unusualConfirmed.value && isUnusualSession({
    id: '__manual__', bookId: props.book.id, pagesRead: endPage - startPage, durationSeconds: durationMinutes * 60,
  }, sessions.allSessions)) {
    unusualConfirmed.value = true
    feedback.value = t('reading.unusualConfirmHint')
    return
  }
  const latest = sessions.getSessionsForBook(props.book.id).map((session) => toDate(session.startedAt)).filter((value): value is Date => value !== null)
    .reduce((max, value) => Math.max(max, value.getTime()), 0)
  const nextDay = new Date(startedAt)
  nextDay.setDate(nextDay.getDate() + 1)
  const updateProgress = endPage > props.book.currentPage && latest < nextDay.getTime()
  const sameDay = startedAt.toDateString() === new Date().toDateString()
  saving.value = true
  try {
    await sessions.createSession({
      bookId: props.book.id,
      startedAt,
      endedAt: new Date(startedAt.getTime() + durationMinutes * 60000),
      durationSeconds: durationMinutes * 60,
      startPage,
      endPage,
      pagesRead: endPage - startPage,
    }, { trackStreak: sameDay })
  } catch {
    feedback.value = t('extras.manualSaveError')
    saving.value = false
    return
  }
  try {
    if (updateProgress) {
      await books.updateBookMetadata(props.book.id, {
        totalPages: props.book.totalPages,
        currentPage: endPage,
        status: props.book.totalPages !== null && endPage >= props.book.totalPages ? 'finished' : props.book.status,
      }, { trackStreak: false })
      if (books.errorKey) throw new Error('progress')
    }
    const updated = books.getLibraryBookById(props.book.id)
    if (updated) await history.syncBookDay(updated, sessions.allSessions, startedAt)
    feedback.value = t('extras.manualSaved')
  } catch {
    feedback.value = t('extras.manualSavedProgressError')
  } finally {
    saving.value = false
    open.value = false
    emit('saved')
  }
}
</script>

<template>
  <div class="bm-subtle-panel">
    <button type="button" class="bm-button" :aria-expanded="open" @click="open = !open">{{ t('extras.manualSession') }}</button>
    <p v-if="feedback" role="status" class="bm-muted mt-2 text-sm">{{ feedback }}</p>
    <form v-if="open" class="mt-3 grid gap-2" @submit.prevent="save">
      <p class="bm-muted text-xs">{{ t('extras.manualHint') }}</p>
      <div class="grid gap-2 sm:grid-cols-2">
        <label class="bm-label">{{ t('extras.date') }}<input v-model="date" type="date" required class="bm-input mt-1 text-sm"></label>
        <label class="bm-label">{{ t('reading.startPage') }}<input v-model="start" type="number" min="0" required class="bm-input mt-1 text-sm"></label>
        <label class="bm-label">{{ t('reading.endPage') }}<input v-model="end" type="number" min="0" required class="bm-input mt-1 text-sm"></label>
        <label class="bm-label">{{ t('extras.minutes') }}<input v-model="minutes" type="number" min="0" required class="bm-input mt-1 text-sm"></label>
      </div>
      <button type="submit" class="bm-button bm-button-primary" :disabled="saving">{{ t('extras.manualSave') }}</button>
    </form>
  </div>
</template>
