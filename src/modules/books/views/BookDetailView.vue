<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowLeft, BookOpen, Ellipsis, Heart, Pencil, Play, Trash2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import ConfirmModal from '../../../components/ConfirmModal.vue'
import { useBookCompletionOverlay } from '../../../composables/useBookCompletionOverlay'
import IconButton from '../../../components/ui/IconButton.vue'
import QuickMemoryForm from '../../memories/components/QuickMemoryForm.vue'
import ReadingPlanCard from '../components/ReadingPlanCard.vue'
import BookOrganizer from '../components/BookOrganizer.vue'
import BookCompanion from '../components/BookCompanion.vue'
import ManualReadingSession from '../components/ManualReadingSession.vue'
import BookReadingRecap from '../components/BookReadingRecap.vue'
import StatusBadge from '../../../components/ui/StatusBadge.vue'
import StarRating from '../../../components/ui/StarRating.vue'
import { useAuthStore } from '../../../stores/auth'
import { useBooksStore } from '../../../stores/books'
import { useMemoriesStore } from '../../../stores/memories'
import { useNotificationsStore } from '../../../stores/notifications'
import { useReadingPlanHistoryStore } from '../../../stores/readingPlanHistory'
import { useSessionsStore } from '../../../stores/sessions'
import type { BookRating, ReadingPlan } from '../../../types/books'
import type { CreateBookMemoryInput } from '../../../types/memories'
import type { ReadingSessionRecord } from '../../../types/reading'
import { getReadingPlanInsights } from '../../../utils/readingPlan'
import { isUnusualSession, recentFinishEstimate } from '../../../utils/readingInsights'
import { normalizeMemoryTags } from '../../../utils/memories'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const booksStore = useBooksStore()
const authStore = useAuthStore()
const sessionsStore = useSessionsStore()
const memoriesStore = useMemoriesStore()
const readingPlanHistoryStore = useReadingPlanHistoryStore()
const notificationsStore = useNotificationsStore()

const { favoriteUpdatingIds, metadataUpdatingIds, deletingIds, syncQueuedMessageKey } = storeToRefs(booksStore)
const { user } = storeToRefs(authStore)
const { showBookCompletion } = useBookCompletionOverlay()

const bookId = computed(() => String(route.params.id ?? ''))
const book = computed(() => booksStore.getLibraryBookById(bookId.value))
const planHistoryRecords = computed(() => readingPlanHistoryStore.getRecordsForBook(bookId.value).slice(0, 7))
const recentMemories = computed(() => memoriesStore.getMemoriesForBook(bookId.value).slice(0, 4))
type DetailTab = 'summary' | 'memories' | 'activity'
const activeTab = ref<DetailTab>('summary')
const moreMenuOpen = ref(false)
const metadataModalOpen = ref(false)
const editMode = ref(false)
const formTotalPages = ref<string>('')
const formCurrentPage = ref<string>('0')
const formCoverUrl = ref<string>('')
const formStatus = ref<'reading' | 'finished' | 'wishlist' | 'paused' | 'abandoned'>('reading')
const formCompletedAt = ref<string>('')
const formRating = ref<BookRating | null>(null)
const formNote = ref<string>('')
const bookTagsInput = ref('')
const formAbandonedReason = ref<string>('')
const completedAtError = ref('')
const editingStartedAsFinished = ref(false)
const sessions = ref<ReadingSessionRecord[]>([])
const loadingSessions = ref(false)
const visibleSessionsCount = ref(5)
const editingSessionId = ref<string | null>(null)
const editingSessionStartPage = ref<string>('0')
const editingSessionEndPage = ref<string>('0')
const editingSessionDurationMinutes = ref<string>('0')
const savingSessionEdit = ref(false)
const deletingSessionId = ref<string | null>(null)
const removingBookModalOpen = ref(false)
const removingSessionId = ref<string | null>(null)
const rereadConfirmOpen = ref(false)
const showCompletionRatingModal = ref(false)
const completionRating = ref<BookRating | null>(null)
const completionDate = ref('')
const completionNote = ref('')
const completionRatingError = ref('')
const completionDateError = ref('')
const canEditCompletedMetadata = computed(() => editingStartedAsFinished.value)
const showRatingDisplay = computed(() => Boolean(book.value && book.value.status === 'finished' && book.value.rating !== null))
const planInsights = computed(() => (book.value ? getReadingPlanInsights(book.value) : null))
const maxCompletedAtDate = computed(() => {
  const today = new Date()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${today.getFullYear()}-${month}-${day}`
})

function formatDateInputValue(value: unknown): string {
  if (!value) return ''
  let date: Date | null = null
  if (value instanceof Date) {
    date = Number.isNaN(value.getTime()) ? null : value
  } else if (typeof value === 'string') {
    const parsed = new Date(value)
    date = Number.isNaN(parsed.getTime()) ? null : parsed
  } else if (typeof value === 'object' && 'toDate' in value) {
    const dateLike = value as { toDate?: () => Date }
    if (typeof dateLike.toDate !== 'function') return ''
    const converted = dateLike.toDate()
    date = converted instanceof Date && !Number.isNaN(converted.getTime()) ? converted : null
  }
  if (!date) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function parseCompletedAtInput(value: string): Date | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = new Date(`${trimmed}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed
}

function isFutureCompletedAtDate(value: Date | null): boolean {
  if (!value) return false
  const maxToday = new Date()
  maxToday.setHours(23, 59, 59, 999)
  return value.getTime() > maxToday.getTime()
}

function getValidatedCompletedAtFromForm(): Date | null {
  completedAtError.value = ''
  if (formStatus.value !== 'finished') return null
  const parsedDate = parseCompletedAtInput(formCompletedAt.value)
  if (!parsedDate) return null
  if (isFutureCompletedAtDate(parsedDate)) {
    completedAtError.value = t('books.completedAtFutureError')
    return null
  }
  return parsedDate
}

function getValidatedCompletedAtFromModal(): Date | null {
  completionDateError.value = ''
  const parsedDate = parseCompletedAtInput(completionDate.value)
  if (!parsedDate) return null
  if (isFutureCompletedAtDate(parsedDate)) {
    completionDateError.value = t('books.completedAtFutureError')
    return null
  }
  return parsedDate
}

function isFavoriteUpdating() {
  return favoriteUpdatingIds.value.includes(bookId.value)
}

function isDeleting() {
  return deletingIds.value.includes(bookId.value)
}

function isMetadataUpdating() {
  return metadataUpdatingIds.value.includes(bookId.value)
}

const displayCurrentPage = computed(() => {
  if (!book.value) return 0
  if (book.value.status === 'finished' && book.value.totalPages !== null) return book.value.totalPages
  return book.value.currentPage
})

const remainingPages = computed(() => {
  if (!book.value?.totalPages) return null
  return Math.max(0, book.value.totalPages - displayCurrentPage.value)
})
const estimatedFinishDate = computed(() => recentFinishEstimate(sessions.value, remainingPages.value))
const validSessionsForPace = computed(() =>
  sessions.value.filter((session) => Number.isFinite(session.pagesRead) && (session.pagesRead ?? 0) > 0 && Number.isFinite(session.durationSeconds) && (session.durationSeconds ?? 0) > 0),
)
const totalPagesRead = computed(() =>
  validSessionsForPace.value.reduce((acc, session) => acc + Math.max(0, session.pagesRead ?? 0), 0),
)
const totalReadingSeconds = computed(() =>
  sessions.value.reduce((acc, session) => acc + (Number.isFinite(session.durationSeconds) ? Math.max(0, session.durationSeconds ?? 0) : 0), 0),
)
const paceSeconds = computed(() =>
  validSessionsForPace.value.reduce((acc, session) => acc + (session.durationSeconds ?? 0), 0),
)
const secondsPerPage = computed(() => {
  if (totalPagesRead.value <= 0) return null
  return paceSeconds.value / totalPagesRead.value
})
function formatDuration(seconds: number): string {
  let remaining = Math.max(0, Math.round(seconds))
  const units = [
    { unit: 'day', seconds: 86400 },
    { unit: 'hour', seconds: 3600 },
    { unit: 'minute', seconds: 60 },
    { unit: 'second', seconds: 1 },
  ] as const
  const parts: string[] = []
  for (const item of units) {
    const amount = Math.floor(remaining / item.seconds)
    remaining %= item.seconds
    if (amount > 0) {
      parts.push(new Intl.NumberFormat(locale.value, { style: 'unit', unit: item.unit, unitDisplay: 'long' }).format(amount))
    }
    if (parts.length === 2) break
  }
  return parts.length ? parts.join(' ') : new Intl.NumberFormat(locale.value, { style: 'unit', unit: 'second', unitDisplay: 'long' }).format(0)
}
const readingDates = computed(() => {
  const dates = sessions.value.map((session) => formatDateInputValue(session.startedAt)).filter(Boolean).sort()
  return { first: dates[0], last: dates[dates.length - 1], days: new Set(dates).size }
})
const visibleSessions = computed(() => sessions.value.slice(0, visibleSessionsCount.value))
const canLoadMoreSessions = computed(() => sessions.value.length > visibleSessionsCount.value)

function showQueuedFeedbackIfAny() {
  if (!syncQueuedMessageKey.value) return
  notificationsStore.info(t(syncQueuedMessageKey.value))
  booksStore.clearSyncQueuedMessage()
}

async function onToggleFavorite() {
  if (!book.value) return
  await booksStore.toggleFavorite(book.value.id)
  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }
  showQueuedFeedbackIfAny()
  notificationsStore.success(
    book.value.favorite ? t('notifications.bookMarkedFavorite') : t('notifications.bookUnmarkedFavorite'),
  )
}

