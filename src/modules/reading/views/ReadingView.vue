<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import { BookOpen, Pause, Play, RotateCcw, TimerReset } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PromptModal from '../../../components/PromptModal.vue'
import StarRating from '../../../components/ui/StarRating.vue'
import QuickMemoryForm from '../../memories/components/QuickMemoryForm.vue'
import {
  enqueueOfflineFinishReadingSession,
  enqueueOfflineReadingPlanDayUpdate,
} from '../../../services/offlineQueueService'
import { useBookCompletionOverlay } from '../../../composables/useBookCompletionOverlay'
import { useAuthStore } from '../../../stores/auth'
import { useBooksStore } from '../../../stores/books'
import { useMemoriesStore } from '../../../stores/memories'
import { useNotificationsStore } from '../../../stores/notifications'
import { useReadingStore } from '../../../stores/reading'
import { useReadingPlanHistoryStore } from '../../../stores/readingPlanHistory'
import { useSessionsStore } from '../../../stores/sessions'
import { useStreakStore } from '../../../stores/streak'
import type { BookRating } from '../../../types/books'
import type { CreateBookMemoryInput } from '../../../types/memories'
import { buildReadingPlanDayRecord } from '../../../utils/readingPlan'
import { isUnusualSession } from '../../../utils/readingInsights'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const booksStore = useBooksStore()
const memoriesStore = useMemoriesStore()
const readingStore = useReadingStore()
const readingPlanHistoryStore = useReadingPlanHistoryStore()
const sessionsStore = useSessionsStore()
const notificationsStore = useNotificationsStore()
const streakStore = useStreakStore()

const { user } = storeToRefs(authStore)
const { library } = storeToRefs(booksStore)
const { selectedBookId, sessionBookId, startPage, elapsedSeconds, running, hasActiveSession, sessionStartedAt } =
  storeToRefs(readingStore)

const { showBookCompletion } = useBookCompletionOverlay()

const saving = ref(false)
const localError = ref<string | null>(null)
const showFinishModal = ref(false)
const finishEndPage = ref<string>('')
const unusualConfirmed = ref(false)
const bookSelectionLockedByRoute = ref(false)
const showMemoryForm = ref(false)
const showCompletionRatingModal = ref(false)
const completionRating = ref<BookRating | null>(null)
const completionRatingError = ref('')
const pendingCompletion = ref<{
  bookId: string
  title: string
  authors: string[]
  coverUrl: string | null
  totalPages: number | null
  currentPage: number
} | null>(null)

const routeBookId = computed(() => (typeof route.query.bookId === 'string' ? route.query.bookId : ''))
const selectedBook = computed(() => library.value.find((book) => book.id === selectedBookId.value) ?? null)
const activeSessionBook = computed(() =>
  sessionBookId.value ? library.value.find((book) => book.id === sessionBookId.value) ?? null : null,
)
const effectiveSessionBook = computed(() => activeSessionBook.value ?? selectedBook.value)

const availableBooksForReading = computed(() =>
  library.value.filter(
    (book) =>
      book.status === 'reading' &&
      (book.totalPages === null || book.currentPage < book.totalPages),
  ),
)

const isSelectedBookAvailable = computed(() => {
  if (!selectedBook.value) return false
  return availableBooksForReading.value.some((book) => book.id === selectedBook.value!.id)
})
const formattedElapsed = computed(() => {
  const total = elapsedSeconds.value
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
})

const startPageInput = computed(() => {
  if (!selectedBook.value) return ''
  return String(startPage.value)
})

const startPageBehindProgress = computed(() =>
  effectiveSessionBook.value !== null && startPage.value < effectiveSessionBook.value.currentPage,
)

const suggestedFinishEndPage = computed(() => {
  if (!effectiveSessionBook.value) return startPage.value
  return Math.max(startPage.value, effectiveSessionBook.value.currentPage)
})

const finishEndPageNumber = computed(() => {
  if (String(finishEndPage.value).trim() === '') return suggestedFinishEndPage.value
  const parsed = Number(finishEndPage.value)
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0
})