function onRequestRemoveBook() {
  if (!book.value) return
  removingBookModalOpen.value = true
}

function onCancelRemoveBook() {
  removingBookModalOpen.value = false
}

async function onConfirmRemoveBook() {
  if (!book.value) return

  await booksStore.removeFromLibrary(book.value.id)
  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }
  showQueuedFeedbackIfAny()
  notificationsStore.success(t('notifications.bookRemoved'))
  removingBookModalOpen.value = false
  await router.push({ name: 'books' })
}

async function loadSessions() {
  if (!book.value || !user.value?.uid) {
    sessions.value = []
    return
  }

  loadingSessions.value = true
  try {
    sessions.value = await sessionsStore.ensureBookSessionsLoaded(book.value.id)
    const requestedId = typeof route.query?.reviewSession === 'string' ? route.query.reviewSession : ''
    const requested = sessions.value.find((session) => session.id === requestedId)
    if (requested) {
      activeTab.value = 'activity'
      visibleSessionsCount.value = sessions.value.length
      onStartEditSession(requested)
    }
    await readingPlanHistoryStore.ensureHistoryLoaded()
    if (!requested) visibleSessionsCount.value = 5
  } catch {
    sessions.value = []
  } finally {
    loadingSessions.value = false
  }
}

async function onSaveBookTags() {
  if (!book.value) return
  await booksStore.updateBookMetadata(book.value.id, {
    totalPages: book.value.totalPages,
    currentPage: book.value.currentPage,
    status: book.value.status,
    tags: normalizeMemoryTags(bookTagsInput.value),
  }, { trackStreak: false })
  if (booksStore.errorKey) notificationsStore.error(t(booksStore.errorKey))
  else {
    showQueuedFeedbackIfAny()
    notificationsStore.success(t('books.tagsSaved'))
  }
}

function syncFormFromBook() {
  if (!book.value) return
  formTotalPages.value = book.value.totalPages?.toString() ?? ''
  formCurrentPage.value = String(displayCurrentPage.value)
  formCoverUrl.value = book.value.coverUrl ?? ''
  formStatus.value = book.value.status
  formCompletedAt.value = formatDateInputValue(book.value.completedAt)
  formRating.value = book.value.rating
  formNote.value = book.value.note ?? ''
  formAbandonedReason.value = book.value.abandonedReason ?? ''
  completedAtError.value = ''
}

function syncFinishedProgressField() {
  if (formStatus.value !== 'finished') return
  const parsedTotalPages = Number(formTotalPages.value)
  if (!Number.isFinite(parsedTotalPages) || parsedTotalPages <= 0) return
  formCurrentPage.value = String(Math.floor(parsedTotalPages))
}

function onStartEdit() {
  editingStartedAsFinished.value = book.value?.status === 'finished'
  syncFormFromBook()
  editMode.value = true
}

function onCancelEdit() {
  editMode.value = false
  editingStartedAsFinished.value = false
  syncFormFromBook()
  completedAtError.value = ''
}

function selectTab(tab: DetailTab) {
  activeTab.value = tab
}

function onTabKeydown(event: KeyboardEvent) {
  const tabs: DetailTab[] = ['summary', 'memories', 'activity']
  const currentIndex = tabs.indexOf(activeTab.value)
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return

  event.preventDefault()
  const nextIndex = event.key === 'Home'
    ? 0
    : event.key === 'End'
      ? tabs.length - 1
      : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
  selectTab(tabs[nextIndex])
  document.getElementById(`book-tab-${tabs[nextIndex]}`)?.focus()
}

function onOpenMetadata() {
  moreMenuOpen.value = false
  onStartEdit()
  metadataModalOpen.value = true
}

function onCloseMetadata() {
  onCancelEdit()
  metadataModalOpen.value = false
}