const finishEndPageWarning = computed(() => {
  if (!showFinishModal.value || String(finishEndPage.value).trim() === '') return ''
  if (finishEndPageNumber.value >= suggestedFinishEndPage.value) return ''
  return t('reading.warningEndBeforeCurrent', { page: suggestedFinishEndPage.value })
})
const unusualFinish = computed(() => isUnusualSession({
  id: '__current__',
  bookId: effectiveSessionBook.value?.id ?? '',
  pagesRead: Math.max(0, finishEndPageNumber.value - startPage.value),
  durationSeconds: elapsedSeconds.value,
}, sessionsStore.allSessions ?? []))
watch(finishEndPage, () => { unusualConfirmed.value = false })

const remainingPages = computed(() => {
  if (!effectiveSessionBook.value?.totalPages) return null
  return Math.max(0, effectiveSessionBook.value.totalPages - finishEndPageNumber.value)
})

const remainingPercent = computed(() => {
  if (!effectiveSessionBook.value?.totalPages) return null
  const total = effectiveSessionBook.value.totalPages
  if (total <= 0) return null
  const remaining = Math.max(0, total - finishEndPageNumber.value)
  return Math.max(0, Math.min(100, Math.round((remaining / total) * 100)))
})

const canStartReading = computed(() => {
  const book = selectedBook.value
  if (!book) return false
  if (book.status !== 'reading') return false
  return !(book.totalPages !== null && book.currentPage >= book.totalPages)
})

watch(selectedBook, (book) => {
  if (!book) return
  if (!hasActiveSession.value && startPage.value === 0) {
    readingStore.setStartPage(book.currentPage)
    readingStore.setEndPage(book.currentPage)
  }
})

async function loadContext() {
  await booksStore.ensureLibraryLoaded()
  bookSelectionLockedByRoute.value = routeBookId.value.length > 0

  if (hasActiveSession.value && sessionBookId.value) {
    readingStore.setSelectedBook(sessionBookId.value)
    return
  }

  if (routeBookId.value) {
    onSelectBook(routeBookId.value)
    return
  }

  if (selectedBookId.value) readingStore.setSelectedBook('')
  if (startPage.value !== 0) readingStore.setStartPage(0)
  readingStore.setEndPage(0)
}

function onSelectBook(bookId: string) {
  if (hasActiveSession.value) return
  readingStore.setSelectedBook(bookId)
  const selected = library.value.find((book) => book.id === bookId)
  if (!selected) {
    readingStore.setStartPage(0)
    readingStore.setEndPage(0)
    return
  }
  if (!hasActiveSession.value && selected) {
    readingStore.setStartPage(selected.currentPage)
    readingStore.setEndPage(selected.currentPage)
  }
}

function onOpenBookDetail(bookId: string) {
  void router.push({ name: 'book-detail', params: { id: bookId } }).catch(() => {})
}

async function onSaveMemory(payload: CreateBookMemoryInput) {
  await memoriesStore.addMemory(payload)
  if (memoriesStore.errorKey) {
    notificationsStore.error(t(memoriesStore.errorKey))
    return
  }
  notificationsStore.success(t('memories.saved'))
}

function onStart() {
  localError.value = null
  if (!selectedBook.value) {
    localError.value = t('reading.errorNoBook')
    notificationsStore.error(localError.value)
    return
  }
  readingStore.startTimer()
  notificationsStore.info(t('notifications.readingStarted'))
}

function onPause() {
  readingStore.pauseTimer()
  notificationsStore.info(t('notifications.readingPaused'))
}

function onReset() {
  readingStore.resetSession()
  if (selectedBook.value) {
    readingStore.setStartPage(selectedBook.value.currentPage)
    readingStore.setEndPage(selectedBook.value.currentPage)
  }
  notificationsStore.info(t('notifications.readingReset'))
}

function onOpenFinish() {
  localError.value = null
  if (!effectiveSessionBook.value || !user.value?.uid) {
    localError.value = t('reading.errorNoBook')
    notificationsStore.error(localError.value)
    return
  }
  if (!sessionStartedAt.value) {
    localError.value = t('reading.errorNoActive')
    notificationsStore.error(localError.value)
    return
  }
  finishEndPage.value = ''
  unusualConfirmed.value = false
  showFinishModal.value = true
}

function onCancelFinish() {
  showFinishModal.value = false
}