async function onSaveMetadata() {
  if (!book.value) return

  const parsedTotalPages = String(formTotalPages.value).trim() === '' ? null : Number(formTotalPages.value)
  const parsedCurrentPage = Number(formCurrentPage.value)
  const safeCurrentPage = Number.isFinite(parsedCurrentPage) && parsedCurrentPage >= 0 ? parsedCurrentPage : 0
  const safeTotalPages = parsedTotalPages !== null && Number.isFinite(parsedTotalPages) && parsedTotalPages > 0
    ? Math.floor(parsedTotalPages)
    : null
  const safeCoverUrl = book.value.coverUrl ?? (formCoverUrl.value.trim() || null)

  const currentPageCapped =
    safeTotalPages !== null ? Math.min(Math.floor(safeCurrentPage), safeTotalPages) : Math.floor(safeCurrentPage)

  const previousStatus = book.value.status
  const nextAbandonedReason = formStatus.value === 'abandoned' ? (formAbandonedReason.value.trim() || null) : null

  let nextCurrentPage: number
  if (formStatus.value === 'finished' && safeTotalPages !== null) {
    nextCurrentPage = safeTotalPages
  } else if (previousStatus === 'finished' && formStatus.value !== 'finished' && safeTotalPages !== null && currentPageCapped >= safeTotalPages) {
    nextCurrentPage = Math.max(0, safeTotalPages - 1)
  } else {
    nextCurrentPage = currentPageCapped
  }

  const isTransitionToFinished = previousStatus !== 'finished' && formStatus.value === 'finished'

  if (isTransitionToFinished) {
    completionRating.value = formRating.value ?? book.value.rating
    completionNote.value = formNote.value || book.value.note || ''
    completionDate.value = formCompletedAt.value || maxCompletedAtDate.value
    completionRatingError.value = ''
    completionDateError.value = ''
    showCompletionRatingModal.value = true
    return
  }

  const completedAt = getValidatedCompletedAtFromForm()
  if (completedAtError.value) {
    notificationsStore.error(completedAtError.value)
    return
  }

  await booksStore.updateBookMetadata(book.value.id, {
    coverUrl: safeCoverUrl,
    totalPages: safeTotalPages,
    currentPage: nextCurrentPage,
    status: formStatus.value,
    completedAt,
    rating: formRating.value,
    note: formNote.value.trim() || null,
    abandonedReason: nextAbandonedReason,
  })
  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }

  syncFormFromBook()
  showQueuedFeedbackIfAny()
  editMode.value = false
  metadataModalOpen.value = false
  notificationsStore.success(t('notifications.metadataSaved'))
}

function onCancelCompletionRating() {
  showCompletionRatingModal.value = false
  completionRatingError.value = ''
  completionDateError.value = ''
}

async function onSaveReadingPlan(plan: ReadingPlan | null) {
  if (!book.value) return
  await booksStore.updateBookMetadata(book.value.id, {
    totalPages: book.value.totalPages,
    currentPage: book.value.currentPage,
    status: book.value.status,
    readingPlan: plan,
  })
  const updatedBook = booksStore.getLibraryBookById(book.value.id)
  if (updatedBook) {
    await readingPlanHistoryStore.syncBookDay(updatedBook, sessions.value)
  }
  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }
  showQueuedFeedbackIfAny()
  notificationsStore.success(t('notifications.metadataSaved'))
}

async function onSaveMemory(payload: CreateBookMemoryInput) {
  await memoriesStore.addMemory(payload)
  if (memoriesStore.errorKey) {
    notificationsStore.error(t(memoriesStore.errorKey))
    return
  }
  notificationsStore.success(t('memories.saved'))
}

async function onConfirmCompletionRating() {
  if (!book.value) return
  if (completionRating.value === null) {
    completionRatingError.value = t('books.ratingRequired')
    return
  }

  const parsedTotalPages = String(formTotalPages.value).trim() === '' ? null : Number(formTotalPages.value)
  const parsedCurrentPage = Number(formCurrentPage.value)
  const safeCurrentPage = Number.isFinite(parsedCurrentPage) && parsedCurrentPage >= 0 ? parsedCurrentPage : 0
  const safeTotalPages = parsedTotalPages !== null && Number.isFinite(parsedTotalPages) && parsedTotalPages > 0
    ? Math.floor(parsedTotalPages)
    : null
  const safeCoverUrl = book.value.coverUrl ?? (formCoverUrl.value.trim() || null)
  const currentPageCapped =
    safeTotalPages !== null ? Math.min(Math.floor(safeCurrentPage), safeTotalPages) : Math.floor(safeCurrentPage)
  const completedAt = getValidatedCompletedAtFromModal()
  if (completionDateError.value) {
    notificationsStore.error(completionDateError.value)
    return
  }

  await booksStore.updateBookMetadata(book.value.id, {
    coverUrl: safeCoverUrl,
    totalPages: safeTotalPages,
    currentPage: safeTotalPages ?? currentPageCapped,
    status: 'finished',
    completedAt,
    rating: completionRating.value,
    note: completionNote.value.trim() || null,
  })
  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }

  formRating.value = completionRating.value
  formNote.value = completionNote.value
  formCompletedAt.value = completionDate.value
  formStatus.value = 'finished'
  syncFormFromBook()
  showQueuedFeedbackIfAny()
  showCompletionRatingModal.value = false
  editMode.value = false
  metadataModalOpen.value = false
  editingStartedAsFinished.value = false
  showBookCompletion({
    bookId: book.value.id,
    title: book.value.title,
    authors: book.value.authors,
    coverUrl: book.value.coverUrl ?? null,
  })
  notificationsStore.success(t('notifications.metadataSaved'))
}

const canStartReadingSession = computed(() => {
  if (!book.value) return false
  if (book.value.status !== 'reading') return false
  return !(book.value.totalPages !== null && book.value.currentPage >= book.value.totalPages)
})

const canStartReadingFromPendingOrPaused = computed(() => {
  if (!book.value) return false
  if (!['wishlist', 'paused'].includes(book.value.status)) return false
  return !(book.value.totalPages !== null && book.value.currentPage >= book.value.totalPages);
})

const canStartRereading = computed(() => book.value?.status === 'finished')

async function onStartReadingSession() {
  if (!canStartReadingSession.value) return
  if (!book.value) return
  await router.push({ name: 'reading', query: { bookId: book.value.id } })
}

async function onStartReadingFromPendingOrPaused() {
  if (!canStartReadingFromPendingOrPaused.value) return
  if (!book.value) return

  await booksStore.updateBookMetadata(book.value.id, {
    coverUrl: book.value.coverUrl,
    totalPages: book.value.totalPages,
    currentPage: book.value.currentPage,
    status: 'reading',
    rating: book.value.rating,
    note: book.value.note,
    abandonedReason: null,
  })

  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }

  await router.push({ name: 'reading', query: { bookId: book.value.id } })
}

function onRequestReread() {
  if (!canStartRereading.value) return
  rereadConfirmOpen.value = true
}

function onCancelReread() {
  rereadConfirmOpen.value = false
}

async function onConfirmReread() {
  if (!book.value) return
  rereadConfirmOpen.value = false

  await booksStore.updateBookMetadata(book.value.id, {
    coverUrl: book.value.coverUrl,
    totalPages: book.value.totalPages,
    currentPage: 0,
    status: 'reading',
    rating: book.value.rating,
    note: book.value.note,
    readingPlan: book.value.readingPlan,
    abandonedReason: null,
  })
  if (booksStore.errorKey) {
    notificationsStore.error(t(booksStore.errorKey))
    return
  }

  showQueuedFeedbackIfAny()
  await router.push({ name: 'reading', query: { bookId: book.value.id } })
}

function formatSessionDate(value: unknown): string {
  if (!value) return '—'
  if (typeof value === 'object' && 'toDate' in value) {
    const converted = (value as { toDate: () => Date }).toDate()
    return converted.toLocaleDateString()
  }
  if (value instanceof Date) return value.toLocaleDateString()
  return '—'
}

function onLoadMoreSessions() {
  visibleSessionsCount.value += 5
}

function onStartEditSession(session: ReadingSessionRecord) {
  editingSessionId.value = session.id
  editingSessionStartPage.value = String(session.startPage ?? 0)
  editingSessionEndPage.value = String(session.endPage ?? 0)
  editingSessionDurationMinutes.value = String(Math.floor((session.durationSeconds ?? 0) / 60))
}

function onCancelEditSession() {
  editingSessionId.value = null
}

async function onSaveEditSession(sessionId: string) {
  if (!book.value || !user.value?.uid) return

  const start = Math.max(0, Math.floor(Number(editingSessionStartPage.value)))
  const end = Math.max(0, Math.floor(Number(editingSessionEndPage.value)))
  const minutes = Math.max(0, Math.floor(Number(editingSessionDurationMinutes.value)))

  if (end < start) return

  savingSessionEdit.value = true
  try {
    await sessionsStore.updateSession(sessionId, {
      startPage: start,
      endPage: end,
      pagesRead: Math.max(0, end - start),
      durationSeconds: minutes * 60,
    })
    editingSessionId.value = null
    sessions.value = sessionsStore.getSessionsForBook(book.value.id)
    await booksStore.recalculateBookProgressFromSessions(book.value.id)
    const updatedBook = booksStore.getLibraryBookById(book.value.id)
    if (updatedBook) {
      await readingPlanHistoryStore.syncBookDay(updatedBook, sessions.value)
    }
    if (booksStore.errorKey) {
      notificationsStore.error(t(booksStore.errorKey))
      return
    }
    notificationsStore.success(t('notifications.sessionUpdated'))
  } catch {
    notificationsStore.error(t('notifications.sessionUpdateError'))
  } finally {
    savingSessionEdit.value = false
  }
}

function onRequestDeleteSession(sessionId: string) {
  removingSessionId.value = sessionId
}

function onCancelDeleteSession() {
  removingSessionId.value = null
}

async function onConfirmDeleteSession() {
  if (!book.value || !user.value?.uid) return
  if (!removingSessionId.value) return

  deletingSessionId.value = removingSessionId.value
  try {
    await sessionsStore.deleteSession(removingSessionId.value)
    sessions.value = sessionsStore.getSessionsForBook(book.value.id)
    await booksStore.recalculateBookProgressFromSessions(book.value.id)
    const updatedBook = booksStore.getLibraryBookById(book.value.id)
    if (updatedBook) {
      await readingPlanHistoryStore.syncBookDay(updatedBook, sessions.value)
    }
    if (booksStore.errorKey) {
      notificationsStore.error(t(booksStore.errorKey))
      return
    }
    notificationsStore.success(t('notifications.sessionRemoved'))
    removingSessionId.value = null
  } catch {
    notificationsStore.error(t('notifications.sessionRemoveError'))
  } finally {
    deletingSessionId.value = null
  }
}

watch(
  () => book.value?.id,
  async () => {
    syncFormFromBook()
    bookTagsInput.value = (book.value?.tags ?? []).join(', ')
    editMode.value = false
    editingStartedAsFinished.value = false
    await loadSessions()
    await memoriesStore.ensureMemoriesLoaded()
  },
  { immediate: true },
)

watch([formStatus, formTotalPages], syncFinishedProgressField)

onMounted(async () => {
  await booksStore.ensureLibraryLoaded()
  await readingPlanHistoryStore.ensureHistoryLoaded()
  await memoriesStore.ensureMemoriesLoaded()
  if (bookId.value) booksStore.selectLibraryBook(bookId.value)
})
</script>