function openCompletionRating(book: {
  id: string
  title: string
  authors: string[]
  coverUrl?: string | null
  totalPages: number | null
  currentPage: number
}) {
  pendingCompletion.value = {
    bookId: book.id,
    title: book.title,
    authors: book.authors,
    coverUrl: book.coverUrl ?? null,
    totalPages: book.totalPages,
    currentPage: book.currentPage,
  }
  completionRating.value = null
  completionRatingError.value = ''
  showCompletionRatingModal.value = true
}

function showCompletionAndOpenBookDetail() {
  const completion = pendingCompletion.value
  if (!completion) return

  showBookCompletion({
    bookId: completion.bookId,
    title: completion.title,
    authors: completion.authors,
    coverUrl: completion.coverUrl,
  })
  showCompletionRatingModal.value = false
  pendingCompletion.value = null
  void router.push({ name: 'book-detail', params: { id: completion.bookId } }).catch(() => {})
}

function onCancelCompletionRating() {
  completionRatingError.value = ''
  showCompletionAndOpenBookDetail()
}

async function onConfirmCompletionRating() {
  const completion = pendingCompletion.value
  if (!completion) return
  if (completionRating.value === null) {
    completionRatingError.value = t('books.ratingRequired')
    return
  }

  saving.value = true
  try {
    await withTimeout(
      booksStore.updateBookMetadata(completion.bookId, {
        totalPages: completion.totalPages,
        currentPage: completion.currentPage,
        status: 'finished',
        rating: completionRating.value,
      }),
      5000,
      'network_timeout',
    )
    if (booksStore.errorKey) {
      notificationsStore.error(t(booksStore.errorKey))
      return
    }
    showCompletionAndOpenBookDetail()
  } catch (error) {
    localError.value = error instanceof Error ? error.message : t('reading.errorSaveSession')
    notificationsStore.error(localError.value)
  } finally {
    saving.value = false
  }
}

function createTransactionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(message))
    }, timeoutMs)

    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine
}

function isOfflineQueueCandidate(error: unknown): boolean {
  if (isNavigatorOffline()) return true
  if (!error || typeof error !== 'object') return false
  const candidate = error as { code?: string; message?: string }
  const code = (candidate.code ?? '').toLowerCase()
  const message = (candidate.message ?? '').toLowerCase()
  return (
    code.includes('unavailable') ||
    code.includes('network') ||
    code.includes('timeout') ||
    code.includes('deadline-exceeded') ||
    message.includes('network') ||
    message.includes('offline') ||
    message.includes('timeout')
  )
}

async function finishSessionQueuedOffline(
  uid: string,
  bookId: string,
  startedAtIso: string,
  endedAtIso: string,
  durationSeconds: number,
  start: number,
  end: number,
  totalPages: number | null,
) {
  const status = totalPages !== null && end >= totalPages ? ('finished' as const) : ('reading' as const)
  const bookTitle = effectiveSessionBook.value?.title
  const bookAuthors = effectiveSessionBook.value?.authors ?? []
  const bookCoverUrl = effectiveSessionBook.value?.coverUrl ?? null

  enqueueOfflineFinishReadingSession(uid, {
    transactionId: createTransactionId(),
    bookId,
    startedAt: startedAtIso,
    endedAt: endedAtIso,
    durationSeconds,
    startPage: start,
    endPage: end,
    pagesRead: Math.max(0, end - start),
    totalPages,
    currentPage: end,
    status,
  })
  if (effectiveSessionBook.value?.readingPlan) {
    const dayRecord = buildReadingPlanDayRecord(
      {
        ...effectiveSessionBook.value,
        currentPage: end,
        status,
      },
      [
        ...sessionsStore.allSessions,
        {
          id: `queued-${Date.now()}`,
          bookId,
          startedAt: new Date(startedAtIso),
          endedAt: new Date(endedAtIso),
          durationSeconds,
          startPage: start,
          endPage: end,
          pagesRead: Math.max(0, end - start),
        },
      ],
      new Date(endedAtIso),
    )
    if (dayRecord) {
      enqueueOfflineReadingPlanDayUpdate(uid, dayRecord)
    }
  }
  void streakStore.markTodayActivity('reading_session_finished')

  readingStore.resetSession()
  showFinishModal.value = false
  notificationsStore.success(t('notifications.readingSessionQueuedOffline'))

  await booksStore.updateBookMetadata(bookId, {
    totalPages,
    currentPage: end,
    status,
  })

  if (status === 'finished') {
    openCompletionRating({
      id: bookId,
      title: bookTitle ?? '',
      authors: bookAuthors,
      coverUrl: bookCoverUrl,
      totalPages,
      currentPage: end,
    })
    return
  }

  void router.push({ name: 'book-detail', params: { id: bookId } }).catch(() => {})
}

async function onConfirmFinish() {
  localError.value = null
  if (unusualFinish.value && !unusualConfirmed.value) {
    unusualConfirmed.value = true
    return
  }
  if (!effectiveSessionBook.value || !user.value?.uid) {
    localError.value = t('reading.errorNoBook')
    notificationsStore.error(localError.value)
    return
  }
  const uid = user.value.uid

  const start = Math.max(0, Math.floor(startPage.value))
  const end = finishEndPageNumber.value
  if (end < start && finishEndPageWarning.value) {
    notificationsStore.info(finishEndPageWarning.value)
  }
  if (!sessionStartedAt.value) {
    localError.value = t('reading.errorNoActive')
    notificationsStore.error(localError.value)
    return
  }
  const now = new Date()
  const startedAtIso = sessionStartedAt.value.toISOString()
  const endedAtIso = now.toISOString()
  const bookId = effectiveSessionBook.value.id
  const totalPages = effectiveSessionBook.value.totalPages
  const durationSeconds = elapsedSeconds.value

  saving.value = true
  try {
    readingStore.pauseTimer()
    if (isNavigatorOffline()) {
      await finishSessionQueuedOffline(uid, bookId, startedAtIso, endedAtIso, durationSeconds, start, end, totalPages)
      return
    }
    const pagesRead = Math.max(0, end - start)
    readingStore.setEndPage(end)
    await withTimeout(
      sessionsStore.createSession({
        bookId,
        startedAt: new Date(startedAtIso),
        endedAt: now,
        durationSeconds,
        startPage: start,
        endPage: end,
        pagesRead,
      }),
      8000,
      'network_timeout',
    )

    const status =
      totalPages !== null && end >= totalPages ? ('finished' as const) : ('reading' as const)

    const bookTitle = effectiveSessionBook.value?.title
    const bookAuthors = effectiveSessionBook.value?.authors ?? []
    const bookCoverUrl = effectiveSessionBook.value?.coverUrl ?? null

    await withTimeout(
      booksStore.updateBookMetadata(bookId, {
        totalPages,
        currentPage: end,
        status,
      }),
      5000,
      'network_timeout',
    )
    const updatedBook = booksStore.getLibraryBookById(bookId)
    if (updatedBook) {
      await readingPlanHistoryStore.syncBookDay(updatedBook, sessionsStore.allSessions, now)
    }

    readingStore.resetSession()
    showFinishModal.value = false
    notificationsStore.success(t('notifications.readingSessionSaved'))
    if (status === 'finished') {
      openCompletionRating({
        id: bookId,
        title: bookTitle ?? '',
        authors: bookAuthors,
        coverUrl: bookCoverUrl,
        totalPages,
        currentPage: end,
      })
      return
    }
    void router.push({ name: 'book-detail', params: { id: bookId } }).catch(() => {})
  } catch (error) {
    if (isOfflineQueueCandidate(error)) {
      await finishSessionQueuedOffline(uid, bookId, startedAtIso, endedAtIso, durationSeconds, start, end, totalPages)
      return
    }
    localError.value = error instanceof Error ? error.message : t('reading.errorSaveSession')
    notificationsStore.error(localError.value)
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await readingStore.hydrateFromCloud()
  await loadContext()
  try {
    await sessionsStore.ensureSessionsLoaded?.()
  } catch {
    // Absolute pace checks still work when historical sessions cannot be loaded.
  }
  await memoriesStore.ensureMemoriesLoaded()
})
</script>