<template>
  <section class="bm-panel">
    <template v-if="book">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p class="bm-eyebrow">
          {{ t('books.detailTitle') }}
        </p>
        <div class="relative flex w-full items-center justify-end gap-2 sm:w-fit">
          <RouterLink
            class="bm-button"
            :to="{ name: 'books' }"
          >
            <ArrowLeft
              :size="17"
              aria-hidden="true"
            />
            {{ t('books.backToLibrary') }}
          </RouterLink>
          <button
            type="button"
            class="bm-icon-button"
            :aria-label="t('books.moreActions')"
            :aria-expanded="moreMenuOpen"
            aria-haspopup="menu"
            @click="moreMenuOpen = !moreMenuOpen"
          >
            <Ellipsis :size="20" aria-hidden="true" />
          </button>
          <div
            v-if="moreMenuOpen"
            class="absolute right-0 top-full z-20 mt-2 w-52 rounded-xl border border-(--app-border) bg-(--app-surface-raised) p-1 shadow-xl"
            role="menu"
          >
            <button type="button" class="bm-menu-action" role="menuitem" @click="onOpenMetadata">
              <Pencil :size="16" aria-hidden="true" />
              {{ t('books.editMetadata') }}
            </button>
            <button
              type="button"
              class="bm-menu-action"
              role="menuitem"
              :disabled="isFavoriteUpdating() || isDeleting()"
              @click="moreMenuOpen = false; onToggleFavorite()"
            >
              <Heart :size="16" :fill="book.favorite ? 'currentColor' : 'none'" aria-hidden="true" />
              {{ book.favorite ? t('books.unmarkFavorite') : t('books.markFavorite') }}
            </button>
            <button
              type="button"
              class="bm-menu-action text-(--app-danger)"
              role="menuitem"
              :disabled="isDeleting() || isFavoriteUpdating()"
              @click="moreMenuOpen = false; onRequestRemoveBook()"
            >
              <Trash2 :size="16" aria-hidden="true" />
              {{ t('books.removeBook') }}
            </button>
          </div>
        </div>
      </div>
      <div class="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[190px_1fr] lg:items-start">
        <div class="mx-auto w-44 sm:w-48 lg:mx-0">
          <div class="bm-book-detail-cover overflow-hidden rounded-2xl border border-(--app-border) bg-(--app-surface-muted) shadow-lg">
            <img
              v-if="book.coverUrl"
              :src="book.coverUrl"
              :alt="book.title"
              class="aspect-2/3 w-full object-cover"
            >
            <div
              v-else
              class="flex aspect-2/3 w-full items-center justify-center px-3 text-center text-xs text-(--app-text-soft)"
            >
              {{ t('books.noCover') }}
            </div>
          </div>
        </div>

        <div class="min-w-0 space-y-4">
          <div>
            <h1 class="bm-title">
              {{ book.title }}
            </h1>
            <p class="bm-muted mt-1 text-sm">
              {{ t('books.by') }} {{ book.authors.join(', ') || t('books.unknownAuthor') }}
            </p>
            <div class="mt-3 flex flex-wrap gap-2">
              <StatusBadge>{{ t('books.source') }}: {{ book.source }}</StatusBadge>
              <StatusBadge>{{ t('books.status') }}: {{ t(`books.status_${book.status}`) }}</StatusBadge>
              <StatusBadge :tone="book.favorite ? 'warning' : 'neutral'">
                {{ book.favorite ? t('books.favorite') : t('books.notFavorite') }}
              </StatusBadge>
            </div>
            <div
              v-if="showRatingDisplay"
              class="mt-3 flex items-center gap-2"
            >
              <span class="bm-muted text-sm">{{ t('books.ratingLabel') }}:</span>
              <StarRating
                :model-value="book.rating"
                readonly
                :size="16"
              />
            </div>
          </div>

          <BookOrganizer :book="book" />
          <BookReadingRecap v-if="book.status === 'finished'" :book="book" :sessions="sessions" :memories="memoriesStore.getMemoriesForBook(book.id)" />

          <div class="bm-subtle-panel">
            <label class="bm-label block">
              {{ t('books.bookTags') }}
              <input v-model="bookTagsInput" class="bm-input mt-1 text-sm" :placeholder="t('books.bookTagsPlaceholder')">
            </label>
            <button type="button" class="bm-button mt-2 text-sm" :disabled="isMetadataUpdating()" @click="onSaveBookTags">{{ t('books.saveTags') }}</button>
          </div>

          <div class="bm-subtle-panel">
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="bm-stat-label">{{ t('books.progress') }}</p>
                <p class="bm-stat-value">
                  {{ displayCurrentPage }}
                  <span class="text-base font-semibold text-(--app-text-muted)">
                    / {{ book.totalPages ?? t('books.unknownPages') }}
                  </span>
                </p>
              </div>
              <BookOpen
                :size="28"
                class="text-(--app-accent-strong)"
                aria-hidden="true"
              />
            </div>
            <div
              v-if="book.totalPages"
              class="bm-progress-track mt-3"
            >
              <div
                class="bm-progress-fill"
                :style="{ width: `${Math.min(100, Math.round((displayCurrentPage / book.totalPages) * 100))}%` }"
              />
            </div>
            <p class="bm-muted mt-2 text-sm">
              {{ t('books.remainingPages') }}:
              {{ remainingPages === null ? t('books.unknownPages') : remainingPages }}
            </p>
          </div>

          <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              v-if="canStartReadingSession"
              type="button"
              class="bm-button bm-button-primary sm:col-span-2"
              @click="onStartReadingSession"
            >
              <Play
                :size="17"
                aria-hidden="true"
              />
              {{ t('books.startSession') }}
            </button>
            <button
              v-else-if="canStartReadingFromPendingOrPaused"
              type="button"
              class="bm-button bm-button-primary sm:col-span-2"
              :disabled="isMetadataUpdating()"
              @click="onStartReadingFromPendingOrPaused"
            >
              <Play
                :size="17"
                aria-hidden="true"
              />
              {{ t('books.startReading') }}
            </button>
            <button
              v-else-if="canStartRereading"
              type="button"
              class="bm-button bm-button-primary sm:col-span-2"
              :disabled="isMetadataUpdating()"
              @click="onRequestReread"
            >
              <Play
                :size="17"
                aria-hidden="true"
              />
              {{ t('books.rereadAction') }}
            </button>
          </div>
        </div>
      </div>

      <div
        class="mt-6 flex gap-1 overflow-x-auto border-b border-(--app-border)"
        role="tablist"
        :aria-label="t('books.detailTabsLabel')"
        @keydown="onTabKeydown"
      >
        <button
          id="book-tab-summary"
          type="button"
          class="bm-detail-tab"
          :class="{ 'is-active': activeTab === 'summary' }"
          role="tab"
          :aria-selected="activeTab === 'summary'"
          aria-controls="book-panel-summary"
          :tabindex="activeTab === 'summary' ? 0 : -1"
          @click="selectTab('summary')"
        >
          {{ t('books.tabSummary') }}
        </button>
        <button
          id="book-tab-memories"
          type="button"
          class="bm-detail-tab"
          :class="{ 'is-active': activeTab === 'memories' }"
          role="tab"
          :aria-selected="activeTab === 'memories'"
          aria-controls="book-panel-memories"
          :tabindex="activeTab === 'memories' ? 0 : -1"
          @click="selectTab('memories')"
        >
          {{ t('books.tabMemories') }}
        </button>
        <button
          id="book-tab-activity"
          type="button"
          class="bm-detail-tab"
          :class="{ 'is-active': activeTab === 'activity' }"
          role="tab"
          :aria-selected="activeTab === 'activity'"
          aria-controls="book-panel-activity"
          :tabindex="activeTab === 'activity' ? 0 : -1"
          @click="selectTab('activity')"
        >
          {{ t('books.tabPlanActivity') }}
        </button>
      </div>

      <section
        v-if="activeTab === 'summary'"
        id="book-panel-summary"
        class="mt-4"
        role="tabpanel"
        aria-labelledby="book-tab-summary"
      >
        <div
          v-if="book.status !== 'finished'"
          class="bm-subtle-panel"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="bm-eyebrow">{{ t('books.todayReadingTitle') }}</p>
              <p class="bm-muted mt-1 text-sm">
                {{ book.readingPlan ? t(`books.planStatus_${planInsights?.status ?? 'no_plan'}`) : t('books.todayNoPlan') }}
              </p>
            </div>
            <StatusBadge v-if="book.readingPlan" :tone="planInsights?.status === 'behind' ? 'danger' : 'success'">
              {{ t(`books.planStatus_${planInsights?.status ?? 'no_plan'}`) }}
            </StatusBadge>
          </div>
          <template v-if="book.readingPlan">
            <p class="mt-3 text-2xl font-black text-(--app-text)">
              {{ planInsights?.requiredDailyPages ?? t('books.planUnknown') }}
              <span class="text-sm font-semibold text-(--app-text-muted)">{{ t('books.todayPagesSuffix') }}</span>
            </p>
            <p class="bm-muted mt-1 text-sm">{{ t('books.todayPlanHint') }}</p>
          </template>
          <button type="button" class="bm-button mt-4 text-sm" @click="selectTab('activity')">
            {{ book.readingPlan ? t('books.editPlan') : t('books.createPlan') }}
          </button>
        </div>
      </section>

      <div class="mt-5 grid gap-3">
        <ManualReadingSession v-if="activeTab === 'activity'" :book="book" @saved="loadSessions" />
        <BookCompanion v-if="activeTab === 'memories'" :book="book" />
        <section
          v-if="activeTab === 'activity'"
          id="book-panel-activity"
          class="bm-disclosure"
          role="tabpanel"
          aria-labelledby="book-tab-activity"
        >
          <h2 class="bm-eyebrow">{{ t('books.readingPaceTitle') }}</h2>
          <div class="bm-disclosure-body">
            <p v-if="loadingSessions" class="bm-muted text-sm">{{ t('books.loadingSessions') }}</p>
            <p v-else-if="sessions.length === 0" class="bm-muted text-sm">{{ t('books.readingInsightsEmpty') }}</p>
            <template v-else>
              <div class="grid gap-2 sm:grid-cols-2">
                <div class="bm-subtle-panel p-3">
                  <p class="bm-soft text-xs">{{ t('books.readingTotalTime') }}</p>
                  <p class="mt-1 font-bold text-(--app-text)">{{ formatDuration(totalReadingSeconds) }}</p>
                  <p class="bm-muted mt-1 text-xs">{{ t('books.readingTotalTimeHint') }}</p>
                </div>
                <div class="bm-subtle-panel p-3">
                  <p class="bm-soft text-xs">{{ t('books.readingSessionsCount') }}</p>
                  <p class="mt-1 font-bold text-(--app-text)">{{ sessions.length }}</p>
                  <p v-if="readingDates.days" class="bm-muted mt-1 text-xs">{{ t('books.readingDaysCount', { count: readingDates.days }) }}</p>
                </div>
                <template v-if="secondsPerPage !== null">
                  <div class="bm-subtle-panel p-3">
                    <p class="bm-soft text-xs">{{ t('books.readingAveragePage') }}</p>
                    <p class="mt-1 font-bold text-(--app-text)">{{ formatDuration(secondsPerPage) }}</p>
                    <p class="bm-muted mt-1 text-xs">{{ t('books.readingPaceTenPages') }}: {{ formatDuration(secondsPerPage * 10) }}</p>
                  </div>
                  <div class="bm-subtle-panel p-3">
                    <p class="bm-soft text-xs">{{ t('books.readingAverageSession') }}</p>
                    <p class="mt-1 font-bold text-(--app-text)">{{ new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(totalPagesRead / validSessionsForPace.length) }} {{ t('books.readingPagesUnit') }}</p>
                    <p class="bm-muted mt-1 text-xs">{{ t('books.readingPaceSample', { sessions: validSessionsForPace.length, pages: totalPagesRead }) }}</p>
                  </div>
                  <div v-if="remainingPages !== null" class="bm-subtle-panel p-3 sm:col-span-2">
                    <p class="bm-soft text-xs">{{ t('books.readingPaceEstimatedRemaining') }}</p>
                    <p class="mt-1 font-bold text-(--app-text)">{{ remainingPages === 0 ? t('books.readingNoRemaining') : formatDuration(secondsPerPage * remainingPages) }}</p>
                    <p v-if="remainingPages > 0" class="bm-muted mt-1 text-xs">{{ t('books.readingRemainingHint', { pages: remainingPages }) }}</p>
                  </div>
                </template>
              </div>
              <p v-if="readingDates.first" class="bm-muted mt-3 text-xs">{{ t('books.readingPeriod', { first: readingDates.first, last: readingDates.last }) }}</p>
              <p v-if="estimatedFinishDate" class="bm-muted mt-3 text-sm">{{ t('books.estimatedFinishDate', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(estimatedFinishDate) }) }}</p>
              <p v-if="estimatedFinishDate" class="bm-muted mt-1 text-xs">{{ t('books.estimatedFinishHint') }}</p>
              <p v-if="secondsPerPage === null" class="bm-muted mt-3 text-sm">{{ t('books.readingPaceNoData') }}</p>
              <p class="bm-muted mt-3 text-xs">{{ t('books.readingInsightsHint') }}</p>
            </template>
          </div>
        </section>

        <section
          v-if="activeTab === 'activity' && book.status !== 'finished'"
          class="bm-disclosure"
        >
          <div class="bm-disclosure-body bm-disclosure-body-flush">
            <ReadingPlanCard
              :book="book"
              :records="planHistoryRecords"
              :saving="isMetadataUpdating()"
              @save="onSaveReadingPlan"
              @clear="onSaveReadingPlan(null)"
            />
          </div>
        </section>

        <section
          v-if="activeTab === 'memories'"
          id="book-panel-memories"
          role="tabpanel"
          aria-labelledby="book-tab-memories"
        >
          <QuickMemoryForm
            :book-id="book.id"
            :default-page="displayCurrentPage"
            :saving="memoriesStore.saving"
            compact
            @save="onSaveMemory"
          />
        </section>

        <section
          v-if="activeTab === 'memories'"
          class="bm-disclosure"
        >
          <h2 class="bm-eyebrow">{{ t('memories.recentForBook') }}</h2>
          <div class="bm-disclosure-body">
            <div class="mb-2 flex justify-end">
              <RouterLink
                class="bm-button text-xs"
                :to="{ name: 'memories' }"
              >
                {{ t('memories.viewAll') }}
              </RouterLink>
            </div>
            <ul
              v-if="recentMemories.length > 0"
              class="space-y-2"
            >
              <li
                v-for="memory in recentMemories"
                :key="memory.id"
                class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2"
              >
                <p class="text-xs font-bold text-(--app-primary-strong)">
                  {{ t(`memories.kind_${memory.kind}`) }}
                  <template v-if="memory.page !== null">- {{ t('memories.pageShort', { page: memory.page }) }}</template>
                </p>
                <details v-if="memory.page !== null && memory.page > displayCurrentPage && memory.tags.some((tag) => tag.startsWith('book:'))" class="bm-muted mt-1 text-sm"><summary>{{ t('extras.revealSpoiler') }}</summary>{{ memory.content }}</details>
                <p v-else class="bm-muted mt-1 line-clamp-3 whitespace-pre-line text-sm">{{ memory.content }}</p>
              </li>
            </ul>
            <p
              v-else
              class="bm-muted text-sm"
            >
              {{ t('memories.emptyForBook') }}
            </p>
          </div>
        </section>

        <Transition name="bm-modal">
          <div
            v-if="metadataModalOpen"
            class="bm-modal-backdrop z-50"
            @click.self="onCloseMetadata"
          >
            <section
              class="bm-modal-sheet w-full max-w-2xl p-5 sm:p-6"
              role="dialog"
              aria-modal="true"
              :aria-label="t('books.editMetadata')"
            >
              <div class="mb-4 flex items-center justify-between gap-3">
                <h2 class="bm-section-title">{{ t('books.editMetadata') }}</h2>
                <button type="button" class="bm-button text-xs" @click="onCloseMetadata">
                  {{ t('common.cancel') }}
                </button>
              </div>
              <div>
            <div class="mb-2 flex justify-end">
              <IconButton
                v-if="!editMode"
                :label="t('books.editAction')"
                @click="onStartEdit"
              >
                <Pencil
                  :size="16"
                  aria-hidden="true"
                />
              </IconButton>
            </div>

            <div
              v-if="!editMode"
              class="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <div class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2">
                <p class="bm-soft text-[11px]">{{ t('books.pages') }}</p>
                <p class="bm-muted text-sm">{{ book.totalPages ?? t('books.unknownPages') }}</p>
              </div>
              <div class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2">
                <p class="bm-soft text-[11px]">{{ t('books.progress') }}</p>
                <p class="bm-muted text-sm">{{ displayCurrentPage }}</p>
              </div>
              <div class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2">
                <p class="bm-soft text-[11px]">{{ t('books.status') }}</p>
                <p class="bm-muted text-sm">{{ t(`books.status_${book.status}`) }}</p>
              </div>
              <div
                v-if="book.status === 'finished'"
                class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2"
              >
                <p class="bm-soft text-[11px]">{{ t('books.completedAtLabel') }}</p>
                <p class="bm-muted text-sm">{{ formatDateInputValue(book.completedAt) || '—' }}</p>
              </div>
              <div
                v-if="showRatingDisplay"
                class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2"
              >
                <p class="bm-soft text-[11px]">{{ t('books.ratingLabel') }}</p>
                <div class="mt-1">
                  <StarRating
                    :model-value="book.rating"
                    readonly
                    :size="15"
                  />
                </div>
              </div>
              <div
                v-if="!book.coverUrl"
                class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2 sm:col-span-2"
              >
                <p class="bm-soft text-[11px]">{{ t('books.manualCoverUrl') }}</p>
                <p class="bm-muted break-all text-sm">{{ t('books.noCover') }}</p>
              </div>
              <div
                v-if="book.note"
                class="rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2 sm:col-span-2"
              >
                <p class="bm-soft text-[11px]">{{ t('books.noteLabel') }}</p>
                <p class="bm-muted mt-1 whitespace-pre-line text-sm">{{ book.note }}</p>
              </div>
            </div>

            <template v-else>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label class="bm-label">
                  {{ t('books.pages') }}
                  <input
                    v-model="formTotalPages"
                    type="number"
                    min="1"
                    :disabled="isMetadataUpdating()"
                    class="bm-input mt-1 py-1.5 text-sm"
                  >
                </label>

                <label class="bm-label">
                  {{ t('books.progress') }}
                  <input
                    v-model="formCurrentPage"
                    type="number"
                    min="0"
                    :disabled="isMetadataUpdating()"
                    class="bm-input mt-1 py-1.5 text-sm"
                  >
                </label>

                <label class="bm-label">
                  {{ t('books.status') }}
                  <select
                    v-model="formStatus"
                    :disabled="isMetadataUpdating()"
                    class="bm-select mt-1 py-1.5 text-sm"
                  >
                    <option value="reading">{{ t('books.status_reading') }}</option>
                    <option value="finished">{{ t('books.status_finished') }}</option>
                    <option value="wishlist">{{ t('books.status_wishlist') }}</option>
                    <option value="paused">{{ t('books.status_paused') }}</option>
                    <option value="abandoned">{{ t('books.status_abandoned') }}</option>
                  </select>
                </label>

                <label
                  v-if="canEditCompletedMetadata"
                  class="bm-label"
                >
                  {{ t('books.completedAtLabel') }}
                  <input
                    v-model="formCompletedAt"
                    type="date"
                    :max="maxCompletedAtDate"
                    :disabled="isMetadataUpdating()"
                    class="bm-input mt-1 py-1.5 text-sm"
                  >
                  <span
                    v-if="completedAtError"
                    class="mt-1 block text-xs text-(--app-danger)"
                  >
                    {{ completedAtError }}
                  </span>
                </label>

                <label
                  v-if="formStatus === 'abandoned'"
                  class="bm-label sm:col-span-3"
                >
                  {{ t('books.abandonedReason') }}
                  <textarea
                    v-model="formAbandonedReason"
                    :disabled="isMetadataUpdating()"
                    :placeholder="t('books.abandonedReasonPlaceholder')"
                    class="bm-input mt-1 min-h-20 py-1.5 text-sm"
                  />
                </label>

                <label
                  v-if="canEditCompletedMetadata"
                  class="bm-label sm:col-span-3"
                >
                  {{ t('books.ratingLabel') }}
                  <span class="mt-2">
                    <StarRating
                      v-model="formRating"
                      :readonly="isMetadataUpdating()"
                    />
                  </span>
                </label>

                <label
                  v-if="canEditCompletedMetadata"
                  class="bm-label sm:col-span-3"
                >
                  {{ t('books.noteLabel') }}
                  <textarea
                    v-model="formNote"
                    :disabled="isMetadataUpdating()"
                    :placeholder="t('books.notePlaceholder')"
                    class="bm-input mt-1 min-h-20 py-1.5 text-sm"
                  />
                </label>

                <label
                  v-if="!book.coverUrl"
                  class="bm-label sm:col-span-3"
                >
                  {{ t('books.manualCoverUrl') }}
                  <input
                    v-model="formCoverUrl"
                    type="url"
                    :placeholder="t('books.manualCoverUrlPlaceholder')"
                    :disabled="isMetadataUpdating()"
                    class="bm-input mt-1 py-1.5 text-sm"
                  >
                </label>
              </div>

              <div class="mt-3 flex gap-2">
                <button
                  type="button"
                  class="bm-button bm-button-primary"
                  :disabled="isMetadataUpdating()"
                  @click="onSaveMetadata"
                >
                  {{ isMetadataUpdating() ? t('books.savingMetadata') : t('books.saveMetadata') }}
                </button>
                <button
                  type="button"
                  class="bm-button"
                  :disabled="isMetadataUpdating()"
                  @click="onCloseMetadata"
                >
                  {{ t('books.cancelEdit') }}
                </button>
              </div>
            </template>
              </div>
            </section>
          </div>
        </Transition>

        <section
          v-if="activeTab === 'activity'"
          class="bm-disclosure"
        >
          <h2 class="bm-eyebrow">{{ t('books.recentSessions') }}</h2>
          <div class="bm-disclosure-body">
            <p
              v-if="loadingSessions"
              class="bm-muted text-sm"
            >
              {{ t('books.loadingSessions') }}
            </p>

            <TransitionGroup
              v-else-if="visibleSessions.length > 0"
              name="bm-stagger"
              tag="ul"
              class="space-y-2"
            >
              <li
                v-for="(session, index) in visibleSessions"
                :key="session.id"
                class="bm-session-row rounded-lg border border-(--app-border) bg-(--app-surface) px-3 py-2 text-xs text-(--app-text-muted)"
                :style="{ transitionDelay: `${Math.min(index, 10) * 24}ms` }"
              >
                <template v-if="editingSessionId === session.id">
                  <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <label>
                      <span class="bm-soft text-[11px]">{{ t('reading.startPage') }}</span>
                      <input
                        v-model="editingSessionStartPage"
                        type="number"
                        min="0"
                        class="bm-input mt-1 py-1 text-xs"
                      >
                    </label>
                    <label>
                      <span class="bm-soft text-[11px]">{{ t('reading.endPage') }}</span>
                      <input
                        v-model="editingSessionEndPage"
                        type="number"
                        min="0"
                        class="bm-input mt-1 py-1 text-xs"
                      >
                    </label>
                    <label>
                      <span class="bm-soft text-[11px]">{{ t('books.sessionDuration') }} (min)</span>
                      <input
                        v-model="editingSessionDurationMinutes"
                        type="number"
                        min="0"
                        class="bm-input mt-1 py-1 text-xs"
                      >
                    </label>
                  </div>
                  <div class="mt-2 flex gap-2">
                    <button
                      type="button"
                      class="bm-button bm-button-primary text-xs"
                      :disabled="savingSessionEdit"
                      @click="onSaveEditSession(session.id)"
                    >
                      {{ savingSessionEdit ? t('books.savingMetadata') : t('books.saveSessionEdit') }}
                    </button>
                    <button
                      type="button"
                      class="bm-button text-xs"
                      :disabled="savingSessionEdit"
                      @click="onCancelEditSession"
                    >
                      {{ t('books.cancelEdit') }}
                    </button>
                  </div>
                </template>
                <template v-else>
                  <p v-if="isUnusualSession(session, sessions)" class="mb-1 font-bold text-(--app-warning)">{{ t('books.unusualSession') }}</p>
                  <p>{{ formatSessionDate(session.startedAt) }}</p>
                  <p>
                    {{ t('books.sessionPages') }}:
                    {{ session.pagesRead ?? 0 }}
                  </p>
                  <p>
                    {{ t('books.sessionDuration') }}:
                    {{ Math.floor((session.durationSeconds ?? 0) / 60) }}m
                  </p>
                  <div class="mt-2 flex gap-2">
                    <button
                      type="button"
                      class="bm-button text-[11px]"
                      @click="onStartEditSession(session)"
                    >
                      {{ t('books.editSession') }}
                    </button>
                    <button
                      type="button"
                      class="bm-button bm-button-danger text-[11px]"
                      :disabled="deletingSessionId === session.id"
                      @click="onRequestDeleteSession(session.id)"
                    >
                      {{ deletingSessionId === session.id ? t('books.deletingBook') : t('books.removeSession') }}
                    </button>
                  </div>
                </template>
              </li>
            </TransitionGroup>

            <p
              v-else
              class="bm-muted text-sm"
            >
              {{ t('books.noSessions') }}
            </p>
            <button
              v-if="canLoadMoreSessions"
              type="button"
              class="bm-button mt-2 text-xs"
              @click="onLoadMoreSessions"
            >
              {{ t('books.loadMoreSessions') }}
            </button>
          </div>
        </section>
      </div>
    </template>

    <template v-else>
      <p class="bm-muted text-sm">
        {{ t('books.notFound') }}
      </p>
      <RouterLink
        class="bm-button mt-4"
        to="/books"
      >
        {{ t('books.backToLibrary') }}
      </RouterLink>
    </template>
  </section>

  <ConfirmModal
    :open="removingBookModalOpen"
    :title="t('books.removeConfirmTitle')"
    :message="t('books.removeConfirmMessage')"
    :confirm-label="t('books.removeBook')"
    :cancel-label="t('common.cancel')"
    :loading="isDeleting()"
    danger
    @cancel="onCancelRemoveBook"
    @confirm="onConfirmRemoveBook"
  />

  <ConfirmModal
    :open="Boolean(removingSessionId)"
    :title="t('books.removeSessionConfirmTitle')"
    :message="t('books.removeSessionConfirmMessage')"
    :confirm-label="t('books.removeSession')"
    :cancel-label="t('common.cancel')"
    :loading="Boolean(deletingSessionId)"
    danger
    @cancel="onCancelDeleteSession"
    @confirm="onConfirmDeleteSession"
  />

  <ConfirmModal
    :open="rereadConfirmOpen"
    :title="t('books.rereadConfirmTitle')"
    :message="t('books.rereadConfirmMessage')"
    :confirm-label="t('books.rereadAction')"
    :cancel-label="t('common.cancel')"
    :loading="isMetadataUpdating()"
    @cancel="onCancelReread"
    @confirm="onConfirmReread"
  />

  <Transition name="bm-modal">
    <div
      v-if="showCompletionRatingModal"
      class="bm-modal-backdrop z-50"
    >
      <section class="bm-modal-sheet w-full max-w-lg p-5 sm:p-6">
      <h3 class="bm-section-title">{{ t('books.ratingModalTitle') }}</h3>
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
      <label class="bm-label mt-4 block">
        {{ t('books.completedAtLabel') }}
        <input
          v-model="completionDate"
          type="date"
          :max="maxCompletedAtDate"
          class="bm-input mt-1 text-sm"
        >
      </label>
      <p
        v-if="completionDateError"
        class="mt-2 text-xs text-(--app-danger)"
      >
        {{ completionDateError }}
      </p>
      <label class="bm-label mt-4 block">
        {{ t('books.noteLabel') }}
        <textarea
          v-model="completionNote"
          :placeholder="t('books.notePlaceholder')"
          class="bm-input mt-1 min-h-24 text-sm"
        />
      </label>
      <div class="mt-4 flex justify-end gap-2">
        <button
          type="button"
          class="bm-button"
          @click="onCancelCompletionRating"
        >
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="bm-button bm-button-primary"
          @click="onConfirmCompletionRating"
        >
          {{ t('books.saveRatingAction') }}
        </button>
      </div>
      </section>
    </div>
  </Transition>
</template>