<template>
  <section class="bm-panel">
    <p class="bm-eyebrow">{{ t('modules.readingLabel') }}</p>
    <h1 class="bm-title mt-2">{{ t('reading.title') }}</h1>
    <p class="bm-muted mt-2 text-sm">{{ t('reading.subtitle') }}</p>

    <div class="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div class="space-y-3">
        <label
          v-if="!bookSelectionLockedByRoute"
          class="bm-label"
        >
          {{ t('reading.selectBook') }}
          <select
            v-model="selectedBookId"
            class="bm-select mt-1 text-sm"
            :disabled="hasActiveSession"
            @change="onSelectBook(selectedBookId)"
          >
            <option
              disabled
              value=""
            >
              {{ t('reading.selectBookPlaceholder') }}
            </option>
            <option
              v-for="book in availableBooksForReading"
              :key="book.id"
              :value="book.id"
            >
              {{ book.title }}
            </option>
          </select>
          <span
            v-if="hasActiveSession && activeSessionBook"
            class="bm-soft mt-1 text-[11px]"
          >
            {{ t('reading.lockedBookHint', { title: activeSessionBook.title }) }}
          </span>
        </label>
        <Transition
          v-if="effectiveSessionBook && (bookSelectionLockedByRoute || isSelectedBookAvailable)"
          name="bm-soft-swap"
          mode="out-in"
        >
          <button
            :key="effectiveSessionBook.id"
            type="button"
            class="bm-subtle-panel bm-reading-book-card flex w-full cursor-pointer items-center gap-3 text-left transition hover:border-(--app-primary) hover:bg-(--app-surface-raised)"
            @click="onOpenBookDetail(effectiveSessionBook.id)"
          >
            <span class="h-24 w-16 flex-none overflow-hidden rounded-lg border border-(--app-border) bg-(--app-surface-raised)">
              <img
                v-if="effectiveSessionBook.coverUrl"
                :src="effectiveSessionBook.coverUrl"
                :alt="effectiveSessionBook.title"
                class="h-full w-full object-cover"
              >
              <span
                v-else
                class="grid h-full w-full place-items-center text-(--app-text-soft)"
                :aria-label="t('books.noCover')"
                role="img"
              >
                <BookOpen
                  :size="24"
                  aria-hidden="true"
                />
              </span>
            </span>

            <span class="min-w-0">
              <span class="block text-sm font-extrabold leading-tight text-(--app-text)">
                {{ effectiveSessionBook.title }}
              </span>
              <span class="mt-1 block truncate text-xs text-(--app-text-muted)">
                {{ effectiveSessionBook.authors.join(', ') || t('books.unknownAuthor') }}
              </span>
              <span class="mt-2 block text-[11px] font-bold text-(--app-text-soft)">
                {{ t('books.progress') }}: {{ effectiveSessionBook.currentPage }} /
                {{ effectiveSessionBook.totalPages ?? t('reading.unknownRemaining') }}
              </span>
            </span>
          </button>
        </Transition>

        <p
          v-else-if="!bookSelectionLockedByRoute"
          class="bm-soft mt-2 text-sm"
        >
          {{ t('reading.selectBook') }}
        </p>

        <label class="bm-label">
          {{ t('reading.startPage') }}
          <input
            :value="startPageInput"
            type="number"
            min="0"
            class="bm-input mt-1 text-sm"
            @input="readingStore.setStartPage(Number(($event.target as HTMLInputElement).value))"
          >
        </label>
        <p
          v-if="startPageBehindProgress"
          class="mt-2 rounded-lg border border-(--app-danger) bg-(--app-danger-soft) p-2 text-xs text-(--app-danger)"
          role="alert"
        >
          {{ t('reading.warningStartBeforeCurrent', { page: effectiveSessionBook?.currentPage }) }}
        </p>
      </div>

      <div
        class="bm-subtle-panel bm-reading-timer flex min-h-56 flex-col items-center justify-center text-center"
        :class="{ 'is-running': running }"
      >
        <TimerReset
          :size="28"
          class="text-(--app-primary-strong)"
          aria-hidden="true"
        />
        <p class="bm-eyebrow mt-3">{{ t('reading.timer') }}</p>
        <p class="mt-2 font-mono text-4xl font-black text-(--app-text)">{{ formattedElapsed }}</p>
      </div>
    </div>

    <p
      v-if="localError"
      class="mt-3 rounded-lg border border-(--app-danger) bg-(--app-danger-soft) p-2 text-xs text-(--app-danger)"
    >
      {{ localError }}
    </p>

    <div class="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
      <button
        v-if="!running && canStartReading"
        type="button"
        class="bm-button bm-button-primary bm-reading-action"
        @click="onStart"
      >
        <Play
          :size="17"
          aria-hidden="true"
        />
        {{ hasActiveSession ? t('reading.resume') : t('reading.start') }}
      </button>

      <button
        v-if="running"
        type="button"
        class="bm-button"
        @click="onPause"
      >
        <Pause
          :size="17"
          aria-hidden="true"
        />
        {{ t('reading.pause') }}
      </button>

      <button
        v-if="hasActiveSession && !saving"
        type="button"
        class="bm-button"
        @click="onReset"
      >
        <RotateCcw
          :size="17"
          aria-hidden="true"
        />
        {{ t('reading.reset') }}
      </button>

      <button
        v-if="hasActiveSession"
        type="button"
        class="bm-button bm-button-success bm-reading-action"
        :disabled="saving"
        @click="onOpenFinish"
      >
        {{ saving ? t('reading.savingSession') : t('reading.finish') }}
      </button>
    </div>

    <div
      v-if="effectiveSessionBook"
      class="mt-4 border-t border-(--app-border) pt-4"
    >
      <button
        type="button"
        class="bm-button"
        :aria-expanded="showMemoryForm"
        aria-controls="reading-memory-form"
        @click="showMemoryForm = !showMemoryForm"
      >
        {{ showMemoryForm ? t('reading.hideMemory') : t('reading.addMemory') }}
      </button>

      <div
        v-if="showMemoryForm"
        id="reading-memory-form"
        class="mt-3"
      >
        <QuickMemoryForm
          :book-id="effectiveSessionBook.id"
          :default-page="startPage"
          :saving="memoriesStore.saving"
          compact
          @save="onSaveMemory"
        />
      </div>
    </div>

    <Transition name="bm-modal">
      <div
        v-if="showCompletionRatingModal"
        class="bm-modal-backdrop z-50"
      >
        <section
          data-test="completion-rating-modal"
          class="bm-modal-sheet w-full max-w-lg p-5 sm:p-6"
        >
          <h2 class="bm-section-title">{{ t('books.ratingModalTitle') }}</h2>
          <p class="bm-muted mt-1 text-sm">{{ t('books.ratingModalSubtitle') }}</p>
          <div class="mt-4">
            <p class="bm-label">{{ t('books.ratingLabel') }}</p>
            <StarRating
              v-model="completionRating"
              class="mt-2"
            />
            <p
              v-if="completionRatingError"
              class="mt-2 text-xs text-(--app-danger)"
            >
              {{ completionRatingError }}
            </p>
          </div>
          <div class="mt-4 flex justify-end gap-2">
            <button
              type="button"
              class="bm-button"
              :disabled="saving"
              @click="onCancelCompletionRating"
            >
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="bm-button bm-button-primary"
              :disabled="saving"
              @click="onConfirmCompletionRating"
            >
              {{ saving ? t('books.savingMetadata') : t('books.saveRatingAction') }}
            </button>
          </div>
        </section>
      </div>
    </Transition>

    <PromptModal
      :open="showFinishModal"
      :title="t('reading.finishStepTitle')"
      :message="t('reading.finishStepSubtitle')"
      :confirm-label="saving ? t('reading.savingSession') : unusualConfirmed ? t('reading.confirmUnusual') : t('reading.confirmFinish')"
      :cancel-label="t('reading.cancelFinish')"
      :value="finishEndPage"
      :input-label="t('reading.endPage')"
      :input-placeholder="String(suggestedFinishEndPage)"
      input-type="number"
      input-min="0"
      :loading="saving"
      @cancel="onCancelFinish"
      @confirm="onConfirmFinish"
      @update:value="finishEndPage = $event"
    >
      <template #details>
        <div class="bm-subtle-panel mt-3 text-sm">
          <p v-if="unusualFinish" role="alert" class="mb-2 font-semibold text-(--app-warning)">
            {{ t(unusualConfirmed ? 'reading.unusualConfirmHint' : 'reading.unusualHint') }}
          </p>
          <p>
            {{ t('reading.remainingPages') }}:
            {{ remainingPages === null ? t('reading.unknownRemaining') : remainingPages }}
          </p>
          <p class="mt-1">
            {{ t('reading.remainingPercent') }}:
            {{ remainingPercent === null ? t('reading.unknownRemaining') : `${remainingPercent}%` }}
          </p>
          <p
            v-if="finishEndPageWarning"
            class="mt-2 text-xs font-semibold text-(--app-warning)"
          >
            {{ finishEndPageWarning }}
          </p>
        </div>
      </template>
    </PromptModal>
  </section>
</template>
